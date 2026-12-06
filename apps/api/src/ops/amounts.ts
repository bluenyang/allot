import { and, eq, inArray } from 'drizzle-orm'

import { type Recorder, whereKey } from '../changes'
import type { Db } from '../db/client'
import * as t from '../db/schema'
import { lockFor } from '../db/scope'
import { m } from '../messages'
import * as v from '../validation'
import { Rejected, type Row } from './errors'
import { deleteLogged } from './helpers'

/** Target kinds that may carry phase amounts and month adjustments (`validation.ts`). */
export const AMOUNT_KINDS = v.AMOUNT_KINDS

/**
 * Replace a phase's amounts; only fixed, saving and invest targets may carry one.
 * Target writes hold the user's allocation_target lock; taking it here means a target cannot
 * change kind between this check and the insert. Lock order is always phase → allocation_target
 * (target writes never take the phase lock), so the two cannot deadlock.
 */
export async function writeAmounts(
  q: Db,
  rec: Recorder,
  uid: string,
  phaseId: string,
  amounts: Record<string, number>,
) {
  await lockFor(q, 'allocation_target', uid)
  const want = Object.fromEntries(Object.entries(amounts).filter(([, x]) => x !== 0))
  const ids = Object.keys(want)
  if (ids.length) {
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
    const ok = new Set(fixed.map((f) => f.id))
    const bad = ids.filter((i) => !ok.has(i))
    if (bad.length) throw new Rejected(m('amountsTargetsOnly'))
  }
  // Only what differs is written (and logged): removed, changed, added.
  const pa = t.phaseAmount
  const have = await q
    .select()
    .from(pa)
    .where(and(eq(pa.userId, uid), eq(pa.phaseId, phaseId)))
  for (const old of have) {
    const key = { phaseId, targetId: old.targetId }
    if (!(old.targetId in want)) await deleteLogged(q, rec, pa, uid, key)
    else if (want[old.targetId] !== old.amount) {
      const [written] = await q
        .update(pa)
        .set({ amount: want[old.targetId]! })
        .where(whereKey(pa, uid, key))
        .returning()
      await rec.record(pa, key, 'update', old, written as Row)
    }
  }
  for (const [targetId, amount] of Object.entries(want)) {
    if (have.some((h) => h.targetId === targetId)) continue
    const [written] = await q
      .insert(pa)
      .values({ userId: uid, phaseId, targetId, amount })
      .returning()
    await rec.record(pa, { phaseId, targetId }, 'insert', null, written as Row)
  }
  return { amounts: want }
}

/**
 * Replace the per-phase amounts of a living item or a Savings / Investment account (spec 013 S-4): only what
 * differs is written (and logged). `amounts` is phaseId → amount; 0 is kept (it means "nothing in that phase").
 */
export async function writeItemAmounts(
  q: Db,
  rec: Recorder,
  uid: string,
  table: typeof t.livingPhaseAmount | typeof t.accountPhaseAmount,
  itemId: string,
  amounts: Record<string, number>,
) {
  const living = table === t.livingPhaseAmount
  const itemCol = living ? t.livingPhaseAmount.itemId : t.accountPhaseAmount.accountId
  const itemKey = living ? 'itemId' : 'accountId'
  const have = (await q
    .select()
    .from(table)
    .where(and(eq(table.userId, uid), eq(itemCol, itemId)))) as Row[]
  for (const old of have) {
    const phaseId = String(old.phaseId)
    const key = { phaseId, [itemKey]: itemId }
    if (!(phaseId in amounts)) await deleteLogged(q, rec, table, uid, key)
    else if (amounts[phaseId] !== old.amount) {
      const [written] = await q
        .update(table)
        .set({ amount: amounts[phaseId]! })
        .where(whereKey(table, uid, key))
        .returning()
      await rec.record(table, key, 'update', old, written as Row)
    }
  }
  for (const [phaseId, amount] of Object.entries(amounts)) {
    if (have.some((h) => h.phaseId === phaseId)) continue
    const [written] = await q
      .insert(table)
      .values({ userId: uid, phaseId, [itemKey]: itemId, amount } as never)
      .returning()
    await rec.record(table, { phaseId, [itemKey]: itemId }, 'insert', null, written as Row)
  }
  return { amounts: { ...amounts } }
}
