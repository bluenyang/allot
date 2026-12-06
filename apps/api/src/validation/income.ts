import { z } from 'zod'

import { date, ym, won, day, text, cycle } from './common'
import { memo } from './plan'

/** A regular income (spec 014 S-2): a yearly one names its month, a monthly one has none. */
export const income = z
  .object({
    name: text.min(1, 'nameReq'),
    cycle,
    month: z.number().int().min(1).max(12).nullable().optional(),
    day,
    amount: won,
    accountId: text.min(1).nullable().optional(),
    note: memo,
  })
  .superRefine((x, ctx) => {
    const has = x.month !== null && x.month !== undefined
    if (x.cycle === 'yearly' && !has)
      ctx.addIssue({ code: 'custom', path: ['month'], message: 'incomeMonthReq' })
    if (x.cycle === 'monthly' && has)
      ctx.addIssue({ code: 'custom', path: ['month'], message: 'incomeMonthMonthly' })
  })

/** Money received for an income in a month (spec 014 S-3); itemId null = the salary. */
export const incomeReceipt = z.object({
  itemId: text.min(1).nullable(),
  ym,
  amount: won,
  date: date.nullable().optional(),
  note: memo,
  // spec 020 D-2: optional; left out = 'manual' for a new one, the saved one on an update (server/ops.ts)
  source: z.enum(['receipt', 'manual', 'agent']).optional(),
})

/** Who wrote an actual amount or a receipt down (spec 020 D-1, D-2); a record only, no sum reads it. */
export const actualSource = z.enum(['receipt', 'manual', 'agent'])

/**
 * What was really paid (spec 020 D-1, R-1): the key of its subject — 'sub' a subscription (subId) and the month of the
 * charge (ym), 'spend' a lump-sum spending (spendingId), 'round' a round of another spending (spendingId, roundNo) — and
 * the amount (whole KRW, the rule of an income's received amount, Q-2), an optional date with no range (the day it was
 * paid, shown only), the source (left out = manual for a new one, the saved one on an update) and a memo. The fields
 * of another subject are not stored. A second write for the same key changes the first (server/ops.ts), never a refusal.
 */
export const actual = z
  .object({
    subject: z.enum(['sub', 'spend', 'round']),
    subId: text.min(1).nullable().optional(),
    spendingId: text.min(1).nullable().optional(),
    roundNo: z.number().int().nullable().optional(),
    ym: ym.nullable().optional(),
    amount: won,
    date: date.nullable().optional(),
    source: actualSource.optional(),
    note: memo,
  })
  .superRefine((x, ctx) => {
    const miss = (k: 'subId' | 'spendingId' | 'roundNo' | 'ym') =>
      x[k] === null || x[k] === undefined
    const need: ('subId' | 'spendingId' | 'roundNo' | 'ym')[] =
      x.subject === 'sub'
        ? ['subId', 'ym']
        : x.subject === 'spend'
          ? ['spendingId']
          : ['spendingId', 'roundNo']
    for (const k of need)
      if (miss(k)) ctx.addIssue({ code: 'custom', path: [k], message: 'actualKeyReq' })
  })

/** Money that came in once (spec 014 S-4). */
export const incomeExtra = z.object({
  date,
  name: text.min(1, 'nameReq'),
  amount: won,
  note: memo,
})
