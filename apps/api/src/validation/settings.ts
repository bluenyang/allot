import { isTimeZone, timeZoneName } from '@allot/core/calc'
import { ruleProblem } from '@allot/core/holidays'
import { z } from 'zod'

import { m, type MsgKey } from '../messages'
import {
  date,
  INT_MAX,
  won,
  day,
  text,
  optText,
  currency,
  dayShift,
  monthBasis,
  monthNaming,
} from './common'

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
  // Days until the balance-record notice (spec 029 R-2): 0 turns both balance notices off; left out = keep the saved value.
  balanceStaleDays: z.number().int().min(0).max(INT_MAX).optional(),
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
