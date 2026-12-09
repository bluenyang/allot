import { and, eq } from 'drizzle-orm'
import type { z } from 'zod'

import { type Recorder, whereKey } from '../changes'
import type { Db } from '../db/client'
import * as t from '../db/schema'
import { m, type Msg } from '../messages'
import type * as v from '../validation'
import { type Row } from './errors'
import { deleteLogged } from './helpers'

/**
 * Replace a spending's rounds with the given ones: only what differs is written (and logged).
 * A round is a row of its spending alone, so the spending's own lock (`data`) is all it needs.
 */
export async function writeRounds(
  q: Db,
  rec: Recorder,
  uid: string,
  spendingId: string,
  rounds: z.infer<typeof v.spending>['rounds'],
) {
  const sr = t.spendingRound
  const have = await q
    .select()
    .from(sr)
    .where(and(eq(sr.userId, uid), eq(sr.spendingId, spendingId)))
  const want = new Map(rounds.map((r) => [r.no, r]))
  for (const old of have) {
    const key = { spendingId, no: String(old.no) }
    const next = want.get(old.no)
    if (!next) await deleteLogged(q, rec, sr, uid, key)
    else {
      const [written] = await q
        .update(sr)
        .set({ date: next.date, amount: next.amount, state: next.state, edited: next.edited })
        .where(whereKey(sr, uid, key))
        .returning()
      await rec.record(sr, key, 'update', old, written as Row)
    }
  }
  for (const r of rounds) {
    if (have.some((h) => h.no === r.no)) continue
    const [written] = await q
      .insert(sr)
      .values({ ...r, userId: uid, spendingId })
      .returning()
    await rec.record(sr, { spendingId, no: String(r.no) }, 'insert', null, written as Row)
  }
  return {
    rounds: [...rounds]
      .sort((a, b) => a.no - b.no)
      .map(({ no, date, amount, state, edited }) => ({ no, date, amount, state, edited })),
  }
}

// ── Actual amounts (spec 020 D-1) ──
type ActualBody = z.infer<typeof v.actual>

/** The key columns of an actual amount: those of its subject, the others null (the body's other fields are not stored). */
export function actualKey(x: ActualBody) {
  if (x.subject === 'sub')
    return { subject: x.subject, subId: x.subId!, ym: x.ym!, spendingId: null, roundNo: null }
  if (x.subject === 'spend')
    return { subject: x.subject, spendingId: x.spendingId!, subId: null, ym: null, roundNo: null }
  return {
    subject: x.subject,
    spendingId: x.spendingId!,
    roundNo: x.roundNo!,
    subId: null,
    ym: null,
  }
}

/**
 * What an actual amount is for is one of the user's rows (plan 1, threat 1): the subscription, the spending, and for a
 * round a round of that spending with that number — else the same 'not found' as a bad reference.
 */
export async function actualProblem(q: Db, uid: string, x: ActualBody): Promise<Msg | null> {
  if (x.subject === 'sub') {
    const [s] = await q
      .select({ id: t.subscription.id })
      .from(t.subscription)
      .where(and(eq(t.subscription.userId, uid), eq(t.subscription.id, x.subId!)))
    return s ? null : m('fkMissing')
  }
  const [sp] = await q
    .select({ id: t.spending.id })
    .from(t.spending)
    .where(and(eq(t.spending.userId, uid), eq(t.spending.id, x.spendingId!)))
  if (!sp) return m('fkMissing')
  if (x.subject === 'spend') return null
  const sr = t.spendingRound
  const [r] = await q
    .select({ no: sr.no })
    .from(sr)
    .where(and(eq(sr.userId, uid), eq(sr.spendingId, x.spendingId!), eq(sr.no, x.roundNo!)))
  return r ? null : m('fkMissing')
}

/** The saved actual amount with the body's key, if any (one row per key, D-1). */
export async function actualSame(q: Db, uid: string, x: ActualBody): Promise<string | null> {
  const a = t.actualAmount
  const k = actualKey(x)
  const where =
    k.subject === 'sub'
      ? and(eq(a.subId, k.subId), eq(a.ym, k.ym))
      : k.subject === 'spend'
        ? eq(a.spendingId, k.spendingId)
        : and(eq(a.spendingId, k.spendingId), eq(a.roundNo, k.roundNo!))
  const [row] = await q
    .select({ id: a.id })
    .from(a)
    .where(and(eq(a.userId, uid), eq(a.subject, k.subject), where))
    .limit(1)
  return row?.id ?? null
}
