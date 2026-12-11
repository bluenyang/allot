import { z } from 'zod'

import { type MsgKey } from '../messages'
import {
  date,
  ym,
  won,
  text,
  optText,
  currency,
  cycle,
  subStatus,
  payPath,
  category,
} from './common'

// ── Budget core (spec 013 S-9) ──
export const short = z.string().trim().max(40)
// null is taken as no memo, as an answer of the API may hold (review 2 F-1)
export const memo = z.string().trim().max(200).nullable().optional()
export const last4 = z.string().regex(/^(\d{4})?$/, 'last4Format')
/** A ratio of 0..1 with at most 4 decimals (0.01%), as numeric(5,4) stores it. */
export const ratio = z
  .number()
  .min(0)
  .max(1)
  .refine((n) => Math.round(n * 10_000) / 10_000 === n, 'ratioDecimals')
export const phaseAmounts = z.record(z.string().min(1), won) // phaseId → amount

// No maximum on names, like the other names (S-9 "이름은 지금 규칙"); unknown keys are dropped, as for accounts in 0.1.6 (review 1 F-2, F-3).
export const livingItem = z.object({
  name: text.min(1, 'nameReq'),
  kind: short,
  payMethod: short,
  amount: won,
  from: ym.nullable(),
  code: z.enum(['food', 'transit', 'allowance']).nullable().optional(),
  note: memo,
  amounts: phaseAmounts.default({}),
})

const plan = z.object({
  plan: text,
  amount: z.number().min(0).max(9_999_999_999.99, 'amountTooBig'),
  currency,
  vat: z.number().min(0).max(100),
  cycle,
  status: subStatus,
})

export const subscription = plan
  .extend({
    name: text.min(1, 'serviceNameReq'),
    category,
    nextDate: date,
    path: payPath,
    verified: z.boolean(),
    note: optText,
    // How it is paid (spec 018 S-8, S-12): a card, an account, or neither. Optional, so a client that does not know them
    // keeps the stored ones; null clears one. Never both in one body; a body that names one with a value means that one,
    // and the other is cleared (`payRow`).
    cardId: text.min(1).nullable().optional(),
    accountId: text.min(1).nullable().optional(),
  })
  .superRefine((x, ctx) => {
    if (x.cardId && x.accountId)
      ctx.addIssue({ code: 'custom', path: ['accountId'], message: 'payOneOf' satisfies MsgKey })
  })

/**
 * The way of paying a subscription body writes (spec 018 S-8, S-12): it is one of the two, a card or an account. A body
 * that names one of them with a value and leaves the other out means "paid this way": the other is written as null,
 * so a saved account does not stay next to the card the body names (it is not refused — W-7's report, A-37). A body
 * that names neither, or only clears one (null), leaves the other as it is saved; a body with both values never gets
 * here (the schema refuses it, `payOneOf`).
 */
export function payRow<T extends { cardId?: string | null; accountId?: string | null }>(x: T): T {
  if (x.cardId && x.accountId === undefined) return { ...x, accountId: null }
  if (x.accountId && x.cardId === undefined) return { ...x, cardId: null }
  return x
}

export const planChange = z.object({
  subId: text.min(1),
  effective: date.nullable(),
  to: plan.partial().refine((p) => Object.keys(p).length > 0, 'changeFieldsReq'),
  note: z.string().trim(),
})

export const phase = z
  .object({
    label: text,
    name: text.min(1),
    from: ym,
    to: ym.nullable(),
    amounts: z.record(z.string().min(1), won), // targetId → amount, fixed targets only
    note: optText,
  })
  .refine((p) => p.to === null || p.to >= p.from, { message: 'phaseEndEarly', path: ['to'] })

export const planEvent = z.object({
  // YYYY-MM, YYYY-MM~MM, and a range into a later year YYYY-MM~YYYY-MM (spec 013 S-18)
  when: z.string().regex(/^\d{4}-\d{2}(~(\d{4}-)?\d{2})?$/, 'ymRange'),
  kind: text.min(1),
  title: text.min(1),
  state: z.enum(['done', 'doing', 'todo']),
})

/**
 * The icon of an account or a target (spec 019 S-19, S-22 — the one limit the user approved: 1..40 characters). A name
 * outside the kit's list is kept and drawn as the default icon; it is not refused.
 */
export const icon = z.string().trim().min(1).max(40)
/**
 * The tag colour of an account or an outgo card on the flow map (spec 027 R-3, D-3): one of the eight names, nothing else
 * (a new field: no input taken before is refused). The screens turn the name into the kit's own classes only.
 */
export const tagColor = z.enum(['rose', 'plum', 'sky', 'lime', 'yellow', 'olive', 'brown', 'slate'])

/**
 * A screen's list of operations, applied as one change set (spec 019 S-15, S-16, `POST /api/batch`): 1..500 of them;
 * each one's data is checked with its resource's schema when it runs. 500 (was 20, the size of an AI proposal; review
 * rc2-r4 F-3): 보내는 통장 바꾸기 makes one transfer per run of months with one amount, so a target with many adjusted
 * months needs about two operations per adjusted month — 500 holds some 240 of them. The cap itself is a limit the PM is
 * asking the user about (review rc2-r4 F-4 c).
 */
export const BATCH_MAX = 500
export const batch = z.object({
  ops: z
    .array(
      z.object({
        resource: z.string().min(1),
        action: z.enum(['create', 'update', 'delete']),
        id: z.string().min(1).optional(),
        data: z.unknown().optional(),
      }),
    )
    .min(1)
    .max(BATCH_MAX),
})

export const checkItem = z.object({ text: text.min(1), done: z.boolean() })
