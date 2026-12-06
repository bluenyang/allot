import type { Currency } from './subscription.ts'

/**
 * A card (spec 013 S-13): its bill is paid from `accountId` on `billingDay` (null = the settings' billing day).
 * `usageFrom` (spec 018 S-2) is the first day of its usage period, 1..31: something bought in a period is billed on the
 * first billing date after the period ends. Empty = billed on the billing day of the month after the purchase.
 */
export interface Card {
  id: string
  name: string
  last4: string
  accountId: string | null
  billingDay: number | null
  usageFrom?: number | null
  note?: string
}

export interface Debt {
  id: string
  name: string
  principal: number
  rate: string
  method: string
  plan: string
}

/** 나머지 금액을 나누는 방식. 마지막 항목이 남는 금액을 받는다. */
export interface RemainderSplit {
  id: string
  name: string
  code: string
  ratio: number // 0~1
}

/** How a spending is paid: all at once, in card installments, split by the user, or by card from the paying account's buffer, refilled over months (spec 013 S-8). */
export type SpendHow = 'lump' | 'installment' | 'split' | 'buffer'
/** Where the money comes from: the card (billed on the billing day), the salary account, or the subscription account. */
export type PayBy = 'card' | 'salary' | 'subs'
/** A round is still to pay, paid, or merged into another round by an early payoff. */
export type RoundState = 'left' | 'paid' | 'merged'
/** The gap between the rounds of a split spending. */
export type SpendInterval = 'monthly' | 'biweekly' | 'custom'

export interface SpendingRound {
  no: number
  date: string // YYYY-MM-DD
  amount: number // KRW, whole won
  state: RoundState
  edited: boolean
}

export interface Spending {
  id: string
  name: string
  note?: string
  category: string
  bought: string // YYYY-MM-DD
  amount: number
  currency: Currency
  fxRate: number | null // the rate used for a USD amount
  fxBuffer: number | null // the buffer % used with it; both fixed when the spending is saved (S-3)
  how: SpendHow
  payBy: PayBy
  count: number
  fee: number // KRW, 0 = interest free
  interval: SpendInterval | null // split only
  cancelled: boolean
  /** The card it was paid with (spec 013 S-13); a buffer use needs one with a paying account. */
  cardId?: string | null
  /** Buffer use: the first refill date (spec 013 S-8); null otherwise. */
  refillFrom?: string | null
  rounds: SpendingRound[]
}
