/**
 * A currency code (ISO 4217, three capitals; spec 013 S-23): 'KRW' (the base), 'USD' (its rate in Settings) or the code
 * of a ForeignCurrency. Was 'KRW' | 'USD' up to 0.1.7-rc.2.
 */
export type Currency = string
export type Cycle = 'monthly' | 'yearly'
export type PayPath = 'direct' | 'google' | 'apple' | 'telecom'
export type SubStatus = 'active' | 'cancelled' | 'company'
export type Category = 'ai' | 'telecom' | 'content' | 'tool' | 'insurance' | 'life' | 'other'

/** 요금에 영향을 주는 필드. 플랜 변경(PlanChange)은 이 필드만 바꾼다. */
export interface Plan {
  plan: string
  amount: number
  currency: Currency
  vat: number // USD 항목만 의미 있음 (%)
  cycle: Cycle
  status: SubStatus
}

export interface Subscription extends Plan {
  id: string
  name: string
  category: Category
  nextDate: string // YYYY-MM-DD, 주기만큼 더해 이후 결제일 계산
  path: PayPath
  verified: boolean // 영수증으로 금액·VAT 확인
  note?: string
  /**
   * How it is paid (spec 018 S-8): a card or an account, never both; neither = not said. The balance projection takes
   * the charges out of the card's paying account on the card's bill date, or out of the account on the charge date.
   */
  cardId?: string | null
  accountId?: string | null
}

/** 예약된 플랜 전환. effective가 없으면 '날짜 미정'으로 보관만 한다. */
export interface PlanChange {
  id: string
  subId: string
  effective: string | null // YYYY-MM-DD
  to: Partial<Plan>
  note: string
}
