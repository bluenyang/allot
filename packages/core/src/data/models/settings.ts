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
  /**
   * Days after an account's last balance record before the bell asks for a new one (spec 029 R-1, R-2); default 35,
   * 0 = both balance-record notices off (R-1, R-3).
   */
  balanceStaleDays?: number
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
