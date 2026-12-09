import { randomUUID } from 'node:crypto'

import { and, eq, getTableName } from 'drizzle-orm'

import { readRow, type Recorder } from '../changes'
import type { Db } from '../db/client'
import type { OwnedTable } from '../db/owned'
import { lockFor } from '../db/scope'
import { dropUnfitOutgoItems } from '../outgo'
import { out } from '../state'
import { Rejected, type Row } from './errors'
import { deleteLogged, deleteChildren } from './helpers'
import { applyLiving } from './living'
import { type ListResource, type SingleResource } from './resource-types'
import { resourceOf } from './singles'

// ── Operations ──
export interface Op {
  resource: string
  action: 'create' | 'update' | 'delete'
  id?: string
  data?: unknown
}

/** `row` is what the request answers with (absent for a delete); `found` is false when update/delete named no row. */
export interface OpResult {
  found: boolean
  row?: Row
}

/** The locks an operation needs, in the global order (data → phase → allocation_target → settings → living → preference). Every operation takes `data`. */
export const LOCK_ORDER = ['data', 'phase', 'allocation_target', 'settings', 'living', 'preference']
export function locksOf(op: Op): string[] {
  const r = resourceOf(op.resource)
  if (!r) return ['data']
  if (r.kind === 'living') return ['data', 'living']
  if (r.kind === 'single') return ['data', r.lockName, ...(r.alsoLocks ?? [])]
  const name = getTableName(r.table)
  return ['data', ...(r.lock ? [name] : []), ...(r.alsoLocks ?? [])]
}

/** Apply one validated operation (`data` already parsed with the resource's schema). Throws Rejected for a rule it breaks. */
export async function applyOp(q: Db, uid: string, rec: Recorder, op: Op): Promise<OpResult> {
  const r = resourceOf(op.resource)
  if (!r) throw new Error(`unknown resource: ${op.resource}`)
  await lockFor(q, 'data', uid) // first, before any other lock (spec 009 review 2)
  const res =
    r.kind === 'living'
      ? await applyLiving(q, uid, rec, op.data as never)
      : r.kind === 'single'
        ? await applySingle(q, uid, rec, r, op)
        : await applyList(q, uid, rec, r, op)
  // rc2-15c (review rc2-r10 F-3 b): a write that changes an item's paying account (a subscription's way of paying, a
  // card's paying account, a card spending's card, the salary's account) takes the item out of an outgo card it no longer
  // fits, logged in this set — never a refusal, and the card stays savable. The outgo-card write itself is checked.
  if (op.resource !== 'outgo-cards') await dropUnfitOutgoItems(q, uid, rec)
  return res
}

async function applyList(
  q: Db,
  uid: string,
  rec: Recorder,
  r: ListResource,
  op: Op,
): Promise<OpResult> {
  const table = r.table
  const owned = table as unknown as OwnedTable
  const name = getTableName(table)
  const toRow = r.toRow ?? ((x: never, _before: Row | null) => x as Record<string, unknown>)
  const shape = (row: unknown) => out(row as Record<string, unknown>, r.optional)
  if (r.lock) await lockFor(q, name, uid)

  if (op.action === 'delete') {
    const id = op.id!
    const problem = await r.beforeDelete?.(q, uid, id)
    if (problem) throw new Rejected(problem)
    if (!(await readRow(q, owned, uid, { id }))) return { found: false }
    await r.onDelete?.(q, rec, uid, id)
    await deleteChildren(q, rec, uid, table, id)
    await deleteLogged(q, rec, owned, uid, { id })
    return { found: true }
  }

  const input = (
    r.prepare
      ? r.prepare(
          op.data as never,
          op.action === 'update' ? await readRow(q, owned, uid, { id: op.id! }) : null,
        )
      : op.data
  ) as never
  const problem = await r.check?.(q, uid, input, op.action === 'update' ? op.id : undefined)
  if (problem) throw new Rejected(problem)

  // one row per key (spec 020 D-1): the body goes to the saved row with its key
  const same = r.sameKey ? await r.sameKey(q, uid, input) : null
  if (op.action === 'create' && !same) {
    const [written] = await q
      .insert(table)
      .values({ ...toRow(input, null), id: randomUUID(), userId: uid } as never)
      .returning()
    const id = (written as { id: string }).id
    await rec.record(table, { id }, 'insert', null, written as Row)
    const extra = r.afterWrite ? await r.afterWrite(q, rec, uid, id, input) : {}
    return { found: true, row: { ...shape(written), ...extra } }
  }
  if (op.action === 'update' && same && same !== op.id) {
    // the row named moves onto another row's key: that row takes the body, the one named goes
    if (!(await readRow(q, owned, uid, { id: op.id! }))) return { found: false }
    await deleteChildren(q, rec, uid, table, op.id!)
    await deleteLogged(q, rec, owned, uid, { id: op.id! })
  }

  const id = same ?? op.id!
  // Clear optional fields the client left out, so "deleting" a note sticks.
  const cleared = r.keepOmitted ? {} : Object.fromEntries((r.optional ?? []).map((k) => [k, null]))
  const before = await readRow(q, owned, uid, { id })
  if (!before) return { found: false }
  const [written] = await q
    .update(table)
    .set({ ...cleared, ...toRow(input, before) } as never)
    .where(and(eq(table.userId, uid), eq(table.id, id)))
    .returning()
  await rec.record(table, { id }, 'update', before, written as Row)
  const extra = r.afterWrite ? await r.afterWrite(q, rec, uid, id, input) : {}
  return { found: true, row: { ...shape(written), ...extra } }
}

async function applySingle(
  q: Db,
  uid: string,
  rec: Recorder,
  r: SingleResource,
  op: Op,
): Promise<OpResult> {
  // The row may not exist yet: lock first, so two first saves cannot both see "no row". The other tables it changes are
  // locked before it, in the global order (`LOCK_ORDER`).
  for (const name of LOCK_ORDER) if (r.alsoLocks?.includes(name)) await lockFor(q, name, uid)
  await lockFor(q, r.lockName, uid)
  const before = await readRow(q, r.table, uid, {})
  const full = r.full(op.data as never, before)
  const written = await q
    .insert(r.table)
    .values({ userId: uid, ...full } as never)
    .onConflictDoUpdate({ target: r.table.userId, set: full as never })
    .returning()
  await rec.record(r.table, {}, before ? 'update' : 'insert', before, written[0] as Row)
  await r.afterWrite?.(q, rec, uid, written[0] as Row)
  const { userId: _id, ...rest } = written[0] as Row
  return { found: true, row: rest }
}
