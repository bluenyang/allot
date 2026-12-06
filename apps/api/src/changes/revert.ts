import { and, desc, eq } from 'drizzle-orm'

import type { Db } from '../db/client'
import { hasIdentity } from '../db/owned'
import * as t from '../db/schema'
import { m } from '../messages'
import { dropUnfitOutgoItems } from '../outgo'
import {
  asNow,
  basisAsLeft,
  isBasisDrop,
  isPayAccountDrop,
  stillAsLogged,
  userColumns,
} from '../row-compare'
import { Conflict, NotFound, lockAll } from './errors'
import { GONE, dropTransfers } from './links'
import { byName, whereKey, readRow, type Recorder, type Row } from './recorder'
import {
  dropOutgoOf,
  outgoComesBack,
  bothAccounts,
  unlinkPayTargets,
  dropPayAccountOf,
  hasChildren,
  looseBuffers,
  unpricedCodes,
  checkRules,
} from './revert-rules'

/**
 * Undo set `id` as a new set. Each logged row must still look exactly as the set left it,
 * else Conflict (nothing changes). The rules the API enforces are checked again afterwards.
 */
export async function revert(q: Db, uid: string, id: string, rec: Recorder) {
  await lockAll(q, uid)
  // the buffer uses already without a paying card: the revert is refused only for one it breaks (review rc2-1 F-7)
  const looseBefore = await looseBuffers(q, uid)
  const unpricedBefore = await unpricedCodes(q, uid)
  const [set] = await q
    .select()
    .from(t.changeSet)
    .where(and(eq(t.changeSet.userId, uid), eq(t.changeSet.id, id)))
    .for('update')
  if (!set) throw new NotFound(m('changeNotFound'))
  if (set.revertedBy) throw new Conflict(m('changeReverted'), 'change_set', { id })
  const logs = await q
    .select()
    .from(t.changeLog)
    .where(and(eq(t.changeLog.userId, uid), eq(t.changeLog.setId, id)))
    .orderBy(desc(t.changeLog.id))

  for (const log of logs) {
    const table = byName.get(log.tableName)
    // The old living row became living items (spec 013 S-2): its history stays readable but cannot be undone.
    if (!table && GONE.has(log.tableName))
      throw new Conflict(m('changeGone'), log.tableName, log.rowKey)
    if (!table) throw new Error(`unknown table in change log: ${log.tableName}`)
    const current = await readRow(q, table, uid, log.rowKey)
    // a row logged before a column was replaced reads in today's shape (the settings' dayShift, spec 018 S-1)
    const before = asNow(log.tableName, log.before)
    const expected = log.op === 'delete' ? null : asNow(log.tableName, log.after)
    // The settings row of a basis card's delete (review 2 F-3 a, spec 018 A-26): only its two month keys count. The
    // card is back already (its delete is logged after this row, so it was replayed first); the basis comes back with
    // it while the month keys are still what the delete left them, else the settings stay as they are now. Any other
    // column of the row may have changed since (the daily rate refresh, a save) and keeps its value: no conflict.
    if (isBasisDrop(log, logs)) {
      if (basisAsLeft(current, expected!)) {
        const [written] = await q
          .update(table)
          .set({
            monthBasis: before!.monthBasis,
            monthBasisCardId: before!.monthBasisCardId,
          } as never)
          .where(whereKey(table, uid, log.rowKey))
          .returning()
        await rec.record(table, log.rowKey, 'update', current, written as Row)
      }
      continue
    }
    // The settings row of an account's delete (spec 019 S-9): only the salary's account counts. The account is back
    // already (its delete is logged after this row); the salary goes back to it while nobody has named another since.
    if (isPayAccountDrop(log, logs)) {
      if (current && (current.payAccountId ?? null) === null) {
        const [written] = await q
          .update(table)
          .set({ payAccountId: before!.payAccountId } as never)
          .where(whereKey(table, uid, log.rowKey))
          .returning()
        await rec.record(table, log.rowKey, 'update', current, written as Row)
      }
      continue
    }
    if (!stillAsLogged(current, expected)) {
      throw new Conflict(m('changeLater'), log.tableName, log.rowKey)
    }
    if (log.op === 'insert') {
      // Rows of this set that hang off this one were removed first (reverse order); any left came later.
      if (await hasChildren(q, uid, table, log.rowKey)) {
        throw new Conflict(m('changeChild'), log.tableName, log.rowKey)
      }
      // An account's regular transfers made after it go with it, and the settings let go of it as the salary's account,
      // as when the account is deleted (spec 019 S-9): logged in this revert's set, so reverting the revert brings them
      // back. Neither stops the revert (no new refusal).
      if (table === t.bankAccount) {
        await dropTransfers(q, uid, log.rowKey.id!, rec)
        await dropPayAccountOf(q, uid, log.rowKey.id!, rec)
      }
      // spec 019 S-35: as a delete does, the row leaves the outgo card that holds it, and the outgo cards attached to an
      // account or an income go with it — logged in this revert's set, never a reason to refuse the revert
      await dropOutgoOf(q, uid, table, log.rowKey.id, rec)
      await q.delete(table).where(whereKey(table, uid, log.rowKey))
      await rec.record(table, log.rowKey, 'delete', current, null)
    } else if (log.op === 'delete') {
      // A regular transfer whose other account is gone since (deleted later; review rc2-r2 F-2): it cannot come back,
      // and its absence must not refuse the revert (no new refusal). It is left out, and this revert's set logs it as
      // not brought back (a delete of the logged row), so reverting the revert tries it again.
      if (table === t.accountTransfer && !(await bothAccounts(q, uid, before!))) {
        await rec.record(table, log.rowKey, 'delete', before as Row, null)
        continue
      }
      // An outgo card (spec 019 S-35) whose account or income is gone since, or an item of one that is in another card now
      // or whose card did not come back (rc2-15b, the PM's decision) or that is gone itself (rc2-15c, review rc2-r10 F-3 a):
      // left out the same way, logged as not brought back, never a refusal of the revert
      if (
        (table === t.outgoCard || table === t.outgoCardItem) &&
        !(await outgoComesBack(q, uid, table, before!))
      ) {
        await rec.record(table, log.rowKey, 'delete', before as Row, null)
        continue
      }
      const row = { ...userColumns(before!), userId: uid }
      const ins = hasIdentity(table) ? q.insert(table).overridingSystemValue() : q.insert(table)
      const [written] = await ins.values(row as never).returning()
      await rec.record(table, log.rowKey, 'insert', null, written as Row)
    } else {
      const { userId: _u, seq: _s, ...rest } = userColumns(before!) // seq is an identity: never updated
      const [written] = await q
        .update(table)
        .set(rest as never)
        .where(whereKey(table, uid, log.rowKey))
        .returning()
      await rec.record(table, log.rowKey, 'update', current, written as Row)
    }
  }
  // spec 019 S-30 (review rc2-r8 F-1): a revert may write back a target's link to an account that is the pay account now,
  // or bring back a pay account a target points to; as a settings save does, those targets are unlinked, logged in this
  // revert's set (reverting the revert brings it back). The revert is never refused for it.
  await unlinkPayTargets(q, uid, rec)
  // rc2-15c (review rc2-r10 F-3 b): a revert may give an item another paying account (a subscription's way of paying, a
  // card's paying account, the salary's account); as a write does, the item leaves an outgo card it no longer fits, logged
  // in this revert's set. Never a refusal.
  await dropUnfitOutgoItems(q, uid, rec)
  await checkRules(q, uid, looseBefore, unpricedBefore)
  if (rec.id)
    await q
      .update(t.changeSet)
      .set({ revertedBy: rec.id })
      .where(and(eq(t.changeSet.userId, uid), eq(t.changeSet.id, id)))
}
