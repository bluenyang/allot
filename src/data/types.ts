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

export interface Settings {
  netPay: number
  fxRate: number
  fxBuffer: number // %
  payDay: number
  transferDay: number
  billingDay: number
  subRound: number // 구독 이체 올림 단위
  /**
   * On a weekend or holiday, each date by its own rule (spec 018 S-1; one rule `dayShift` for all up to 0.1.9): the pay
   * day, the transfer day and the card billing day (a card's own billing day uses the billing rule).
   */
  payShift: DayShift
  transferShift: DayShift
  billingShift: DayShift
  /**
   * What a "month" is (spec 018 S-3); a state saved before 0.1.10 has none of the three: 'calendar', no card, 'auto'.
   * 'card' counts by the usage period of the card `monthBasisCardId`, 'pay' from one actual pay date to the next.
   */
  monthBasis?: MonthBasis
  monthBasisCardId?: string | null
  /** Which calendar month a period is named after: the one it starts in, the one it ends in, or by its first day. */
  monthNaming?: MonthNaming
  /** The account the salary comes into (spec 019 S-10); null or missing = the unnamed pay account, as before. */
  payAccountId?: string | null
  /** How the Savings and Investment menus split their total (spec 013 S-3). */
  savingSplit?: SplitMode // default 'amount'
  investSplit?: SplitMode // default 'ratio'
  /** USD rate refreshed once a day from the public rate (spec 013 S-23); off = by hand. */
  fxAuto?: boolean
  /** Written by the server only: the last refresh (ISO time) and why the last try failed. */
  fxAutoAt?: string | null
  fxAutoError?: string | null
}

/** A foreign currency other than USD (spec 013 S-23): KRW per unit and the buffer % for subscriptions in it. */
export interface ForeignCurrency {
  id: string
  code: string
  rate: number
  buffer: number
  auto: boolean
  autoAt?: string | null
  autoError?: string | null
}

/** The settings with the rates of every foreign currency: what the subscription sums need (spec 013 S-23). */
export type Priced = Settings & { currencies: ForeignCurrency[] }

/** A monthly date of the user's own on the calendar and the schedule (spec 013 S-22, A-36); not part of any sum. */
export interface ScheduleItem {
  id: string
  name: string
  day: number
  accountId: string | null
  direction: 'in' | 'out'
  note?: string
  /** On a weekend or holiday: this date's own rule (spec 018 S-1). */
  shift: DayShift
}

export type SplitMode = 'amount' | 'ratio'

export type DayShift = 'none' | 'before' | 'after'

/** What a month is counted by (spec 018 S-3): the calendar month, a card's usage period, or pay date to pay date. */
export type MonthBasis = 'calendar' | 'card' | 'pay'
/** 'auto': a period whose first day is the 15th or earlier is named after the month it starts in, a later one after the month it ends in. */
export type MonthNaming = 'auto' | 'start' | 'end'

/** 표시 설정과 테마 (spec 007 S-7, S-8). 색이 null이면 기본 색. */
export interface Preferences {
  themeMode: 'system' | 'light' | 'dark'
  primary: string | null
  accent: string | null
  radius: 'sharp' | 'base' | 'soft'
  density: 'base' | 'compact'
  dateFormat: 'iso' | 'dot' | 'us'
  amountUnit: 'won' | 'thousand' | 'man'
  negative: 'minus' | 'paren' | 'red'
  /** Screen and message language (spec 008 S-9); null follows the browser. */
  language: 'ko' | 'en' | null
  /** IANA time zone of "today" and "this month" (spec 013 S-22); default Asia/Seoul. */
  timezone?: string
}

/**
 * 공휴일 규칙 하나 (spec 007 S-9). rrule은 iCalendar RRULE 본문(FREQ=YEARLY;…),
 * 음력은 RSCALE=DANGI. rdate·exdate는 YYYY-MM-DD. substitute: 그 요일(또는 다른 공휴일)과 겹치면
 * 다음 첫 평일이 대체공휴일 — since 연도부터.
 */
export interface HolidayRule {
  name: string
  rrule?: string
  rdate?: string[]
  exdate?: string[]
  substitute?: { on: ('SA' | 'SU')[]; since?: number }
}

/** 공휴일 세트. builtin이면 규칙은 코드에 있고 켬/끔만 저장한다. */
export interface HolidaySet {
  id: string
  name: string
  enabled: boolean
  builtin: string | null
  rules: HolidayRule[]
}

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

export type EventKind =
  | '통장'
  | '구독'
  | '분배'
  | '정책'
  | '세금'
  | '카드'
  | '저축'
  | '수입'
  | '대출'
  | '투자'
export type EventState = 'done' | 'doing' | 'todo'

export interface PlanEvent {
  id: string
  when: string // YYYY-MM 또는 YYYY-MM~MM
  kind: EventKind
  title: string
  state: EventState
}

export interface CheckItem {
  id: string
  text: string
  done: boolean
}

export type BudgetGroup = 'saving' | 'invest'

/**
 * A bank account (spec 013 S-5). With a `group` it is an item of the Savings or Investment menu: its
 * monthly `amount` (amount split; `amounts` = phaseId → amount) or `ratio` (ratio split) goes to it from
 * `from` until `stopFrom` (that month and later: nothing).
 */
/** What an account is for (spec 023 R-1). The pay account shows as 'pay' whatever it holds. */
export type AccountUse = 'living' | 'subs' | 'saving' | 'invest' | 'other'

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

/** A regular income (spec 014 S-2). The salary is not one: it is `Settings.netPay` on `Settings.payDay`. */
export interface IncomeItem {
  id: string
  name: string
  cycle: 'monthly' | 'yearly'
  /** 1–12 for a yearly income, null for a monthly one */
  month?: number | null
  /** day of the month (past the month's end = its last day) */
  day: number
  /** the expected amount */
  amount: number
  accountId?: string | null
  note?: string
}

/** Money received for one income in one month (spec 014 S-3); `itemId` null = the salary. A month may hold several. */
export interface IncomeReceipt {
  id: string
  itemId: string | null
  ym: string // YYYY-MM
  amount: number
  date?: string | null // YYYY-MM-DD
  note?: string
  /** who wrote it down (spec 020 D-2); the rows from before it are 'manual'. Optional in a body: left out = 'manual' for a new one, the saved one on an update. */
  source?: ActualSource
}

/** Who wrote an actual amount or a receipt down (spec 020 D-1, D-2): from a receipt, by hand, by an agent. Only a record: no sum reads it. */
export type ActualSource = 'receipt' | 'manual' | 'agent'
/** What an actual amount is for (spec 020 D-1): a subscription's charge of a month, a lump-sum spending, one round of any other spending. */
export type ActualSubject = 'sub' | 'spend' | 'round'

/**
 * What was really paid (spec 020 D-1, table `actual_amount`): `amount` (whole KRW, a foreign charge as billed in KRW) in
 * place of the expected amount. The key is `subject` with `subId` + `ym` ('sub': the month whose period holds the charge
 * date), `spendingId` ('spend', a lump sum) or `spendingId` + `roundNo` ('round'); one row per key, a second write for
 * the same key changes the first. `date` is the day it was paid, shown only (no sum reads it).
 */
export interface ActualAmount {
  id: string
  subject: ActualSubject
  subId?: string | null
  spendingId?: string | null
  roundNo?: number | null
  ym?: string | null // YYYY-MM, a subscription's month only
  amount: number
  date?: string | null // YYYY-MM-DD
  source: ActualSource
  note?: string
}

/** Money that came in once ("기타", spec 014 S-4); it counts in the month of `date`. */
export interface IncomeExtra {
  id: string
  date: string // YYYY-MM-DD
  name: string
  amount: number
  note?: string
}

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

// ---------- one-off spending (spec 011 S-2) ----------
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
