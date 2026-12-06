import { isTimeZone, timeZoneName } from '@allot/core/calc'
import { ruleProblem } from '@allot/core/holidays'
import { ROUND_MAX, roundsProblem } from '@allot/core/spending-rules'
// Request bodies, one schema per resource. The same rules as the UI editors.
// Messages are keys of server/messages.ts (server/body.ts picks the language per request).
import { z } from 'zod'

import { m, type MsgKey } from './messages'

/** A real calendar date (rejects 2031-02-30), YYYY-MM-DD. */
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateFormat')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`)
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
  }, 'dateInvalid')
const ym = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'monthFormat')
// Bounds match the column types: integer, numeric(12,2), numeric(8,2) (the USD settings rate), numeric(14,6) (listed and spending rates, A-43), numeric(5,2).
const INT_MAX = 2_147_483_647
const won = z.number().int().min(0).max(INT_MAX, 'amountTooBig')
const day = z.number().int().min(1).max(31)
const text = z.string().trim()
const optText = z.string().trim().optional()

/** A currency code (spec 013 S-23, S-26): KRW, USD or a code in the user's list (that part is checked in the API). */
export const currency = z.string().regex(/^[A-Z]{3}$/, 'currencyCode')
export const cycle = z.enum(['monthly', 'yearly'])
export const subStatus = z.enum(['active', 'cancelled', 'company'])
export const payPath = z.enum(['direct', 'google', 'apple', 'telecom'])
export const category = z.enum(['ai', 'telecom', 'content', 'tool', 'insurance', 'life', 'other'])

/** What a monthly date does on a weekend or holiday (spec 007 S-10; one for each date since spec 018 S-1). */
export const dayShift = z.enum(['none', 'before', 'after'])

/** What a month is counted by, and which calendar month names a period (spec 018 S-3, S-12). */
export const monthBasis = z.enum(['calendar', 'card', 'pay'])
export const monthNaming = z.enum(['auto', 'start', 'end'])

export const settings = z.object({
  netPay: won,
  fxRate: z.number().positive().max(999_999.99),
  fxBuffer: z.number().min(0).max(100),
  payDay: day,
  transferDay: day,
  billingDay: day,
  subRound: z.number().int().positive().max(INT_MAX),
  // The rule of each date (spec 018 S-1, S-12). Optional so a client that does not know one keeps the saved value.
  payShift: dayShift.optional(),
  transferShift: dayShift.optional(),
  billingShift: dayShift.optional(),
  // The one rule for all three dates, as sent up to 0.1.9: still taken, as the value of each rule the body leaves out
  // or sends back as it is saved (`settingsRow`). It is no column and no answer has it.
  dayShift: dayShift.optional(),
  // What a month is (spec 018 S-3, S-12): the basis, its card (one of the user's cards, checked by the foreign key, or
  // null) and how a period is named. Each is optional: left out, the saved value stays.
  monthBasis: monthBasis.optional(),
  monthBasisCardId: text.min(1).nullable().optional(),
  monthNaming: monthNaming.optional(),
  // The account the salary comes into (spec 019 S-9, S-10): one of the user's accounts (checked by the foreign key) or
  // null. Optional: a body without it (every client before rc.2) keeps the saved value.
  payAccountId: text.min(1).nullable().optional(),
  // The same for the split of the Savings and Investment menus (spec 013 S-3).
  savingSplit: z.enum(['amount', 'ratio']).optional(),
  investSplit: z.enum(['amount', 'ratio']).optional(),
  // USD rate refreshed by the server (spec 013 S-23); left out = keep the saved value.
  fxAuto: z.boolean().optional(),
})

/** A foreign currency other than USD (spec 013 S-23, S-26, A-35): rate above 0 like the USD one, buffer 0..100. */
export const foreignCurrency = z.object({
  code: currency.refine((c) => c !== 'KRW' && c !== 'USD', 'currencyBase'),
  rate: z.number().positive().max(999_999.99),
  buffer: z.number().min(0).max(100),
  // left out = keep the saved value (off for a new one)
  auto: z.boolean().optional(),
})

/** A monthly date of the user's own (spec 013 S-22, S-26, A-36). */
export const scheduleItem = z.object({
  name: text.min(1, 'nameReq'),
  day,
  accountId: text.min(1).nullable(),
  direction: z.enum(['in', 'out']),
  note: optText,
  // This date's own rule (spec 018 S-1, S-12): left out keeps the saved value ('none' for a new one).
  shift: dayShift.optional(),
})

/**
 * The settings row a body writes (spec 018 S-1): `dayShift`, the one rule of the bodies up to 0.1.9, becomes the rule of
 * each of the three dates that the body does not name itself; a rule named in the body wins, each on its own. Without
 * `dayShift` a rule left out is not in the row, so the saved value stays. `dayShift` itself is never written.
 *
 * With the saved row (`saved`), a rule the body gives with the very value that is saved counts as not named: a client
 * of 0.1.9 sends back the whole row it read with only `dayShift` changed, and that rule is what it means (review 1
 * finding 1, A-21). A rule that differs from the saved one is named and wins.
 */
export function settingsRow<
  T extends { dayShift?: Shift; payShift?: Shift; transferShift?: Shift; billingShift?: Shift },
>(input: T, saved?: Partial<Record<ShiftKey, unknown>> | null): Omit<T, 'dayShift'> {
  const { dayShift: all, ...row } = input
  if (all === undefined) return row
  const named: { [K in ShiftKey]?: Shift } = row
  const rule = (k: ShiftKey): Shift => {
    const own = named[k]
    return own === undefined || (saved != null && saved[k] === own) ? all : own
  }
  return {
    ...row,
    payShift: rule('payShift'),
    transferShift: rule('transferShift'),
    billingShift: rule('billingShift'),
  }
}
type ShiftKey = 'payShift' | 'transferShift' | 'billingShift'
type Shift = z.infer<typeof dayShift>

// ── Display settings and holiday sets (spec 007 S-7, S-8, S-9) ──
const hex = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'hexColor')
  .transform((x) => x.toUpperCase())

export const preferences = z
  .object({
    themeMode: z.enum(['system', 'light', 'dark']),
    primary: hex.nullable(),
    accent: hex.nullable(),
    radius: z.enum(['sharp', 'base', 'soft']),
    density: z.enum(['base', 'compact']),
    dateFormat: z.enum(['iso', 'dot', 'us']),
    amountUnit: z.enum(['won', 'thousand', 'man']),
    negative: z.enum(['minus', 'paren', 'red']),
    // Optional so a client that does not know it keeps the saved value (spec 008 S-9).
    language: z.enum(['ko', 'en']).nullable().optional(),
    // IANA time zone (spec 013 S-22, S-26); left out = keep the saved one.
    timezone: z
      .string()
      .refine(isTimeZone, 'timezoneInvalid')
      .transform((x) => timeZoneName(x)!)
      .optional(),
  })
  .strict()

const holidayRule = z
  .object({
    name: text.min(1, 'holidayNameReq').max(40),
    rrule: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .superRefine((r, ctx) => {
        const problem = ruleProblem(r)
        if (problem)
          ctx.addIssue({
            code: 'custom',
            message: JSON.stringify(m(`rule_${problem.code}` as MsgKey, problem.vars)),
          })
      })
      .optional(),
    rdate: z.array(date).max(100).optional(),
    exdate: z.array(date).max(100).optional(),
    substitute: z
      .object({
        on: z
          .array(z.enum(['SA', 'SU']))
          .min(1)
          .max(2),
        since: z.number().int().min(1900).max(2200).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((x) => !!x.rrule || !!x.rdate?.length, 'ruleOrDate')

export const BUILTIN_HOLIDAY_SETS = ['kr'] as const

export const holidaySet = z
  .object({
    name: text.min(1, 'setNameReq').max(40),
    enabled: z.boolean(),
    builtin: z.enum(BUILTIN_HOLIDAY_SETS).nullable(),
    rules: z.array(holidayRule).max(100, 'rulesMax'),
  })
  .strict()
  .superRefine((x, ctx) => {
    // A built-in set's rules live in code; a user's own set needs at least one rule.
    if (x.builtin && x.rules.length)
      ctx.addIssue({ code: 'custom', path: ['rules'], message: 'builtinRules' })
    if (!x.builtin && !x.rules.length)
      ctx.addIssue({ code: 'custom', path: ['rules'], message: 'rulesNeeded' })
  })

export const living = z.object({ food: won, transit: won, allowance: won })

// ── Budget core (spec 013 S-9) ──
const short = z.string().trim().max(40)
// null is taken as no memo, as an answer of the API may hold (review 2 F-1)
const memo = z.string().trim().max(200).nullable().optional()
const last4 = z.string().regex(/^(\d{4})?$/, 'last4Format')
/** A ratio of 0..1 with at most 4 decimals (0.01%), as numeric(5,4) stores it. */
const ratio = z
  .number()
  .min(0)
  .max(1)
  .refine((n) => Math.round(n * 10_000) / 10_000 === n, 'ratioDecimals')
const phaseAmounts = z.record(z.string().min(1), won) // phaseId → amount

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
const icon = z.string().trim().min(1).max(40)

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
  amount: won,
  deposit: won.nullable().optional(),
  note: memo,
})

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

export const remainderSplit = z.object({
  name: text.min(1),
  code: z.string(),
  ratio: z.number().min(0).max(1),
})

export const target = z.object({
  name: text.min(1, 'nameReq'),
  // spec 019 S-25: the label (생활·구독·저축·투자, 기타 = fixed; the remainder target shows as 기타)
  kind: z.enum(['living', 'subscriptions', 'fixed', 'remainder', 'saving', 'invest']),
  note: optText,
  // Optional: a client that does not send it keeps the stored link (spec 013 S-5).
  accountId: text.min(1).nullable().optional(),
  // spec 019 S-26: how its amount is found — 'amount' 고정, 'outgo' 나가는 만큼, 'remainder' 여유 전부 (the remainder
  // target: such a target is saved as kind 'remainder', `targetBody` below). Left out: the saved mode while the kind
  // stays, else the mode the kind meant up to rc.2 (`targetMode` below), so an old client keeps its meaning.
  amountMode: z.enum(['amount', 'outgo', 'remainder']).optional(),
  // spec 019 S-19, S-22: left out = the saved icon, null = none
  icon: icon.nullable().optional(),
  // spec 019 S-16 (rc2-7b): the months a target sends in; left out = the saved ones, null = no bound. A stop month
  // on or before the start month is not refused: the target then sends nothing.
  fromYm: ym.nullable().optional(),
  stopYm: ym.nullable().optional(),
  // spec 019 S-23 up to W-18: what it also sent to its account. Still taken (an old client sends them) and not kept:
  // a 나가는 만큼 target sends what leaves its account (S-26)
  sendsCardBills: z.boolean().optional(),
  sendsTransfers: z.boolean().optional(),
})

/**
 * The target body as it is written (spec 019 S-26, S-29), from the saved row of an update (null for a create): 여유 전부
 * is the remainder target, so a body with amountMode 'remainder' is saved as kind remainder — a new target, or a mode
 * change of a target that is not the remainder target. One exception keeps an old client's meaning (rc2-12): the saved
 * target IS the remainder target and the body names another kind while amountMode is still the 'remainder' that
 * `/api/state` answered — a client up to rc.1 that sends back what it read with only its kind changed. Before W-18 that
 * body moved the target to that kind, so it still does, with the mode the kind meant up to rc.2 (`targetMode`).
 */
export function targetBody<
  X extends { kind: string; amountMode?: 'amount' | 'outgo' | 'remainder' },
>(x: X, before: Record<string, unknown> | null): X {
  if (x.amountMode !== 'remainder' || x.kind === 'remainder') return x
  if (before?.kind === 'remainder') {
    const { amountMode: _left, ...rest } = x
    return rest as X
  }
  return { ...x, kind: 'remainder' }
}

/**
 * Would a target body send to the account the salary comes into (spec 019 S-30, the user's rule: no money into the
 * account it comes from)? `accountId` left out (undefined) keeps the saved link `saved`, so that is the one compared.
 */
export function sendsToPayAccount(
  accountId: string | null | undefined,
  saved: string | null | undefined,
  payAccountId: string | null | undefined,
): boolean {
  const a = accountId === undefined ? (saved ?? null) : accountId
  return !!a && a === payAccountId
}

/**
 * Target kinds that may carry phase amounts and month adjustments: every kind but the remainder (spec 013 S-3; spec 019
 * S-25: a living or subscriptions target may be 고정, so its label no longer keeps it from an amount).
 */
export const AMOUNT_KINDS = ['fixed', 'saving', 'invest', 'living', 'subscriptions'] as const

/**
 * The amount mode a target body is saved with (spec 019 S-26, S-29): the one it names; else, while its kind stays, the
 * saved one; else the mode its kind meant up to rc.2 — living and subscriptions 'outgo', the remainder 'remainder', the
 * others 'amount' (migration 0058's mapping). The remainder target is always 'remainder'.
 */
export function targetMode(
  x: { kind: string; amountMode?: 'amount' | 'outgo' | 'remainder' },
  before: Record<string, unknown> | null,
): 'amount' | 'outgo' | 'remainder' {
  if (x.kind === 'remainder') return 'remainder'
  if (x.amountMode && x.amountMode !== 'remainder') return x.amountMode
  const saved = before?.amountMode
  if (before && before.kind === x.kind && (saved === 'amount' || saved === 'outgo')) return saved
  return x.kind === 'living' || x.kind === 'subscriptions' ? 'outgo' : 'amount'
}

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

// ── Admin (spec 006 S-3) ──
const ruleList = (item: z.ZodString) => z.array(item).max(200)
const domain = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/, 'domainFormat')

/** PUT /api/admin/providers/:id — only the fields sent change; clientSecret null removes it. */
export const providerUpdate = z
  .object({
    enabled: z.boolean().optional(),
    signup: z.enum(['closed', 'approval', 'rules']).optional(),
    rules: z
      .object({
        emails: ruleList(z.string().trim().toLowerCase().email('emailFormat').max(254)).optional(),
        groups: ruleList(z.string().trim().min(1).max(200)).optional(),
        orgs: ruleList(
          z
            .string()
            .trim()
            .regex(/^[A-Za-z0-9-]{1,39}$/, 'orgFormat'),
        ).optional(),
        domains: ruleList(domain).optional(),
      })
      .strict()
      .optional(),
    options: z
      .object({
        name: z.string().trim().min(1).max(40).optional(),
        clientId: z.string().trim().min(1).max(500).optional(),
        discoveryUrl: z.string().trim().url('urlFormat').max(2000).optional(),
        scopes: z
          .array(z.string().regex(/^[\x21-\x7e]{1,100}$/, 'scopeFormat'))
          .min(1)
          .max(20)
          .optional(),
        groupsClaim: z.string().trim().min(1).max(100).optional(),
      })
      .strict()
      .optional(),
    clientSecret: z.union([z.string().min(1).max(2000), z.null()]).optional(),
  })
  .strict()

/** POST /api/admin/users/:id/role */
export const userRole = z.object({ role: z.enum(['admin', 'user']) }).strict()

/** POST /api/admin/users/:id/ban */
export const userBan = z.object({ reason: z.string().trim().max(200).optional() }).strict()

/** DELETE /api/admin/users/:id — the user's email, typed again. */
export const userDelete = z.object({ confirmEmail: z.string().trim().min(1).max(254) }).strict()

// ── API keys (spec 008 S-1, S-3) ──
/**
 * POST /api/keys — expiresInDays: absent = 90 days, null = no expiry (only while the server allows it).
 * `write` adds the write scope (spec 009 S-5); `confirm` says where its proposals are confirmed
 * (default 'ui') and belongs to a write key only. Neither can be changed after the key is made.
 */
export const keyCreate = z
  .object({
    name: z.string().trim().min(1, 'keyNameReq').max(32, 'keyNameMax'),
    expiresInDays: z
      .number()
      .int('keyDaysInt')
      .min(1, 'keyDaysMin')
      .max(365, 'keyDaysMax')
      .nullable()
      .optional(),
    write: z.boolean().optional(),
    confirm: z.enum(['ui', 'chat']).optional(),
  })
  .strict()
  .refine((k) => k.confirm === undefined || k.write === true, {
    message: 'keyConfirmNeedsWrite',
    path: ['confirm'],
  })

/** PUT /api/admin/api-keys */
export const keyPolicy = z.object({ noExpiry: z.boolean() }).strict()
/** spec 016 S-5: a new password; its minimum is the admin's policy, checked by the auth hook (server/password-policy.ts). */
export const newPassword = z
  .object({ newPassword: z.string().min(1, 'invalidInput').max(1024, 'invalidInput') })
  .strict()

/** spec 016 S-8: a mark is a notice id or `accountId@YYYY-MM`, 1–200 characters; one request adds and drops at most 500. */
const markKey = z.string().min(1, 'invalidInput').max(200, 'invalidInput')
const markList = z.array(markKey).max(500, 'invalidInput')
export const noticeMarks = z
  .object({
    read: z.object({ add: markList.optional(), drop: markList.optional() }).strict().optional(),
    maturityKept: z.object({ add: markList.optional() }).strict().optional(),
  })
  .strict()
  .refine(
    (b) =>
      (b.read?.add?.length ?? 0) +
        (b.read?.drop?.length ?? 0) +
        (b.maturityKept?.add?.length ?? 0) <=
      500,
    'invalidInput',
  )

/** spec 015 S-10: the external app connection (OAuth) switch. */
export const oauthSwitch = z.object({ enabled: z.boolean() }).strict()

// ── Password policy and API key management (spec 013 rc.3 W-20: S-24, S-25, S-26) ──
const wholeIn = (lo: number, hi: number, msg: MsgKey) =>
  z.number(msg).int(msg).min(lo, msg).max(hi, msg)

/** PUT /api/admin/password-policy — the whole policy (S-26: minimum 8..128, attempts 3..20, minutes 1..1440). */
export const passwordPolicy = z
  .object({
    minLength: wholeIn(8, 128, 'pwMinLengthRange'),
    lockout: z
      .object({
        enabled: z.boolean(),
        attempts: wholeIn(3, 20, 'pwAttemptsRange'),
        minutes: wholeIn(1, 1440, 'pwMinutesRange'),
      })
      .strict(),
  })
  .strict()

/**
 * PATCH /api/keys/:id — any of: `name` (the key name rule), `write` (true: read + write proposals, false: read only),
 * `confirm` (for a write key, as at create), `extendDays` (the expiry becomes now + that many days; null = no expiry,
 * only while the server allows it). `write: false` with `confirm` is refused like at create.
 */
export const keyUpdate = z
  .object({
    name: z.string().trim().min(1, 'keyNameReq').max(32, 'keyNameMax').optional(),
    write: z.boolean().optional(),
    confirm: z.enum(['ui', 'chat']).optional(),
    extendDays: z
      .number()
      .int('keyExtendInt')
      .min(1, 'keyExtendRange')
      .max(365, 'keyExtendRange')
      .nullable()
      .optional(),
  })
  .strict()
  .refine((k) => Object.keys(k).length > 0, { message: 'nothingToChange' })
  .refine((k) => k.confirm === undefined || k.write !== false, {
    message: 'keyConfirmNeedsWrite',
    path: ['confirm'],
  })
