import { ROUND_MAX, roundsProblem } from '@allot/core/spending-rules'
import { z } from 'zod'

import { type MsgKey } from '../messages'
import { date, won, text, optText, currency } from './common'

// ── One-off spending (spec 011 S-2, S-4, S-6) ──
export const spendHow = z.enum(['lump', 'installment', 'split', 'buffer'])
export const payBy = z.enum(['card', 'salary', 'subs'])
export const spendInterval = z.enum(['monthly', 'biweekly', 'custom'])
export const roundState = z.enum(['left', 'paid', 'merged'])

const spendingRound = z
  .object({
    no: z.number().int().min(1).max(120),
    date,
    amount: won,
    state: roundState,
    edited: z.boolean(),
  })
  .strict()

/** Up to 60 rounds, plus those an early payoff adds (each payoff merges at least one round and adds one). */
export const MAX_ROUNDS = 120

/** A value that is exactly its own 2-decimal rounding (3.46, 1380.25), so what the numeric(_,2) column stores is what was typed. */
export const twoDecimals = (n: number | null) => n === null || Math.round(n * 100) / 100 === n
/** At most 6 decimals: a spending's exchange rate, numeric(14,6) (review rc3-1 F-2, A-43). */
export const sixDecimals = (n: number | null) => n === null || Math.round(n * 1e6) / 1e6 === n

export const spending = z
  .object({
    name: text.min(1, 'nameReq'),
    note: optText,
    category: text.min(1, 'nameReq').max(40),
    bought: date,
    amount: z.number().min(0).max(9_999_999_999.99, 'amountTooBig'),
    currency,
    fxRate: z.number().positive().max(999_999.99).nullable(),
    fxBuffer: z.number().min(0).max(100).nullable().default(null),
    how: spendHow,
    payBy,
    count: z.number().int().min(1).max(60),
    fee: won,
    interval: spendInterval.nullable(),
    cancelled: z.boolean(),
    // Optional, so a client that does not know them keeps the stored ones (spec 013 S-8, S-13).
    cardId: text.min(1).nullable().optional(),
    refillFrom: date.nullable().optional(),
    rounds: z.array(spendingRound).min(1).max(MAX_ROUNDS),
  })
  .strict()
  .superRefine((x, ctx) => {
    const bad = (path: string, message: MsgKey) =>
      ctx.addIssue({ code: 'custom', path: [path], message })
    // A buffer use is a card purchase with a card, no fee and no interval, and a refill start (S-8, S-9);
    // the card must have a paying account (checked in the API, it needs the card row).
    if (x.how === 'buffer') {
      if (x.payBy !== 'card' || !x.cardId) bad('cardId', 'bufferNeedsCard')
      if (!x.refillFrom) bad('refillFrom', 'spendHow')
    } else if (x.refillFrom) bad('refillFrom', 'refillOnlyBuffer')
    if (x.cardId && x.payBy !== 'card') bad('cardId', 'cardOnlyCard')
    // any foreign currency carries its rate and buffer, as USD did (spec 013 S-23)
    if (x.currency !== 'KRW' ? x.fxRate === null : x.fxRate !== null) bad('fxRate', 'spendFx')
    // the columns are numeric(14,6) and numeric(5,2) (A-43): what is stored must be what the rounds were worked out with
    if (!sixDecimals(x.fxRate)) bad('fxRate', 'spendFxDecimals')
    if (!twoDecimals(x.fxBuffer)) bad('fxBuffer', 'spendFxDecimals')
    if (x.currency !== 'KRW' ? x.fxBuffer === null : x.fxBuffer !== null) bad('fxBuffer', 'spendFx')
    if (x.currency === 'KRW' && !Number.isInteger(x.amount)) bad('amount', 'spendKrwWhole')
    // Only a card installment carries a fee; only a split an interval.
    if (x.fee !== 0 && !(x.how === 'installment' && x.payBy === 'card')) bad('fee', 'spendHow')
    if ((x.how === 'split') !== (x.interval !== null)) bad('interval', 'spendHow')
    // A KRW amount and its fee are one total that must fit a round (the same bound as the rounds' sum).
    if (x.currency === 'KRW' && x.amount + x.fee > ROUND_MAX) bad('amount', 'amountTooBig')
    // The count, the numbering and the sums of the rounds: one rule, also checked after a revert (src/lib/spending-rules.ts).
    const problem = roundsProblem(x)
    if (problem) bad(problem, problem === 'count' ? 'spendHow' : 'spendRounds')
  })
