import { z } from 'zod'

import { type MsgKey } from '../messages'
import { date, ym, INT_MAX, won, signedWon, day, text, dayShift } from './common'
import { short, memo, last4, ratio, phaseAmounts, icon, tagColor } from './plan'

// The fields up to 0.1.6 stay as they were (name, role, inflow, outflow); the rest are optional, so a
// client that sends only those keeps the stored values of the others (spec 013 S-11).
export const account = z
  .object({
    name: text.min(1),
    role: z.string(),
    inflow: z.string(),
    outflow: z.string(),
    bank: short.optional(),
    last4: last4.optional(),
    kind: short.optional(),
    rate: short.optional(),
    term: short.optional(),
    buffer: won.optional(),
    goal: won.nullable().optional(),
    annualLimit: won.nullable().optional(),
    // spec 023 R-1: what the account is for, the one value every screen reads. `group` (up to 0.1.10) is still taken: left
    // without `use`, saving or invest is that use, and null leaves the stored use unless it is saving or invest (then
    // other) — the server works it out with the saved row (ops `accounts.prepare`). `use` wins when a body has both.
    use: z.enum(['living', 'subs', 'saving', 'invest', 'other']).optional(),
    group: z.enum(['saving', 'invest']).nullable().optional(),
    amount: won.optional(),
    ratio: ratio.nullable().optional(),
    from: ym.nullable().optional(),
    stopFrom: ym.nullable().optional(),
    goalAck: won.nullable().optional(),
    afterMaturity: z.string().trim().max(200).optional(),
    note: memo,
    amounts: phaseAmounts.optional(),
    icon: icon.nullable().optional(),
    // spec 027 R-3: the tag colour; left out = as `icon` is for this resource, null = none
    color: tagColor.nullable().optional(),
  })
  .superRefine((x, ctx) => {
    // Only a Savings / Investment item carries a monthly amount, a ratio or phase amounts.
    const notItem =
      x.use !== undefined ? x.use !== 'saving' && x.use !== 'invest' : x.group === null
    if (
      notItem &&
      ((x.amount ?? 0) !== 0 || (x.ratio ?? null) !== null || Object.keys(x.amounts ?? {}).length)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: [x.use !== undefined ? 'use' : 'group'],
        message: 'groupOnly',
      })
    }
  })

/**
 * A regular transfer between two accounts (spec 019 S-8, S-9 — the limits the user approved with the spec): a whole KRW
 * amount of 1 or more, a day 1..31, two different accounts (that both are the user's is checked by the foreign keys), a
 * start month, a stop month after it or none (null or left out), a name of 1..60 characters and a memo of up to 500.
 */
export const transfer = z
  .object({
    name: text.min(1, 'nameReq').max(60),
    fromAccountId: text.min(1),
    toAccountId: text.min(1),
    amount: z.number().int().min(1).max(INT_MAX, 'amountTooBig'),
    day,
    fromYm: ym,
    // left out of a create = null = no end, of an update = the saved stop month (review rc2-r2 F-4, rc2-f1 N-1: S-9 names
    // no stop month as "비움", so a body without the key passes)
    stopYm: ym.nullable().optional(),
    // left out = 'none' for a new one, the saved rule on an update
    shift: dayShift.optional(),
    note: z.string().trim().max(500).nullable().optional(),
    // spec 019 S-24 (the S-19 rule, S-22's one limit): left out = the saved icon, null = none
    icon: icon.nullable().optional(),
  })
  .superRefine((x, ctx) => {
    if (x.fromAccountId === x.toAccountId)
      ctx.addIssue({
        code: 'custom',
        path: ['toAccountId'],
        message: 'transferSameAccount' satisfies MsgKey,
      })
    if (x.stopYm != null && x.stopYm <= x.fromYm)
      ctx.addIssue({
        code: 'custom',
        path: ['stopYm'],
        message: 'transferStopEarly' satisfies MsgKey,
      })
  })

/**
 * An outgo card (spec 019 S-35): its kind, a name, an icon (the S-19 rule), exactly one source — an account
 * (`sourceAccountId`) or an income (`sourceIncome`: 'salary' or an income's id) — and, for a deposit card, the account
 * it shows (`depositAccountId`). `items` (subscription, living, spending, card): a list the card holds; the same item twice
 * in one body is one item. A deposit card holds no items (any sent are not kept). Left out of an update: the saved items.
 * The user's rules (one item in one card, an item with its own paying account only in a card of that account) and that
 * every id is the user's are checked in the API (`server/ops.ts`).
 */
export const OUTGO_ITEM_TYPES = ['subscription', 'living', 'spending', 'card'] as const
export const outgoCard = z
  .object({
    kind: z.enum(['regular', 'general', 'deposit']),
    name: text.min(1, 'nameReq').max(60),
    icon: icon.nullable().optional(),
    // spec 027 R-3: the tag colour; left out = as `icon` is for this resource, null = none
    color: tagColor.nullable().optional(),
    sourceAccountId: text.min(1).nullable().optional(),
    sourceIncome: text.min(1).nullable().optional(),
    depositAccountId: text.min(1).nullable().optional(),
    items: z.array(z.object({ type: z.enum(OUTGO_ITEM_TYPES), id: text.min(1) })).optional(),
  })
  .superRefine((x, ctx) => {
    if (!x.sourceAccountId === !x.sourceIncome)
      ctx.addIssue({
        code: 'custom',
        path: ['sourceAccountId'],
        message: 'outgoOneSource' satisfies MsgKey,
      })
    if (x.kind === 'deposit' && !x.depositAccountId)
      ctx.addIssue({
        code: 'custom',
        path: ['depositAccountId'],
        message: 'outgoDepositAccount' satisfies MsgKey,
      })
  })

/** The items of an outgo card body as they are kept (spec 019 S-35): none for a deposit card, each item once, in order. */
export function outgoItemsOf(x: {
  kind: string
  items?: { type: string; id: string }[]
}): { type: (typeof OUTGO_ITEM_TYPES)[number]; id: string }[] {
  if (x.kind === 'deposit') return []
  const seen = new Set<string>()
  const out: { type: (typeof OUTGO_ITEM_TYPES)[number]; id: string }[] = []
  for (const i of x.items ?? []) {
    const k = `${i.type}:${i.id}`
    if (seen.has(k)) continue
    seen.add(k)
    out.push(i as { type: (typeof OUTGO_ITEM_TYPES)[number]; id: string })
  }
  return out
}

export const monthAdjust = z.object({
  ym,
  targetId: text.min(1),
  amount: won,
  // text with no maximum: S-26 states no limit for it (review rc2-1 F-4)
  reason: text.nullable().optional(),
})

export const balance = z.object({
  accountId: text.min(1),
  date,
  amount: signedWon,
  deposit: won.nullable().optional(),
  note: memo,
})

export const card = z.object({
  name: text.min(1, 'nameReq'),
  last4: last4,
  accountId: text.min(1).nullable(),
  billingDay: day.nullable(),
  // The first day of the usage period (spec 018 S-2, S-12): 1..31 or null. Left out, the saved one stays (server/ops.ts).
  usageFrom: day.nullable().optional(),
  note: memo,
})

export const debt = z.object({
  name: text.min(1),
  principal: won,
  rate: z.string(),
  method: z.string(),
  plan: z.string(),
})
