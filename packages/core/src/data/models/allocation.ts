/** The old living row (until 0.1.6): still accepted by PUT /api/living and answered by /api/state, as the three coded items (spec 013 S-2). */
export interface Living {
  food: number
  transit: number
  allowance: number
}

export type LivingCode = 'food' | 'transit' | 'allowance'

/** A living-cost item (spec 013 S-2). `amounts`: phaseId → the amount in that phase (S-4). */
export interface LivingItem {
  id: string
  name: string
  kind: string
  payMethod: string
  amount: number
  from: string | null // YYYY-MM; null = from the start
  code: LivingCode | null
  note?: string
  amounts: Record<string, number>
}

/** 월급이 가는 곳. 이름은 사용자 데이터이고, 종류가 금액 계산 방식을 정한다. */
export type AllocationKind =
  | 'living'
  | 'subscriptions'
  | 'fixed'
  | 'remainder'
  | 'saving'
  | 'invest'
export interface AllocationTarget {
  id: string
  name: string
  kind: AllocationKind // living: 생활비 합계 · subscriptions: 구독 필요 이체액 · fixed: 구간별 금액 · remainder: 나머지 전부 · saving/invest: 그 메뉴 항목 합계 (spec 013 S-3)
  note?: string
  /** The account its money goes to (spec 013 S-5). */
  accountId?: string | null
  /**
   * How its amount is found (spec 019 S-26; the kind is only its label, S-25): 'amount' = the phase's amount, 'outgo' =
   * what leaves its account that month (`outgoPlan` in calc.ts), 'remainder' = the left over (kind 'remainder'). Left
   * out = what its kind meant up to rc.2 (`modeOf`). Savings / Investment take their items' sum.
   */
  amountMode?: TargetAmountMode
  /** A kit icon name (spec 019 S-19); null or left out = the default of its kind. */
  icon?: string | null
  /** A fixed target sends from this month (null or left out = from the start; spec 019 S-16, rc2-7b) */
  fromYm?: string | null
  /** … until the month before this one (null or left out = no end) */
  stopYm?: string | null
}
/**
 * How a target's amount is found (spec 019 S-26): 'amount' = 고정 (the phase's amount), 'outgo' = 나가는 만큼 (what leaves
 * its account that month), 'remainder' = 여유 전부 (the remainder target). `modeOf` in calc.ts reads a target without one.
 */
export type TargetAmountMode = 'amount' | 'outgo' | 'remainder'

/** 구간. 고정 대상(kind 'fixed')별 금액을 가진다. */
export interface Phase {
  id: string
  label: string
  name: string
  from: string // YYYY-MM
  to: string | null // YYYY-MM, 포함
  amounts: Record<string, number> // targetId → 금액 (fixed 대상, 비율로 나누는 saving·invest 대상의 총액)
  note?: string
}
