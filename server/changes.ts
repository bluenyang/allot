// Change sets (spec 005 S-3, S-4): every write request records what it changed, row by row,
// in the same transaction; a set can be reverted like `git revert` (the opposite change, as a
// new set). Recording is in the app, not in triggers, so the rows are stored exactly as the
// API reads them and the revert writes them back through the same rules.
import { randomUUID } from 'node:crypto'

import { roundsProblem } from '@allot/core/spending-rules'
import { and, desc, eq, getTableName, gte, inArray, lt, or, sql, type SQL } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'

import type { Db } from './db/client'
import { hasIdentity, OWNED, type OwnedTable } from './db/owned'
import * as t from './db/schema'
import { lockFor } from './db/scope'
import { m, MsgError, type Msg } from './messages'
import { dropUnfitOutgoItems, outgoItemInfo, type OutgoType } from './outgo'
import {
  asNow,
  basisAsLeft,
  isBasisDrop,
  isPayAccountDrop,
  plain,
  same,
  stillAsLogged,
  userColumns,
} from './row-compare'
import { AMOUNT_KINDS } from './validation'

export type RowKey = Record<string, string>
export { same, stillAsLogged }
type Row = Record<string, unknown>

/** Who made a set: the user, an AI key, the server itself (the daily rate refresh, spec 013 S-23) or an app connected with OAuth (spec 015 S-9). */
export interface Actor {
  kind: 'user' | 'api_key' | 'system' | 'oauth_app'
  id: string
}

/** One row change as the recorder saw it. */
export interface Collected {
  table: string
  key: RowKey
  op: 'insert' | 'update' | 'delete'
  before: Row | null
  after: Row | null
}

/**
 * Collects one request's row changes into one change set (created on the first change).
 * With `collect` (a preview, spec 009 S-3) nothing is stored: the changes are pushed to that list.
 */
export class Recorder {
  private setId: string | null = null
  constructor(
    private q: Db,
    private uid: string,
    private actor: Actor,
    private meta: {
      method: string
      path: string
      revertOf?: string
      actorLabel?: string
      proposalId?: string
    },
    private collect?: Collected[],
  ) {}

  get id() {
    return this.setId
  }

  async record(
    table: PgTable,
    key: RowKey,
    op: 'insert' | 'update' | 'delete',
    before: Row | null,
    after: Row | null,
  ) {
    if (op === 'update' && same(before, after)) return
    if (this.collect) {
      this.setId ??= 'preview'
      this.collect.push({
        table: getTableName(table),
        key,
        op,
        before: before ? plain(before) : null,
        after: after ? plain(after) : null,
      })
      return
    }
    if (!this.setId) {
      this.setId = randomUUID()
      await this.q.insert(t.changeSet).values({
        userId: this.uid,
        id: this.setId,
        actorKind: this.actor.kind,
        actorId: this.actor.id,
        method: this.meta.method,
        path: this.meta.path,
        revertOf: this.meta.revertOf ?? null,
        actorLabel: this.meta.actorLabel ?? null,
        proposalId: this.meta.proposalId ?? null,
      })
    }
    await this.q.insert(t.changeLog).values({
      userId: this.uid,
      setId: this.setId,
      tableName: getTableName(table),
      rowKey: key,
      op,
      before: before ? plain(before) : null,
      after: after ? plain(after) : null,
    })
  }
}

// ── Row keys ──
const byName = new Map<string, OwnedTable>(OWNED.map((x) => [getTableName(x), x]))
const col = (table: PgTable, k: string) => (table as unknown as Record<string, PgColumn>)[k]!

/**
 * The key of a row in its table, without the owner (the owner is the user doing the request):
 * id, or phaseId+targetId (phase_amount), or nothing for the one-per-user rows (settings, living, preference).
 * So history keeps pointing at the right row when data moves to another account.
 */
export function keyOf(table: PgTable, row: Row): RowKey {
  if (table === t.phaseAmount)
    return { phaseId: String(row.phaseId), targetId: String(row.targetId) }
  if (table === t.livingPhaseAmount)
    return { phaseId: String(row.phaseId), itemId: String(row.itemId) }
  if (table === t.accountPhaseAmount)
    return { phaseId: String(row.phaseId), accountId: String(row.accountId) }
  if (table === t.spendingRound) return { spendingId: String(row.spendingId), no: String(row.no) }
  if (table === t.settings || table === t.preference) return {}
  return { id: String(row.id) }
}

export function whereKey(table: OwnedTable, uid: string, key: RowKey): SQL {
  // userId in a key is the owner, which is always `uid` here (keys written before 0.1.1 shipped had it).
  const rest = Object.entries(key).filter(([k]) => k !== 'userId')
  return and(eq(table.userId, uid), ...rest.map(([k, v]) => eq(col(table, k), v)))!
}

export async function readRow(
  q: Db,
  table: OwnedTable,
  uid: string,
  key: RowKey,
): Promise<Row | null> {
  const [row] = await q
    .select()
    .from(table as never)
    .where(whereKey(table, uid, key))
    .for('update')
  return (row as Row | undefined) ?? null
}

// ── Revert ──
// These carry a message to be worded in the request's language (server/messages.ts).
export class Conflict extends MsgError {
  constructor(
    ref: Msg,
    public table: string,
    public key: RowKey,
  ) {
    super(ref)
  }
}
export class NotFound extends MsgError {}
export class RuleBroken extends MsgError {}

/**
 * Every lock the write paths take, in their order (data → phase → allocation_target → settings → living →
 * preference), so a revert, a preview or an apply cannot race them (a missing settings/living row cannot be
 * locked by FOR UPDATE; the advisory lock covers it). `data` comes first: every writer of user data takes it.
 */
export async function lockAll(q: Db, uid: string) {
  for (const name of ['data', 'phase', 'allocation_target', 'settings', 'living', 'preference'])
    await lockFor(q, name, uid)
}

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

/**
 * Rows that point at this one without being deleted with it (the API unlinks them on a delete, spec 013 S-9, S-13):
 * reverting the insert of a row they point at is a conflict, like a child (review 1 F-11).
 */
const LINKS = new Map<PgTable, [OwnedTable, PgColumn][]>([
  // a subscription paid from the account, or with the card, too (spec 018 S-8, S-12 "되돌리기": approved by the user on 2026-11-27)
  [
    t.bankAccount,
    [
      [t.card, t.card.accountId],
      [t.allocationTarget, t.allocationTarget.accountId],
      [t.scheduleItem, t.scheduleItem.accountId],
      [t.incomeItem, t.incomeItem.accountId],
      [t.subscription, t.subscription.accountId],
    ],
  ],
  // the settings' month basis card too (spec 018 S-3): the foreign key would refuse the delete with a less clear message
  [
    t.card,
    [
      [t.spending, t.spending.cardId],
      [t.settings, t.settings.monthBasisCardId],
      [t.subscription, t.subscription.cardId],
    ],
  ],
])

/** Tables that are gone; their logged changes cannot be reverted. */
const GONE = new Set(['living'])

/** Rows that reference this one (the cascades the API otherwise handles itself). */
const CHILDREN = new Map<PgTable, [OwnedTable, PgColumn][]>([
  // what was really paid for it goes with it too (spec 020 D-1)
  [
    t.subscription,
    [
      [t.planChange, t.planChange.subId],
      [t.actualAmount, t.actualAmount.subId],
    ],
  ],
  [
    t.phase,
    [
      [t.phaseAmount, t.phaseAmount.phaseId],
      [t.livingPhaseAmount, t.livingPhaseAmount.phaseId],
      [t.accountPhaseAmount, t.accountPhaseAmount.phaseId],
    ],
  ],
  [
    t.allocationTarget,
    [
      [t.phaseAmount, t.phaseAmount.targetId],
      [t.monthAdjust, t.monthAdjust.targetId],
    ],
  ],
  [
    t.spending,
    [
      [t.spendingRound, t.spendingRound.spendingId],
      [t.actualAmount, t.actualAmount.spendingId],
    ],
  ],
  [t.livingItem, [[t.livingPhaseAmount, t.livingPhaseAmount.itemId]]],
  // an account's regular transfers go with it, either side (spec 019 S-9)
  [
    t.bankAccount,
    [
      [t.accountBalance, t.accountBalance.accountId],
      [t.accountPhaseAmount, t.accountPhaseAmount.accountId],
      [t.accountTransfer, t.accountTransfer.fromAccountId],
      [t.accountTransfer, t.accountTransfer.toAccountId],
    ],
  ],
  [t.incomeItem, [[t.incomeReceipt, t.incomeReceipt.itemId]]],
  // an outgo card's items go with it (spec 019 S-35)
  [t.outgoCard, [[t.outgoCardItem, t.outgoCardItem.cardId]]],
])

export const childrenOf = (table: PgTable) => CHILDREN.get(table) ?? []

/** Delete, with logs, the regular transfers that leave or reach account `id` (spec 019 S-9). */
async function dropTransfers(q: Db, uid: string, id: string, rec: Recorder) {
  const tr = t.accountTransfer
  const rows = await q
    .delete(tr)
    .where(and(eq(tr.userId, uid), or(eq(tr.fromAccountId, id), eq(tr.toAccountId, id))))
    .returning()
  for (const r of rows) await rec.record(tr, { id: r.id }, 'delete', r as Row, null)
}

/** The outgo-card item type of a table's rows (spec 019 S-35). */
const OUTGO_TYPE = new Map<PgTable, string>([
  [t.subscription, 'subscription'],
  [t.livingItem, 'living'],
  [t.spending, 'spending'],
  [t.card, 'card'],
])

/**
 * Row `id` of `table` is going in a revert (spec 019 S-35): its outgo-card items go, and so do the outgo cards attached to
 * it or showing it (an account) or attached to it (an income), their items first — each logged in `rec`.
 */
async function dropOutgoOf(
  q: Db,
  uid: string,
  table: PgTable,
  id: string | undefined,
  rec: Recorder,
) {
  if (!id) return
  const oi = t.outgoCardItem
  const oc = t.outgoCard
  const type = OUTGO_TYPE.get(table)
  if (type) {
    const rows = await q
      .delete(oi)
      .where(and(eq(oi.userId, uid), eq(oi.itemType, type as never), eq(oi.itemId, id)))
      .returning()
    for (const r of rows) await rec.record(oi, { id: r.id }, 'delete', r as Row, null)
    return
  }
  const cond =
    table === t.bankAccount
      ? or(eq(oc.sourceAccountId, id), eq(oc.depositAccountId, id))
      : table === t.incomeItem
        ? eq(oc.sourceIncome, id)
        : null
  if (!cond) return
  const cards = await q
    .select()
    .from(oc)
    .where(and(eq(oc.userId, uid), cond))
  for (const c of cards) {
    const items = await q
      .delete(oi)
      .where(and(eq(oi.userId, uid), eq(oi.cardId, c.id)))
      .returning()
    for (const r of items) await rec.record(oi, { id: r.id }, 'delete', r as Row, null)
    await q.delete(oc).where(and(eq(oc.userId, uid), eq(oc.id, c.id)))
    await rec.record(oc, { id: c.id }, 'delete', c as Row, null)
  }
}

/**
 * Whether a logged outgo card or item can come back now (spec 019 S-35, rc2-15b): a card while the account it hangs off
 * and the deposit account (or the income) exist; an item while the item itself exists (rc2-15c), its card exists and no
 * other card holds that item.
 */
async function outgoComesBack(q: Db, uid: string, table: PgTable, row: Row): Promise<boolean> {
  const accountOk = async (id: unknown) => {
    if (typeof id !== 'string') return true
    const [a] = await q
      .select({ id: t.bankAccount.id })
      .from(t.bankAccount)
      .where(and(eq(t.bankAccount.userId, uid), eq(t.bankAccount.id, id)))
    return !!a
  }
  if (table === t.outgoCard) {
    if (!(await accountOk(row.sourceAccountId)) || !(await accountOk(row.depositAccountId)))
      return false
    const inc = row.sourceIncome
    if (typeof inc === 'string' && inc !== 'salary') {
      const [i] = await q
        .select({ id: t.incomeItem.id })
        .from(t.incomeItem)
        .where(and(eq(t.incomeItem.userId, uid), eq(t.incomeItem.id, inc)))
      if (!i) return false
    }
    return true
  }
  const oi = t.outgoCardItem
  if (!(await outgoItemInfo(q, uid, row.itemType as OutgoType, String(row.itemId)))) return false
  const [card] = await q
    .select({ id: t.outgoCard.id })
    .from(t.outgoCard)
    .where(and(eq(t.outgoCard.userId, uid), eq(t.outgoCard.id, String(row.cardId))))
  if (!card) return false
  const [held] = await q
    .select({ id: oi.id })
    .from(oi)
    .where(
      and(
        eq(oi.userId, uid),
        eq(oi.itemType, row.itemType as never),
        eq(oi.itemId, String(row.itemId)),
      ),
    )
    .limit(1)
  return !held
}

/** Whether both accounts of a logged regular transfer exist now (its `fromAccountId` and `toAccountId`). */
async function bothAccounts(q: Db, uid: string, row: Row) {
  const ids = [row.fromAccountId, row.toAccountId].filter((x): x is string => typeof x === 'string')
  if (ids.length !== 2) return false
  const found = await q
    .select({ id: t.bankAccount.id })
    .from(t.bankAccount)
    .where(and(eq(t.bankAccount.userId, uid), inArray(t.bankAccount.id, ids)))
  return new Set(found.map((r) => r.id)).size === new Set(ids).size
}

/** The settings let go of account `id` as the salary's account (spec 019 S-9), logged; as an account's delete does. */
/** The targets that point to the account the salary comes into lose that link (spec 019 S-30), with logs. */
async function unlinkPayTargets(q: Db, uid: string, rec: Recorder) {
  const settings = await readRow(q, t.settings, uid, {})
  const pay = settings?.payAccountId
  if (typeof pay !== 'string') return
  const rows = await q
    .select()
    .from(t.allocationTarget)
    .where(and(eq(t.allocationTarget.userId, uid), eq(t.allocationTarget.accountId, pay)))
  for (const old of rows as Row[]) {
    const key = { id: String(old.id) }
    const [written] = await q
      .update(t.allocationTarget)
      .set({ accountId: null })
      .where(whereKey(t.allocationTarget, uid, key))
      .returning()
    await rec.record(t.allocationTarget, key, 'update', old, written as Row)
  }
}

async function dropPayAccountOf(q: Db, uid: string, id: string, rec: Recorder) {
  const current = await readRow(q, t.settings, uid, {})
  if (!current || current.payAccountId !== id) return
  const [written] = await q
    .update(t.settings)
    .set({ payAccountId: null })
    .where(whereKey(t.settings, uid, {}))
    .returning()
  await rec.record(t.settings, {}, 'update', current, written as Row)
}

async function hasChildren(q: Db, uid: string, table: PgTable, key: RowKey) {
  for (const [child, fk] of [...childrenOf(table), ...(LINKS.get(table) ?? [])]) {
    if (child === t.accountTransfer) continue // they go with the account (dropTransfers), never a conflict
    const [hit] = await q
      .select({ n: sql<number>`1` })
      .from(child as never)
      .where(and(eq(child.userId, uid), eq(fk, key.id!)))
      .limit(1)
    if (hit) return true
  }
  return false
}

/**
 * The buffer uses (spec 013 S-8) whose card is gone or has no paying account, as a save refuses them, and their names. A
 * save keeps them valid, but rc.1 had no revert check, so data may already hold such a row.
 */
async function looseBuffers(q: Db, uid: string): Promise<Map<string, string>> {
  const buffers = await q
    .select({ id: t.spending.id, name: t.spending.name, cardId: t.spending.cardId })
    .from(t.spending)
    .where(and(eq(t.spending.userId, uid), eq(t.spending.how, 'buffer')))
  if (!buffers.length) return new Map()
  const cards = await q
    .select({ id: t.card.id, accountId: t.card.accountId })
    .from(t.card)
    .where(eq(t.card.userId, uid))
  return new Map(
    buffers
      .filter((s) => !cards.find((c) => c.id === s.cardId)?.accountId)
      .map((s) => [s.id, s.name]),
  )
}

/**
 * The currency codes a subscription, a plan change or a spending uses that cannot be priced: not KRW or USD and not in the
 * currency list (spec 013 S-23). A save never makes one; a revert could (A-40).
 */
async function unpricedCodes(q: Db, uid: string): Promise<Set<string>> {
  const used = new Set<string>()
  for (const r of await q
    .selectDistinct({ c: t.subscription.currency })
    .from(t.subscription)
    .where(eq(t.subscription.userId, uid)))
    used.add(r.c)
  for (const r of await q
    .selectDistinct({ c: t.spending.currency })
    .from(t.spending)
    .where(eq(t.spending.userId, uid)))
    used.add(r.c)
  for (const r of await q
    .selectDistinct({ c: sql<string | null>`${t.planChange.to}->>'currency'` })
    .from(t.planChange)
    .where(eq(t.planChange.userId, uid))) {
    if (r.c) used.add(r.c)
  }
  used.delete('KRW')
  used.delete('USD')
  if (!used.size) return used
  const listed = await q
    .select({ code: t.foreignCurrency.code })
    .from(t.foreignCurrency)
    .where(eq(t.foreignCurrency.userId, uid))
  for (const l of listed) used.delete(l.code)
  return used
}

/**
 * The API's own rules, over the user's whole data (the database checks the rest). `looseBefore` are the buffer uses that
 * had no paying card before the revert: only a buffer use the revert leaves without one refuses it. `unpricedBefore` are
 * the currency codes that could not be priced before it, the same way (A-40).
 */
async function checkRules(
  q: Db,
  uid: string,
  looseBefore: ReadonlyMap<string, string>,
  unpricedBefore: ReadonlySet<string>,
) {
  // Every currency in use stays priced, as a save keeps it (spec 013 S-23, A-40, user: "거부 (Recommended)").
  for (const code of await unpricedCodes(q, uid)) {
    if (!unpricedBefore.has(code)) throw new RuleBroken(m('revertCurrency', { code }))
  }
  const phases = await q.select().from(t.phase).where(eq(t.phase.userId, uid))
  const end = (x: string | null) => x ?? '9999-12'
  for (const [i, a] of phases.entries()) {
    const b = phases.slice(i + 1).find((o) => o.from <= end(a.to) && a.from <= end(o.to))
    if (b)
      throw new RuleBroken(
        m('revertOverlap', { a: `${a.label} ${a.name}`, b: `${b.label} ${b.name}` }),
      )
  }
  const amounts = await q
    .select({ targetId: t.phaseAmount.targetId })
    .from(t.phaseAmount)
    .where(eq(t.phaseAmount.userId, uid))
  if (amounts.length) {
    const ids = [...new Set(amounts.map((a) => a.targetId))]
    const fixed = await q
      .select({ id: t.allocationTarget.id })
      .from(t.allocationTarget)
      .where(
        and(
          eq(t.allocationTarget.userId, uid),
          inArray(t.allocationTarget.id, ids),
          inArray(t.allocationTarget.kind, [...AMOUNT_KINDS]),
        ),
      )
    if (fixed.length !== ids.length) throw new RuleBroken(m('revertAmounts'))
  }
  // A month adjustment keeps a fixed, saving or invest target, as a save does (spec 013 S-14, S-26; review rc2-1 F-8,
  // user: "거부하도록 고침 (Recommended)").
  const adjusts = await q
    .select({ targetId: t.monthAdjust.targetId })
    .from(t.monthAdjust)
    .where(eq(t.monthAdjust.userId, uid))
  if (adjusts.length) {
    const ids = [...new Set(adjusts.map((a) => a.targetId))]
    const ok = await q
      .select({ id: t.allocationTarget.id })
      .from(t.allocationTarget)
      .where(
        and(
          eq(t.allocationTarget.userId, uid),
          inArray(t.allocationTarget.id, ids),
          inArray(t.allocationTarget.kind, [...AMOUNT_KINDS]),
        ),
      )
    if (ok.length !== ids.length) throw new RuleBroken(m('revertAdjusts'))
  }
  // Spendings: the same rule a save keeps for the rounds against count and how (src/lib/spending-rules.ts).
  const spendings = await q.select().from(t.spending).where(eq(t.spending.userId, uid))
  if (spendings.length) {
    const rounds = await q
      .select()
      .from(t.spendingRound)
      .where(eq(t.spendingRound.userId, uid))
      .orderBy(t.spendingRound.no)
    for (const s of spendings) {
      if (
        roundsProblem({
          how: s.how,
          count: s.count,
          rounds: rounds.filter((r) => r.spendingId === s.id),
        })
      ) {
        throw new RuleBroken(m('revertSpending', { name: s.name }))
      }
    }
    // A buffer use keeps a card with a paying account (spec 013 S-8, S-9; review 2 F-6, user: "거부하도록 고침 (Recommended)"):
    // refused when the revert makes one newly invalid, not for one that was so already (review rc2-1 F-7).
    for (const [sid, name] of await looseBuffers(q, uid)) {
      if (!looseBefore.has(sid)) throw new RuleBroken(m('revertBuffer', { name }))
    }
  }
}

// ── Listing ──
/** A page cursor: the last set shown (its time and id; sets are ordered by both). */
export interface Cursor {
  at: string
  id: string
}

/** A period of the history (spec 013 S-18): `since` and `until` are ISO times, either may be left out. */
export interface Period {
  since?: string
  until?: string
}

export async function listSets(
  q: Db,
  uid: string,
  before: Cursor | undefined,
  limit: number,
  period: Period = {},
) {
  const cs = t.changeSet
  const mine = and(
    eq(cs.userId, uid),
    period.since ? gte(cs.at, period.since) : undefined,
    period.until ? lt(cs.at, period.until) : undefined,
  )!
  const where = before
    ? and(mine, or(lt(cs.at, before.at), and(eq(cs.at, before.at), lt(cs.id, before.id))))
    : mine
  const sets = await q.select().from(cs).where(where).orderBy(desc(cs.at), desc(cs.id)).limit(limit)
  return withLogs(q, uid, sets)
}

export async function getSet(q: Db, uid: string, id: string) {
  const sets = await q
    .select()
    .from(t.changeSet)
    .where(and(eq(t.changeSet.userId, uid), eq(t.changeSet.id, id)))
  return (await withLogs(q, uid, sets))[0] ?? null
}

async function withLogs(q: Db, uid: string, sets: (typeof t.changeSet.$inferSelect)[]) {
  if (!sets.length) return []
  const logs = await q
    .select()
    .from(t.changeLog)
    .where(
      and(
        eq(t.changeLog.userId, uid),
        inArray(
          t.changeLog.setId,
          sets.map((s) => s.id),
        ),
      ),
    )
    .orderBy(t.changeLog.id)
  return sets.map(({ userId: _u, ...s }) => ({
    ...s,
    changes: logs.filter((l) => l.setId === s.id).map(({ userId: _l, setId: _s, ...l }) => l),
  }))
}

// ── Retention (S-4) ──
/** Delete this user's sets older than `days` (their logs cascade). Not recorded as a set. */
export async function pruneSets(q: Db, uid: string, days: number) {
  const cut = new Date(Date.now() - days * 86_400_000).toISOString()
  const gone = await q
    .delete(t.changeSet)
    .where(and(eq(t.changeSet.userId, uid), lt(t.changeSet.at, cut)))
    .returning({ id: t.changeSet.id })
  return gone.length
}
