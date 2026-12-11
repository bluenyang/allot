import type { DayShift } from './settings.ts'

export type BudgetGroup = 'saving' | 'invest'

/**
 * A bank account (spec 013 S-5). With a `group` it is an item of the Savings or Investment menu: its
 * monthly `amount` (amount split; `amounts` = phaseId → amount) or `ratio` (ratio split) goes to it from
 * `from` until `stopFrom` (that month and later: nothing).
 */
/** What an account is for (spec 023 R-1). The pay account shows as 'pay' whatever it holds. */
export type AccountUse = 'living' | 'subs' | 'saving' | 'invest' | 'other'

/** The tag colours of an account or an outgo card on the flow map (spec 027 R-3, D-3). */
export const TAG_COLORS = [
  'rose',
  'plum',
  'sky',
  'lime',
  'yellow',
  'olive',
  'brown',
  'slate',
] as const
export type TagColor = (typeof TAG_COLORS)[number]

export interface Account {
  id: string
  name: string
  role: string
  inflow: string
  outflow: string
  bank?: string
  last4?: string
  kind?: string
  rate?: string
  term?: string
  buffer?: number
  goal?: number | null
  annualLimit?: number | null
  /** What it is for (spec 023 R-1): the one value every screen reads; saving / invest = an item of that menu. */
  use?: AccountUse
  amount?: number
  ratio?: number | null
  from?: string | null
  stopFrom?: string | null
  goalAck?: number | null
  /** where the money goes at maturity (free text, spec 013 S-15) */
  afterMaturity?: string
  note?: string
  amounts?: Record<string, number>
  /** A kit icon name (spec 019 S-19); null or left out = the default of its kind. */
  icon?: string | null
  /** Its tag colour on the flow map (spec 027 R-3); null or left out = none. */
  color?: TagColor | null
}

/**
 * A regular transfer between two accounts (spec 019 S-8): `amount` leaves `fromAccountId` and comes into `toAccountId`
 * on day `day` of every month named `fromYm` or later, before `stopYm` (that month and later: nothing; null = no end).
 * A day past a month's end is its last day; `shift` is its weekend and holiday rule. Not part of the left over.
 */
export interface AccountTransfer {
  id: string
  name: string
  fromAccountId: string
  toAccountId: string
  amount: number
  day: number
  fromYm: string // YYYY-MM
  stopYm: string | null // YYYY-MM
  shift: DayShift
  note?: string
  /** A kit icon name (spec 019 S-24, the S-19 rule); null or left out = the receiving account's icon, else the default. */
  icon?: string | null
}

/** What an outgo card holds (spec 019 S-35): a subscription, a living item, a one-off spending or a credit card. */
export type OutgoItemType = 'subscription' | 'living' | 'spending' | 'card'
export interface OutgoItemRef {
  type: OutgoItemType
  id: string
}
/**
 * An outgo card of the money flow (spec 019 S-35): a bundle of what goes out, attached to an income card or an account
 * card — exactly one of `sourceAccountId` (an account) and `sourceIncome` ('salary' or an income's id). 'regular' (정기지출)
 * and 'general' (일반지출) hold `items` (one item is in one card only); 'deposit' (예적금) names `depositAccountId` and
 * shows what goes into that account in the month. A grouping: the money is worked out as before (S-26, S-31), except that
 * an item with no account of its own (a living item, a subscription with no way of paying) leaves from the card's source.
 */
export interface OutgoCard {
  id: string
  kind: 'regular' | 'general' | 'deposit'
  name: string
  icon?: string | null
  /** Its tag colour on the flow map (spec 027 R-3); null or left out = none. */
  color?: TagColor | null
  sourceAccountId?: string | null
  sourceIncome?: string | null
  depositAccountId?: string | null
  items: OutgoItemRef[]
}

/** One month's amount of a target, in place of its phase amount for that month (spec 013 S-14). */
export interface MonthAdjust {
  id: string
  ym: string // YYYY-MM
  targetId: string
  amount: number
  reason?: string
}

/** A balance written down on a date (spec 013 S-6). */
export interface Balance {
  id: string
  accountId: string
  date: string // YYYY-MM-DD
  amount: number
  /** money put in at once that day (review 1 F-12); the yearly contribution counts it */
  deposit?: number | null
  note?: string
}
