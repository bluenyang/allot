import { and, eq, ne } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'

import { childrenOf, keyOf, readRow, type Recorder, whereKey, type RowKey } from '../changes'
import type { Db } from '../db/client'
import type { OwnedTable } from '../db/owned'
import * as t from '../db/schema'
import { lockFor } from '../db/scope'
import { m, type Msg } from '../messages'
import { type Row } from './errors'

/** Phases may not overlap (per user): [from, to] with an open end meaning "forever". */
export async function phaseOverlap(
  q: Db,
  uid: string,
  p: { from: string; to: string | null },
  exceptId?: string,
): Promise<Msg | null> {
  const mine = eq(t.phase.userId, uid)
  const others = await q
    .select()
    .from(t.phase)
    .where(exceptId ? and(mine, ne(t.phase.id, exceptId)) : mine)
  const end = (x: string | null) => x ?? '9999-12'
  const hit = others.find((o) => o.from <= end(p.to) && p.from <= end(o.to))
  return hit
    ? m('phaseOverlap', { label: hit.label, name: hit.name, from: hit.from, to: hit.to ?? '' })
    : null
}

/** Delete one row and log it (callers delete its children first, so cascades never fire unlogged). */
export async function deleteLogged(
  q: Db,
  rec: Recorder,
  table: OwnedTable,
  uid: string,
  key: RowKey,
) {
  const [gone] = await q
    .delete(table)
    .where(whereKey(table, uid, key))
    .returning()
  if (gone) await rec.record(table, key, 'delete', gone as Row, null)
  return gone as Row | undefined
}

/** Delete, with logs, every row that references `id` in `table` (plan changes of a subscription, amounts of a phase or target). */
export async function deleteChildren(
  q: Db,
  rec: Recorder,
  uid: string,
  table: PgTable,
  id: string,
) {
  for (const [child, fk] of childrenOf(table)) {
    const rows = await q
      .delete(child)
      .where(and(eq(child.userId, uid), eq(fk, id)))
      .returning()
    for (const r of rows as Row[]) await rec.record(child, keyOf(child, r), 'delete', r, null)
  }
}

/** Set `col` to null, with logs, in every row of `table` where it is `id` (a card's or a target's account, a spending's card, a subscription's card or account). */
export async function unlink(
  q: Db,
  rec: Recorder,
  uid: string,
  table: OwnedTable & { id: PgColumn },
  col: PgColumn,
  id: string,
) {
  const rows = (await q
    .select()
    .from(table as never)
    .where(and(eq(table.userId, uid), eq(col, id)))) as Row[]
  for (const old of rows) {
    const key = { id: String(old.id) }
    const [written] = await q
      .update(table)
      .set({ [colName(table, col)]: null } as never)
      .where(whereKey(table, uid, key))
      .returning()
    await rec.record(table, key, 'update', old, written as Row)
  }
}
const colName = (table: PgTable, col: PgColumn) =>
  Object.entries(table as unknown as Record<string, unknown>).find(([, c]) => c === col)![0]

/**
 * The card `cardId` is going: the settings let go of it as the month basis card (spec 018 S-3, S-12), with a log, so the
 * foreign key never refuses a card's delete. A month counted by that card goes back to the calendar month; another
 * basis that only kept the card stays as it is. The settings lock is held, as for any write of that row.
 */
export async function dropBasisCard(q: Db, rec: Recorder, uid: string, cardId: string) {
  await lockFor(q, 'settings', uid)
  const old = await readRow(q, t.settings, uid, {})
  if (!old || old.monthBasisCardId !== cardId) return
  const [written] = await q
    .update(t.settings)
    .set({
      monthBasisCardId: null,
      ...(old.monthBasis === 'card' ? { monthBasis: 'calendar' as const } : {}),
    })
    .where(whereKey(t.settings, uid, {}))
    .returning()
  await rec.record(t.settings, {}, 'update', old, written as Row)
}

/**
 * The account `accountId` is going: the settings let go of it as the account the salary comes into (spec 019 S-9), with
 * a log, so the foreign key never refuses an account's delete. The settings lock is held, as for any write of that row.
 */
export async function dropPayAccount(q: Db, rec: Recorder, uid: string, accountId: string) {
  await lockFor(q, 'settings', uid)
  const old = await readRow(q, t.settings, uid, {})
  if (!old || old.payAccountId !== accountId) return
  const [written] = await q
    .update(t.settings)
    .set({ payAccountId: null })
    .where(whereKey(t.settings, uid, {}))
    .returning()
  await rec.record(t.settings, {}, 'update', old, written as Row)
}
