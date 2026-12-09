import type { AllocationKind, OutgoItemType } from '../data/types.ts'
import type { OutgoPlan } from '../distribution/types.ts'
import type { monthMoney } from '../money/month.ts'

/** What an account is for (R-2): the label of the targets that send to it; 'pay' = the account the salary comes into. */
export type FlowKind = 'pay' | 'living' | 'subs' | 'saving' | 'invest' | 'other'
export const KIND_OF_LABEL: Record<AllocationKind, FlowKind> = {
  living: 'living',
  subscriptions: 'subs',
  saving: 'saving',
  invest: 'invest',
  fixed: 'other',
  remainder: 'other',
}

/** One line of an account card: money that comes in or goes out, with the card at the other end (`peer`). */
export interface MfLine {
  key: string
  /**
   * income: an income card; try: a take-home tried on the screen (never saved); target: a target's amount; group: a
   * Savings / Investment target's item; card: the card money of an account nobody carries, sent from the pay account;
   * transfer: a regular transfer; pool: an income that comes into another account and is split in the pay account;
   * rest: the left over a 여유 전부 target takes; outgo: an outgo card of the account
   */
  kind: 'income' | 'try' | 'target' | 'group' | 'card' | 'transfer' | 'pool' | 'rest' | 'outgo'
  amount: number
  /** the card at the other end: an account card (`ac:`), an outgo card or an income card; none = stays here */
  peer?: string
  date?: string
  targetId?: string
  transferId?: string
  incomeKey?: string
  /** a target whose account is the pay account or none: its money stays in the pay account */
  kept?: true
  /** money into the pay account that is not the month's income (a regular transfer back): not in its 여유 */
  apart?: true
}

export interface MfIncome {
  id: string
  /** 'salary', an income's id, or 'x:<id>' for money that came in once */
  key: string
  name: string | null
  amount: number
  expected: number | null
  received: number | null
  date: string
  /** the account card it comes into */
  to: string
  extra: boolean
}

export interface MfAccount {
  /** `ac:<account id>`; the unnamed pay account is `ac:` */
  id: string
  accountId: string | null
  pay: boolean
  kind: FlowKind
  in: MfLine[]
  out: MfLine[]
  inSum: number
  outSum: number
  /** in − out (the pay account: the month's 여유) */
  left: number
  /** the 예적금 outgo cards (spec 019 S-36) that name this account */
  deposits: string[]
  /** the 나가는 만큼 of the target that carries this account (R-4) */
  needed?: MfNeeded
}

export type MfItemType = 'subscription' | 'living' | 'spending' | 'refill'
export interface MfItem {
  type: MfItemType
  id: string
  name: string
  amount: number
  date: string
  /** what was really charged for a subscription charge, when written down (the amount stays the expected one, except on the pay account) */
  actual?: number
  /** a spending paid with a card that has no paying account */
  noAccount?: true
}
/** An item the user put in an outgo card that is counted in another one (R-3): `where` is that card. */
export interface MfMoved {
  type: OutgoItemType
  id: string
  where: string
  amount: number
}

export interface MfOutgo {
  /** `oc:<id>` a user's card; `bill:<card>` a credit card's bill; `subs:<acc>`, `living:<acc>`, `spend:<acc>` the items in no user card */
  id: string
  kind: 'user' | 'bill' | 'subs' | 'living' | 'spend'
  userKind?: 'regular' | 'general'
  outgoId?: string
  cardId?: string
  /** the account card it leaves */
  account: string
  accountId: string | null
  name: string
  date: string
  amount: number
  items: MfItem[]
  moved: MfMoved[]
}

export interface MfNeededLine {
  key: string
  /** outgo: an outgo card of the account; transfer / transferIn: a regular transfer out / in; fx: the currency margin; round: the round-up; adjust: this month's adjustment or what is outside the target's months */
  kind: 'outgo' | 'transfer' | 'transferIn' | 'fx' | 'round' | 'adjust'
  amount: number
  outgo?: string
  transferId?: string
  /** an item in no outgo card this month (a yearly subscription's share in a month it is not charged): its name */
  name?: string
}
export interface MfNeeded {
  targetId: string
  account: string
  lines: MfNeededLine[]
  total: number
}

export interface MfLink {
  from: string
  to: string
  amount: number
  kind: MfLine['kind']
}

export interface MoneyFlow {
  ym: string
  payAccountId: string | null
  /** the pay account's card id */
  pay: string
  incomes: MfIncome[]
  accounts: MfAccount[]
  outgo: MfOutgo[]
  needed: MfNeeded[]
  links: MfLink[]
  /** the left over and where it goes: a 여유 전부 target's account card, else it stays in the pay account */
  rest: { amount: number; to: string | null; targetId: string | null }
  /** what came in, what the targets send (보냄), the spendings no target sends (빠짐), the left over (여유) — 현황's four numbers */
  totals: { in: number; sent: number; spend: number; rest: number }
  money: ReturnType<typeof monthMoney>
  plan: OutgoPlan
  period: { start: string; end: string }
  transferDate: string
}
