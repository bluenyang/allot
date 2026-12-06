import type {
  ActualAmount,
  Account,
  AccountTransfer,
  AccountUse,
  AllocationKind,
  AllocationTarget,
  Balance,
  BudgetGroup,
  Card,
  Currency,
  Cycle,
  DayShift,
  ForeignCurrency,
  IncomeExtra,
  IncomeItem,
  IncomeReceipt,
  Living,
  LivingItem,
  MonthAdjust,
  MonthBasis,
  MonthNaming,
  OutgoCard,
  OutgoItemType,
  PayBy,
  Phase,
  Plan,
  PlanChange,
  Priced,
  RemainderSplit,
  Settings,
  SpendHow,
  Spending,
  SpendingRound,
  SpendInterval,
  SplitMode,
  Subscription,
  TargetAmountMode,
} from '../data/types'

export const DAY = 86_400_000

// ---------- dates ----------
export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function ymOf(d: Date): string {
  return ymd(d).slice(0, 7)
}
export function today(): Date {
  const n = new Date()
  return new Date(n.getFullYear(), n.getMonth(), n.getDate())
}
/** The default time zone of "today" (spec 013 S-22). */
export const DEFAULT_TIMEZONE = 'Asia/Seoul'
/**
 * The canonical spelling of an IANA time zone name this runtime knows ('asia/seoul' → 'Asia/Seoul'), or null for
 * anything else, a UTC offset like '+09:00' included (spec 013 S-26: an IANA name).
 */
export function timeZoneName(tz: string): string | null {
  if (typeof tz !== 'string' || !/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(tz))
    return null
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone
  } catch {
    return null
  }
}
/** Is `tz` an IANA time zone name this runtime knows (spec 013 S-26)? */
export const isTimeZone = (tz: string): boolean => timeZoneName(tz) !== null
/**
 * Today's date in the time zone `tz` (spec 013 S-22), as a local midnight Date like today(); `now` for tests.
 * An unknown or missing zone falls back to the default one.
 */
export function todayIn(tz: string | null | undefined, now: Date = new Date()): Date {
  const zone = tz && isTimeZone(tz) ? tz : DEFAULT_TIMEZONE
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const n = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return new Date(n('year'), n('month') - 1, n('day'))
}
export function addMonths(d: Date, n: number): Date {
  const y = d.getFullYear()
  const m = d.getMonth() + n
  const last = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(d.getDate(), last))
}
export function addYm(ym: string, n: number): string {
  return ymOf(addMonths(parseDate(ym + '-01'), n))
}
export function ymRange(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addYm(from, i))
}

// ---------- monthly dates (spec 007 S-10) ----------
export interface MonthDate {
  nominal: string // YYYY-MM-DD: the set day, or the month's last day when the month is shorter
  date: string // after the weekend/holiday shift
  shifted: Exclude<DayShift, 'none'> | null
  /** No business day within SHIFT_LIMIT days: `date` is the set day, unshifted. */
  unresolved?: true
}

/**
 * One monthly day of `ym`, moved off weekends and holidays as `shift` says: 'before' = the
 * business day before, 'after' = the one after, 'none' = as set. `off` holds the holiday dates
 * (src/lib/holidays.ts makes them; this module stays free of that dependency).
 */
/** How far a monthly date may move (review 2, F1/F3): callers supply the holidays of the month before and after. */
export const SHIFT_LIMIT = 31
export function monthDay(
  ym: string,
  day: number,
  shift: DayShift,
  off: ReadonlySet<string>,
): MonthDate {
  const first = parseDate(ym + '-01')
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const nominal = new Date(first.getFullYear(), first.getMonth(), Math.min(day, last))
  const closed = (d: Date) => d.getDay() === 0 || d.getDay() === 6 || off.has(ymd(d))
  let d = nominal
  if (shift !== 'none') {
    const step = shift === 'before' ? -1 : 1
    for (let i = 0; closed(d) && i < SHIFT_LIMIT; i++)
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step)
    // Never hand back a closed day as the result (review 1, R5).
    if (closed(d))
      return { nominal: ymd(nominal), date: ymd(nominal), shifted: null, unresolved: true }
  }
  const moved = ymd(d) !== ymd(nominal)
  return { nominal: ymd(nominal), date: ymd(d), shifted: moved && shift !== 'none' ? shift : null }
}

/** The three monthly dates of the settings; each has its own weekend and holiday rule (spec 018 S-1). */
export type ShiftDate = 'pay' | 'transfer' | 'billing'
type Shifts = Pick<Settings, 'payShift' | 'transferShift' | 'billingShift'>

/** The rule of one of the three dates ('none' when it is not set). A card's own billing day uses the billing rule. */
export function shiftOf(s: Partial<Shifts>, which: ShiftDate): DayShift {
  return (
    (which === 'pay' ? s.payShift : which === 'transfer' ? s.transferShift : s.billingShift) ??
    'none'
  )
}

/**
 * Does any rule move a date off weekends and holidays — one of the three dates', or a schedule item's own? When none
 * does, no holiday list is needed: every caller that skips loading one asks this (spec 018 S-1).
 */
export function needsHolidays(
  s: Partial<Shifts>,
  schedules: readonly { shift?: DayShift }[] = [],
): boolean {
  return (
    shiftOf(s, 'pay') !== 'none' ||
    shiftOf(s, 'transfer') !== 'none' ||
    shiftOf(s, 'billing') !== 'none' ||
    schedules.some((x) => (x.shift ?? 'none') !== 'none')
  )
}

/** Pay day, transfer day and card billing day of `ym`, each moved by its own rule (spec 007 S-10, spec 018 S-1). */
export function monthDates(ym: string, s: Settings, off: ReadonlySet<string>) {
  return {
    pay: monthDay(ym, s.payDay, shiftOf(s, 'pay'), off),
    transfer: monthDay(ym, s.transferDay, shiftOf(s, 'transfer'), off),
    billing: monthDay(ym, s.billingDay, shiftOf(s, 'billing'), off),
  }
}

// ---------- plan state at a month ----------
/**
 * 해당 월까지 발효된 변경을 순서대로 적용한 플랜. A change counts from the month its effective date lies in: the month of
 * the basis `ctx` (spec 018 S-3), the calendar month without one.
 */
export function planAt(
  sub: Subscription,
  changes: PlanChange[],
  ym: string,
  ctx: MonthCtx = CALENDAR,
): Subscription {
  return changes
    .filter((c) => c.subId === sub.id && c.effective && ymOfDate(c.effective, ctx) <= ym)
    .sort((a, b) => (a.effective! < b.effective! ? -1 : 1))
    .reduce<Subscription>((acc, c) => Object.assign(acc, c.to), { ...sub })
}

/**
 * The plan in force on `date` (YYYY-MM-DD): every change whose effective date is that day or earlier, applied in order
 * (spec 018 S-7). A charge is priced with this, by its own date; the monthly sums (the monthly cost, the subscription
 * transfer, the allocation's subscription amount) keep `planAt`, by the month's name.
 */
export function planOn(sub: Subscription, changes: PlanChange[], date: string): Subscription {
  return changes
    .filter((c) => c.subId === sub.id && c.effective && c.effective <= date)
    .sort((a, b) => (a.effective! < b.effective! ? -1 : 1))
    .reduce<Subscription>((acc, c) => Object.assign(acc, c.to), { ...sub })
}

/** Settings and the foreign currencies together (spec 013 S-23): what the subscription sums take. */
export const priced = (s: Settings, currencies: ForeignCurrency[] = []): Priced => ({
  ...s,
  currencies,
})

/**
 * KRW per unit and the transfer buffer % of a currency (spec 013 S-23): 1 and 0 for KRW, the settings' for USD, the
 * list's for any other code. A code that is not in the list (it cannot be saved, A-35) counts as rate 0.
 */
export function rateOf(code: Currency, s: Priced): { rate: number; buffer: number } {
  if (code === 'KRW') return { rate: 1, buffer: 0 }
  if (code === 'USD') return { rate: s.fxRate, buffer: s.fxBuffer }
  const c = s.currencies.find((x) => x.code === code)
  return c ? { rate: c.rate, buffer: c.buffer } : { rate: 0, buffer: 0 }
}

export function chargeKrw(p: Plan, s: Priced): number {
  if (p.currency === 'KRW') return p.amount
  return p.amount * (1 + (p.vat || 0) / 100) * rateOf(p.currency, s).rate
}
export function monthlyKrw(p: Plan, s: Priced): number {
  const k = chargeKrw(p, s)
  return p.cycle === 'yearly' ? k / 12 : k
}

export interface TransferCalc {
  monthlySum: number
  yearlyMonthly: number
  usdMonthly: number
  /** every foreign-currency item, USD included (spec 013 S-23) */
  foreignMonthly: number
  buffer: number
  needed: number // 1,000원 올림
  transfer: number // 구독 이체 올림 단위로 올린 금액
  items: { sub: Subscription; monthly: number }[]
}

/**
 * 구독료 통장 계산기와 같은 식. `extra`: one-off spending paid from the subscription account that month (spec 011 S-5), added
 * before the round-ups. `ctx`: the month basis the plan changes are placed by (`planAt`).
 */
export function transferAt(
  subs: Subscription[],
  changes: PlanChange[],
  s: Priced,
  ym: string,
  extra = 0,
  ctx: MonthCtx = CALENDAR,
): TransferCalc {
  let monthlySum = 0
  let yearlyMonthly = 0
  let usdMonthly = 0
  let foreignMonthly = 0
  // the monthly sum per foreign currency: each takes its own buffer % (USD: the settings' one, the same sum as before)
  const byCode = new Map<string, number>()
  const items: TransferCalc['items'] = []
  for (const base of subs) {
    const p = planAt(base, changes, ym, ctx)
    if (p.status !== 'active') continue
    const m = monthlyKrw(p, s)
    if (p.cycle === 'yearly') yearlyMonthly += m
    else monthlySum += m
    if (p.currency === 'USD') usdMonthly += m
    if (p.currency !== 'KRW') {
      foreignMonthly += m
      byCode.set(p.currency, (byCode.get(p.currency) ?? 0) + m)
    }
    items.push({ sub: p, monthly: m })
  }
  items.sort((a, b) => b.monthly - a.monthly)
  let buffer = 0
  for (const [code, sum] of byCode) buffer += (sum * rateOf(code, s).buffer) / 100
  const raw = monthlySum + yearlyMonthly + buffer + extra
  const needed = Math.ceil(raw / 1000) * 1000
  const transfer = Math.ceil(needed / s.subRound) * s.subRound
  return { monthlySum, yearlyMonthly, usdMonthly, foreignMonthly, buffer, needed, transfer, items }
}

/** 해당 월에 처음 발효되는 변경 목록: the changes whose effective date lies in month `ym` of the basis `ctx` (the calendar month without one). */
export function changesIn(
  changes: PlanChange[],
  ym: string,
  ctx: MonthCtx = CALENDAR,
): PlanChange[] {
  return changes.filter((c) => c.effective && ymOfDate(c.effective, ctx) === ym)
}

// ---------- upcoming payments ----------
export function nextOccurrence(sub: Subscription, from: Date): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sub.nextDate)) return null
  const a = parseDate(sub.nextDate)
  const step = sub.cycle === 'yearly' ? 12 : 1
  let d = a
  let k = 0
  while (d < from && k < 1200) {
    k++
    d = addMonths(a, k * step)
  }
  // nextDate가 미래면 그 이전 회차도 범위 안일 수 있으니 한 주기 앞을 확인
  const prev = addMonths(d, -step)
  return prev >= from ? prev : d
}

export interface Payment {
  date: Date
  sub: Subscription
  krw: number
  dday: number
}

/** One stretch of the schedule with one plan: the dates `start` (included) to `end` (not included), as local-midnight times. */
interface Seg {
  start: number
  end: number
  cycle: Cycle
  bill: number
  active: boolean
}
const dateIn = (i: number, day: number) => {
  const y = Math.floor(i / 12)
  const m = i % 12
  return new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()))
}
const monthIdx = (d: Date) => d.getFullYear() * 12 + d.getMonth()
/** The month of a segment edge; an open edge (±Infinity) stays open. */
const edgeIdx = (t: number) => (Number.isFinite(t) ? monthIdx(new Date(t)) : t)
const okDate = (base: Subscription) => /^\d{4}-\d{2}-\d{2}$/.test(base.nextDate)
/**
 * The schedule's frame: the billing day, the one cycle ahead of a future anchor that may still be charged, and the
 * segments between the effective DATES of the plan changes — `[effective, next effective)`, each with the plan in force
 * on its first day (`planOn`, spec 018 S-7). A billing date is charged by the segment that holds it: its cycle, its
 * status. The charges are dates, whatever the month basis is (only the monthly sums follow the basis, S-3).
 * A yearly segment's billing month is the anchor's month; after a change from monthly to yearly it is the month of the
 * first billing date on or after that change's effective date.
 */
function frame(base: Subscription, changes: PlanChange[]) {
  const anchor = parseDate(base.nextDate)
  const day = anchor.getDate()
  const cuts = [
    ...new Set(changes.filter((c) => c.subId === base.id && c.effective).map((c) => c.effective!)),
  ].sort()
  const segs: Seg[] = []
  let bill = anchor.getMonth()
  for (let i = 0; i <= cuts.length; i++) {
    const from = i === 0 ? null : parseDate(cuts[i - 1]!)
    // the plan is the same on every day of a segment: it only changes on an effective date
    const plan = i === 0 ? base : planOn(base, changes, cuts[i - 1]!)
    if (from && plan.cycle === 'yearly' && segs[i - 1]!.cycle === 'monthly') {
      const m = monthIdx(from)
      bill = (dateIn(m, day) < from ? m + 1 : m) % 12
    }
    segs.push({
      start: from ? from.getTime() : -Infinity,
      end: i < cuts.length ? parseDate(cuts[i]!).getTime() : Infinity,
      cycle: plan.cycle,
      bill,
      active: plan.status === 'active',
    })
  }
  return { day, segs, floor: addMonths(anchor, base.cycle === 'yearly' ? -12 : -1) }
}

/**
 * The dates `base` is charged on within [from, end]. The schedule is fixed by the billing anchor
 * (`nextDate`) and the scheduled plan changes alone, never by the window asked for: the billing day
 * is the anchor's day, or the month's last day when the month is shorter (Jan 31 → Feb 28 → Mar 31).
 * The plan is a series of segments between the changes' effective dates, and each billing date goes by
 * the segment that holds it (spec 018 S-7): a change dated after a month's billing date leaves that
 * charge as it was, one dated on it or before it applies to it. A monthly segment charges every month;
 * a yearly one once a year, in the billing month — the anchor's month, or the month of the first
 * billing date on or after a change from monthly to yearly (that date is the first yearly charge).
 * A cancelled segment is not charged: the billing dates from the cancellation's effective date on are
 * gone, the earlier ones stay, and a plan that comes back is charged from its effective date on.
 * Only the months of the window are visited, so an old anchor or a far window costs the same. Nothing
 * before one cycle ahead of the anchor is charged (the date the user entered is the next one).
 */
export function paymentDates(
  base: Subscription,
  changes: PlanChange[],
  from: Date,
  end: Date,
): Date[] {
  if (!okDate(base)) return []
  const { day, segs, floor } = frame(base, changes)
  const lo = new Date(Math.max(from.getTime(), floor.getTime()))
  const loI = monthIdx(lo)
  const hiI = monthIdx(end)
  const out: Date[] = []
  for (const g of segs) {
    if (!g.active) continue
    // the segment's last month may hold a billing date before its end: visit it and let the dates decide
    for (let i = Math.max(loI, edgeIdx(g.start)); i <= Math.min(hiI, edgeIdx(g.end)); i++) {
      if (g.cycle === 'yearly' && i % 12 !== g.bill) continue
      const d = dateIn(i, day)
      const t = d.getTime()
      if (d >= lo && d <= end && t >= g.start && t < g.end) out.push(d)
    }
  }
  return out
}

/**
 * The next charge on or after `from`, by the same schedule as `paymentDates`, found segment by segment with
 * no horizon: a first charge any distance away is found. Null only when no segment charges again (a cancelled plan).
 */
export function nextPayment(base: Subscription, changes: PlanChange[], from: Date): Date | null {
  if (!okDate(base)) return null
  const { day, segs, floor } = frame(base, changes)
  const lo = Math.max(from.getTime(), floor.getTime())
  for (const g of segs) {
    if (!g.active || lo >= g.end) continue
    // the first billing date of this segment on or after `first`
    const first = Math.max(lo, g.start)
    let i = monthIdx(new Date(first))
    if (g.cycle === 'yearly') i += (((g.bill - i) % 12) + 12) % 12
    if (dateIn(i, day).getTime() < first) i += g.cycle === 'yearly' ? 12 : 1
    const d = dateIn(i, day)
    if (d.getTime() < g.end) return d
  }
  return null
}

/** The charges from `from` over `days` days, the soonest first: each with the plan in force on its date and that plan's amount. */
export function upcomingPayments(
  subs: Subscription[],
  changes: PlanChange[],
  s: Priced,
  from: Date,
  days: number,
): Payment[] {
  const end = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
  const out: Payment[] = []
  for (const base of subs) {
    for (const d of paymentDates(base, changes, from, end)) {
      // the plan in force on the charge's own date: a change dated after it in the same month does not price it (spec 018 S-7)
      const p = planOn(base, changes, ymd(d))
      out.push({
        date: d,
        sub: p,
        krw: chargeKrw(p, s),
        dday: Math.round((d.getTime() - from.getTime()) / DAY),
      })
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime())
}

/** Where a payment sits on the 31-day strip, in percent of its width (kept 2..97 so a dot stays inside). */
export const dotPercent = (dday: number, days = 31) =>
  Math.min(97, Math.max(2, (dday / days) * 100))

/**
 * The dots of the 31-day strip: payments (sorted by date) whose dots would sit closer than `dotPx` on a strip
 * `widthPx` wide share one dot. A cluster keeps all its members (indexes into `ddays`); its dot sits where its
 * first member does (spec 010 A-27).
 */
export function clusterDots(
  ddays: number[],
  widthPx: number,
  dotPx: number,
  days = 31,
): { pct: number; members: number[] }[] {
  const out: { pct: number; members: number[] }[] = []
  let anchor = -Infinity
  ddays.forEach((d, i) => {
    const pct = dotPercent(d, days)
    const x = (pct / 100) * widthPx
    const last = out[out.length - 1]
    if (last && x - anchor < dotPx) last.members.push(i)
    else {
      out.push({ pct, members: [i] })
      anchor = x
    }
  })
  return out
}

/** The first calendar day after `from` + `days` (local dates; no millisecond math, so a clock change cannot move it). */
const dayPlus = (from: Date, days: number) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)

export interface LaterPayment {
  date: Date
  sub: Subscription
  krw: number
  /** why it is listed: a yearly charge, or a new plan / amount */
  reason: 'yearly' | 'plan'
}

/**
 * Payments after the next 31 days, for the "31일 이후" list (spec 010 S-6): within one year of `from`,
 * per subscription the first payment that is yearly or charges a new plan or amount (a plan change
 * that comes in), at most `max` rows (3), the soonest first. A subscription whose only payments
 * are the plain monthly ones it pays now is left out.
 */
export function paysAfter31(
  subs: Subscription[],
  changes: PlanChange[],
  s: Priced,
  from: Date,
  max = 3,
): LaterPayment[] {
  const start = dayPlus(from, 31)
  const end = dayPlus(from, 365)
  const out: LaterPayment[] = []
  for (const base of subs) {
    // what it pays now: the plan in force today; each later charge: the plan in force on its date (spec 018 S-7)
    const now = planOn(base, changes, ymd(from))
    for (const d of paymentDates(base, changes, start, end)) {
      if (d <= start) continue
      const p = planOn(base, changes, ymd(d))
      const krw = chargeKrw(p, s)
      const yearly = p.cycle === 'yearly'
      const changed = p.plan !== now.plan || krw !== chargeKrw(now, s)
      if (yearly || changed) {
        out.push({ date: d, sub: p, krw, reason: yearly ? 'yearly' : 'plan' })
        break
      }
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, max)
}

export interface Leftover {
  /** the subscription transfer of `ym` (after rounding up) */
  transfer: number
  /** this transfer's day, and the day before the next month's transfer day (YYYY-MM-DD, both counted) */
  from: string
  to: string
  /** what is charged in that window */
  paid: number
  count: number
  /** transfer − paid; negative = the transfer does not cover the window */
  left: number
}

/**
 * "이체 후 남는 금액" (spec 010 D-9): the subscription transfer of `ym` minus the payments from that
 * transfer day to the day before the next month's transfer day. This is not an account balance
 * (the app holds none). `off` holds the holidays for the day shift, as in `monthDates`. With a month basis (the
 * state's settings and `cards`), the transfer day is the one inside the month's period.
 */
export function leftoverAfterTransfer(
  state: {
    subscriptions: Subscription[]
    planChanges: PlanChange[]
    settings: Settings
    currencies?: ForeignCurrency[]
    cards?: readonly Card[]
    off?: ReadonlySet<string>
  },
  ym: string,
  off: ReadonlySet<string> = new Set(),
  spendings: Spending[] = [],
): Leftover {
  const { subscriptions, planChanges, settings } = state
  const s = priced(settings, state.currencies)
  // the month's transfer date and the next month's, each inside its own period (spec 018 S-3)
  const ctx = ctxOf(state, off)
  const from = dayIn(ym, settings.transferDay, 'transfer', ctx).date
  const nextStart = dayIn(addYm(ym, 1), settings.transferDay, 'transfer', ctx).date
  const startD = parseDate(from)
  const last = ymd(dayPlus(parseDate(nextStart), -1))
  const to = last < from ? from : last
  // Ask for a few days more than the window, then cut by date: no clock arithmetic decides the edge.
  const span = Math.round((parseDate(to).getTime() - startD.getTime()) / DAY) + 3
  const inWindow = upcomingPayments(subscriptions, planChanges, s, startD, span).filter(
    (p) => ymd(p.date) >= from && ymd(p.date) <= to,
  )
  // One-off rounds paid from the subscription account count as paid too (spec 011 S-5).
  const spent = liveRounds(spendings).filter(
    (x) => x.spending.payBy === 'subs' && x.round.date >= from && x.round.date <= to,
  )
  const paid =
    inWindow.reduce((a, p) => a + p.krw, 0) + spent.reduce((a, x) => a + x.round.amount, 0)
  const transfer = transferAt(
    subscriptions,
    planChanges,
    s,
    ym,
    spendingIn(spendings, ym, ctx).subs,
    ctx,
  ).transfer
  return { transfer, from, to, paid, count: inWindow.length + spent.length, left: transfer - paid }
}

/**
 * What is left of the pay that nothing places: the pay minus every target (negative = short). 0 when a remainder target
 * takes it or the user's 여유 나누기 split places it — the split is the user's setting and applies with or without a 여유
 * 전부 target (rc2-15c, review rc2-r10 F-1: migration 0064 deletes the targets with no account, the split stays).
 */
export function unallocated(
  dist: Pick<Distribution, 'remainder' | 'remainderTarget'>,
  split: readonly RemainderSplit[] = [],
): number {
  return dist.remainderTarget || split.length ? 0 : dist.remainder
}

// ---------- payroll ----------
export function phaseAt(phases: Phase[], ym: string): Phase | null {
  return phases.find((p) => p.from <= ym && (p.to === null || ym <= p.to)) ?? null
}

/**
 * The phase numbers shown on screen: 1, 2, 3 … in the order of the start months (the screen never
 * asks for a symbol). Phases that start in the same month keep their list order. Keyed by phase id.
 */
export function phaseNumbers(phases: Pick<Phase, 'id' | 'from'>[]): Record<string, number> {
  const out: Record<string, number> = {}
  phases
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (a.p.from < b.p.from ? -1 : a.p.from > b.p.from ? 1 : a.i - b.i))
    .forEach((x, n) => {
      out[x.p.id] = n + 1
    })
  return out
}

export interface AllocRow {
  key: string // target id
  name: string
  kind: AllocationKind
  amount: number
  detail: string
  /**
   * A 나가는 만큼 target that sends its account's card money (spec 019 S-26): `card` = the card spendings and refills of
   * that account (already off the left over), `base` = the rest of its amount (what a month adjustment takes the place
   * of); `amount` = the two added up. Absent when it sends no card money that month.
   */
  along?: { base: number; card: number; cover?: number }
}

/**
 * What one account gets in a month for the bills paid from it (spec 018 S-6, the allocation table's paying-account
 * block), in parts: `subscriptions` = the subscription transfer, when the subscriptions target is linked to the account;
 * `card` = the month's rounds paid through its cards (the card bills the month counts, `roundYm`); `refill` = the
 * month's buffer refills through its cards; `total` = the three added up.
 */
export interface Payout {
  accountId: string
  subscriptions: number
  card: number
  refill: number
  total: number
}

export interface Distribution {
  phase: Phase | null
  rows: AllocRow[]
  remainder: number // what the remainder target gets (negative = short)
  living: number
  subscriptions: number
  /** the remainder target, if the user defined one */
  remainderTarget: AllocationTarget | null
  /**
   * What goes to each paying account that month (spec 018 S-6): one entry per account that is a card's paying account
   * or the subscriptions target's account and gets something, in the order of the account list. The rows and the remainder do not change with it: `card`
   * and `refill` are the part of the month's spendings (already off the remainder) that goes through that account, and
   * `subscriptions` repeats the subscriptions row.
   */
  payouts: Payout[]
  /**
   * Of the month's card bills and refills (off the left over, `spendRemainder`), what 나가는 만큼 targets send to their
   * accounts (spec 019 S-26, the rows' `along.card`): it is in those rows' amounts, so the remainder does not take it off again;
   * and the card money a regular transfer into such an account pays (`along.cover` — read it from the plan, `coverInto`:
   * a row of 0 is left out; review rc2-r6 F-1, rc2-r6f F-1), which the left over
   * does not pay at all.
   * Left out when no target carries any (0).
   */
  alongCard?: number
  /** what leaves the pay account and no target sends (spec 019 S-31, `outgoPlan().payOut`): off the left over. Left out when 0. */
  payOut?: number
  /** of `payOut`, its regular transfers out: money sent (보냄), not spending (rc2-13c). Left out when 0. */
  payOutSent?: number
  /** of `payOut`, the living items of outgo cards on the pay account (spec 019 S-35): the bar's living part. Left out when 0. */
  payOutLiving?: number
}

/**
 * How a target's amount is found (spec 019 S-26): 'amount' = the phase's amount (고정), 'outgo' = what leaves its account
 * that month (나가는 만큼), 'remainder' = the left over (여유 전부; the remainder target). The saved mode; without one, the
 * mode its kind had up to 0.1.10-rc.2 — the mapping migration 0058 wrote (S-29): living and subscriptions 'outgo', the
 * remainder 'remainder', the others 'amount'. Savings and Investment are their items' sum whatever it says (S-25).
 */
export function modeOf(t: Pick<AllocationTarget, 'kind' | 'amountMode'>): TargetAmountMode {
  if (t.kind === 'remainder') return 'remainder'
  if (t.amountMode === 'amount' || t.amountMode === 'outgo') return t.amountMode
  return t.kind === 'living' || t.kind === 'subscriptions' ? 'outgo' : 'amount'
}

/** A target that sends to an account by an amount mode (spec 019 S-25, S-26): the labels 생활, 구독 and 기타 (fixed). */
export const sendKind = (t: Pick<AllocationTarget, 'kind'>) =>
  t.kind === 'living' || t.kind === 'subscriptions' || t.kind === 'fixed'

/**
 * Does a target of a sending kind send in month `ym`: inside its own months (`targetSends`), and — a 고정 target — while
 * its account is not stopped (spec 019 S-16, S-17). The label does not decide it (S-25). An account's stop (a goal's
 * 멈추기, `stopFrom`) ends only what a 고정 target sends it, as up to rc.1 it ended only the fixed targets' (review rc2-r6
 * F-2): a 나가는 만큼 target keeps sending what leaves its account (the living and subscription money is still spent).
 */
export function targetLive(
  t: AllocationTarget,
  accounts: readonly Pick<Account, 'id' | 'stopFrom'>[],
  ym: string,
): boolean {
  if (!sendKind(t) || !targetSends(t, ym)) return false
  if (modeOf(t) !== 'amount') return true
  const a = t.accountId ? accounts.find((x) => x.id === t.accountId) : undefined
  return !(a?.stopFrom && ym >= a.stopFrom)
}

/**
 * Who sends what leaves each account in month `ym` (spec 019 S-26), by account id: the first target in the user's order
 * that is linked to it, is in the 나가는 만큼 mode and sends that month. One target per account, so no money is sent
 * twice: a second 나가는 만큼 target of the same account gets nothing (W-18, the rule asked of the PM).
 */
export function outgoCarriers(
  targets: readonly AllocationTarget[],
  accounts: readonly Pick<Account, 'id' | 'stopFrom'>[],
  ym: string,
): Map<string, string> {
  const out = new Map<string, string>()
  for (const t of targets) {
    const acc = t.accountId
    if (
      !acc ||
      out.has(acc) ||
      modeOf(t) !== 'outgo' ||
      !accounts.some((a) => a.id === acc) ||
      !targetLive(t, accounts, ym)
    )
      continue
    out.set(acc, t.id)
  }
  return out
}

/** One thing a 나가는 만큼 target pays for in a month (spec 019 S-26, the box's parts): each from the data, with its date. */
export interface OutItem {
  /**
   * 'sub': a subscription at its month's share (`transferAt`: a yearly one a twelfth, in KRW at the rate); 'round': the
   * subscriptions' round-up and currency buffer; 'spendSubs': one-off spendings paid from the subscription account;
   * 'card': a card's spendings and refills the month counts (its subscriptions are 'sub' items); 'transfer': a regular
   * transfer out; 'living': a living item; 'transferIn': a regular transfer from another account into its account that
   * month, which pays that much of what leaves it (review rc2-r6 F-1) — a negative amount.
   */
  kind: 'sub' | 'round' | 'spendSubs' | 'card' | 'transfer' | 'living' | 'transferIn'
  /** the row it is (subscription, card, transfer, living item); '' for 'round' and 'spendSubs' */
  id: string
  name: string
  amount: number
  /** the day it leaves: a subscription's charge (a card's: the card's bill), the card's bill date, the transfer's date */
  date?: string
  /** a subscription paid with a card: that card */
  cardId?: string
}

/**
 * What a 나가는 만큼 target gets in a month (spec 019 S-26): `own` = all but the card money, `card` = the card spendings and
 * refills (off the left over already), `items` its parts. A regular transfer into its account from another account pays
 * part of what leaves it (review rc2-r6 F-1): it comes off `own` first, then off `card`; `cover` = the card money it pays
 * that way (so the pay account does not send that card money, and the left over keeps it).
 */
export interface TargetOutgo {
  own: number
  card: number
  cover?: number
  items: OutItem[]
}

/** One charge, round or refill of a card's bill (spec 019 S-27, the card's box). */
export interface BillItem {
  kind: 'sub' | 'spend' | 'refill'
  id: string
  name: string
  amount: number
  date: string
  /**
   * A subscription charge: what was really charged, when written down (spec 020 D-3). `amount` stays the expected charge
   * (what is sent for it); the difference is the account's (`actualDiffs`).
   */
  actual?: number
  /**
   * A subscription charge that leaves the account the salary comes into, which no transfer fills (spec 019 S-31): its
   * actual is off the left over (`payOut`), like a spending paid from the salary account (spec 020 Q-7), not the account's.
   */
  offPay?: true
}

/**
 * A card's bill counted in month `ym` (spec 019 S-27): one card on the map, named by the card, on its bill date, leaving
 * its paying account. `subs` are the subscription charges on it (each at the plan of its own date, in KRW at the rate),
 * `spend` the card rounds and `refill` the buffer refills the month counts (`roundYm`, `spendingIn`); `carrier` = the
 * 나가는 만큼 target of the paying account, if any (else the spend and refills come from the pay account, off the left over).
 */
export interface CardBill {
  cardId: string
  accountId: string
  date: string
  subs: number
  spend: number
  refill: number
  items: BillItem[]
  carrier?: string
  /** who sends the money of its subscriptions: the carrier, else the subscriptions target (the subscriptions of an account nobody carries go with it) */
  subsBy?: string
}

/** The subscriptions paid straight from an account (not with a card) in month `ym`, each charge on its own date. */
export interface SubsOut {
  accountId: string | null
  /** the target that sends their money; none for the account the salary comes into (S-31: off the left over) */
  carrier?: string
  amount: number
  date: string
  items: BillItem[]
}

/** What leaves the account the salary comes into in a month (spec 019 S-31): off that month's left over, no target sends it. */
export interface PayOut {
  total: number
  /** of `total`, the regular transfers out: money sent to another account (보냄, rc2-13c), not spending */
  sent: number
  /** of `total`, the living items of outgo cards on it (spec 019 S-35): spending, in the living colour */
  living: number
  /**
   * its regular transfers out (kind 'transfer'), the subscriptions paid straight from it and those on the cards it pays
   * (kind 'sub'), and the living items of an outgo card attached to it or to an income card (kind 'living', spec 019 S-35;
   * on the transfer date)
   */
  items: {
    kind: 'transfer' | 'sub' | 'living'
    id: string
    name: string
    amount: number
    date: string
    cardId?: string
    expected?: number
  }[]
}

export interface OutgoPlan {
  carriers: Map<string, string>
  /** what each 나가는 만큼 target gets, by target id (targets that get nothing are left out) */
  byTarget: Record<string, TargetOutgo>
  cards: CardBill[]
  subs: SubsOut[]
  /** what leaves the pay account and no target carries (S-31) */
  payOut: PayOut
}

// ---------- outgo cards (spec 019 S-35) ----------
/**
 * The account an outgo card hangs off (S-35): its source account; for a card attached to an income card, the account the
 * salary comes into (the incomes are split there, S-10). '' = the unnamed pay account (no such account named, or gone).
 */
export function outgoCardSource(
  state: Pick<MonthState, 'settings' | 'accounts'>,
  card: Pick<OutgoCard, 'sourceAccountId' | 'sourceIncome'>,
): string {
  const has = (id: string | null | undefined): id is string =>
    !!id && (state.accounts ?? []).some((a) => a.id === id)
  if (card.sourceAccountId) return has(card.sourceAccountId) ? card.sourceAccountId : ''
  return has(state.settings.payAccountId) ? state.settings.payAccountId : ''
}

/** The outgo card (regular or general) that holds item `type`/`id`, if any (one item is in one card only, S-35). */
export function outgoCardOf(
  state: Pick<MonthState, 'outgoCards'>,
  type: OutgoItemType,
  id: string,
): OutgoCard | undefined {
  return state.outgoCards?.find(
    (c) => c.kind !== 'deposit' && c.items.some((i) => i.type === type && i.id === id),
  )
}

/** Where an item of an outgo card leaves (`outgoCardSource` of its card); undefined = it is in no card. */
export function outgoSourceOf(
  state: Pick<MonthState, 'outgoCards' | 'settings' | 'accounts'>,
  type: OutgoItemType,
  id: string,
): string | undefined {
  const card = outgoCardOf(state, type, id)
  return card ? outgoCardSource(state, card) : undefined
}

/**
 * 생활's total line (spec 019 S-35, rc2-15e): what the living target sends that month — its own row of the month's split
 * (`monthMoney`: 나가는 만큼, 고정's phase amount, a month adjustment, 0 once stopped; review rc2-r11 F-1), 0 with no living
 * target — and what leaves from each outgo card of another account than the living target's (the pay account's, another
 * account's): the living items in it that month, in the cards' order; cards with nothing this month are left out.
 */
export function livingSplitAt(
  state: MonthState,
  ym: string,
): { byTarget: number; cards: { id: string; name: string; amount: number }[] } {
  const target = state.targets.find((t) => t.kind === 'living') ?? null
  const home = target?.accountId ?? null
  const byCard = new Map<string, number>()
  for (const r of livingAt(state.livingItems ?? [], state.phases, ym).rows) {
    const card = outgoCardOf(state, 'living', r.item.id)
    if (!card || (home && outgoCardSource(state, card) === home)) continue
    byCard.set(card.id, (byCard.get(card.id) ?? 0) + r.amount)
  }
  const byTarget = target
    ? (monthMoney(state, ym).dist.rows.find((r) => r.key === target.id)?.amount ?? 0)
    : 0
  const cards = (state.outgoCards ?? [])
    .filter((c) => (byCard.get(c.id) ?? 0) !== 0)
    .map((c) => ({ id: c.id, name: c.name, amount: byCard.get(c.id)! }))
  return { byTarget, cards }
}

/** A card bill: what the month a bill counts in reads (`roundYm`). */
const CARD_BILL = { how: 'lump', payBy: 'card' } as const

/**
 * The date of card `card`'s bill that counts in month `ym` (spec 019 S-27, S-28): the card's billing day (its own, else
 * the settings') in a calendar month near `ym`, moved by the billing rule, that `roundYm` counts in `ym` — so a bill the
 * month's money pays may fall in the next month. Only the data decides it.
 */
export function cardBillIn(
  card: BillCard,
  ym: string,
  s: Pick<Settings, 'billingDay'> & Partial<Shifts>,
  ctx: MonthCtx,
): string {
  return cardBillDayIn(card, ym, s, ctx).date
}
/** `cardBillIn` with what the billing rule did (`MonthDate`: the set day, the moved one, which way). */
export function cardBillDayIn(
  card: BillCard,
  ym: string,
  s: Pick<Settings, 'billingDay'> & Partial<Shifts>,
  ctx: MonthCtx,
): MonthDate {
  const day = billingDayOf(card, s)
  const shift = shiftOf(s, 'billing')
  for (const k of [-1, 0, 1, 2]) {
    const at = monthDay(addYm(ym, k), day, shift, ctx.off)
    if (roundYm(CARD_BILL, { date: at.date }, ctx) === ym) return at
  }
  return monthDay(ym, day, shift, ctx.off)
}
/**
 * The bills of the user's cards that month `ym`'s money pays (rc2-10 A, the head of 현황): each card's own `cardBillDayIn`,
 * nearest first (then by the card list's order). Empty without a card — the settings' billing day alone is no card's bill.
 */
export function cardBillsIn<C extends BillCard>(
  cards: readonly C[],
  ym: string,
  s: Pick<Settings, 'billingDay'> & Partial<Shifts>,
  ctx: MonthCtx,
): { card: C; at: MonthDate }[] {
  return cards
    .map((card, i) => ({ card, at: cardBillDayIn(card, ym, s, ctx), i }))
    .sort((a, b) => (a.at.date < b.at.date ? -1 : a.at.date > b.at.date ? 1 : a.i - b.i))
    .map(({ card, at }) => ({ card, at }))
}

/**
 * What leaves each account in month `ym` and which target sends it (spec 019 S-26, S-27): one plan the distribution, the
 * map and the box all read.
 * - A 나가는 만큼 target that carries its account (`outgoCarriers`) gets what leaves that account: the subscriptions paid
 *   from it or with a card it pays (at the month's share with the round-up and the currency buffer, `transferAt`), the
 *   card spendings and refills through its cards, its regular transfers out, and — for the living target's account — the
 *   living items. A subscription with no way of paying said, or paid from an account nobody carries, goes with the
 *   subscriptions target (as up to rc.2, when it carried every subscription); so do the one-off spendings paid from the
 *   subscription account. A living or subscriptions target with no account carries its own items.
 * - The cards (`cards`): every card with a paying account and a bill this month; `subs` the actual charges.
 * - The subscriptions paid straight from an account (`subs`), for the map's card of them.
 * The card money of an account nobody carries still comes from the pay account (off the left over, as before).
 */
export function outgoPlan(
  state: MonthState,
  ym: string,
  ctx: MonthCtx,
  spend: SpendingMonth,
): OutgoPlan {
  const accounts = state.accounts ?? []
  const cards = state.cards ?? []
  const has = (id: string | null | undefined): id is string =>
    !!id && accounts.some((a) => a.id === id)
  const carriers = outgoCarriers(state.targets, accounts, ym)
  const home = (kind: AllocationKind) => {
    const t = state.targets.find((x) => x.kind === kind)
    if (!t || modeOf(t) !== 'outgo' || !targetLive(t, accounts, ym)) return undefined
    return has(t.accountId) ? carriers.get(t.accountId) : t.id
  }
  const subsHome = home('subscriptions')
  const livingHome = home('living')
  const byTarget: Record<string, TargetOutgo> = {}
  const of = (id: string) => (byTarget[id] ??= { own: 0, card: 0, items: [] })
  const s = priced(state.settings, state.currencies)
  const period = periodOf(ym, ctx)
  const first = parseDate(period.start)
  const last = parseDate(period.end)
  const cardOf = (id: string | null | undefined) =>
    id ? cards.find((c) => c.id === id) : undefined
  // what was really charged for a subscription's charge: its share of the actual of the month whose period holds the
  // charge (spec 020 D-1, review 1 F-2: the month's charges together are the actual, `subChargeActual`)
  const subActual = (sub: Subscription, charged: string) =>
    subChargeActual(state, sub, charged, ctx, s)
  // where a subscription leaves: the paying account of its card, or its account; null = not said (or gone)
  const leaves = (sub: Subscription): string | null =>
    sub.cardId
      ? has(cardOf(sub.cardId)?.accountId)
        ? cardOf(sub.cardId)!.accountId!
        : null
      : has(sub.accountId)
        ? sub.accountId
        : null
  const chargeOn = (sub: Subscription, from: Date, to: Date) =>
    paymentDates(sub, state.planChanges, from, to).map((d) => ymd(d))
  // spec 019 S-31 (the user's answer "여유에서 뺌"): what leaves the account the salary comes into — its regular transfers
  // out, the subscriptions paid straight from it and on the cards it pays, its cards' bills (their spendings already) —
  // comes off that month's left over; no target sends it (S-30: no target carries the pay account). Only data from before
  // S-30 can still have a target carrying it; then that target sends it, as up to now.
  const payAcc = has(state.settings.payAccountId) ? state.settings.payAccountId : null
  const payFree = payAcc !== null && !carriers.has(payAcc)
  const payOut: PayOut = { total: 0, sent: 0, living: 0, items: [] }
  // spec 019 S-35: where an item of an outgo card leaves — the card's source account; an income card's is the account the
  // salary comes into ('' = the unnamed pay account); undefined = the item is in no card (as before)
  const viaCard = (type: OutgoItemType, id: string) => outgoSourceOf(state, type, id)
  // what leaves the money that came in (the pay card): off the left over, nobody sends it (S-31, S-35)
  const offPay = (acc: string | null | undefined) => acc === '' || (payFree && acc === payAcc)
  const toPayOut = (i: PayOut['items'][number]) => {
    if (!i.amount) return
    payOut.items.push(i)
    payOut.total += i.amount
    if (i.kind === 'transfer') payOut.sent += i.amount
    if (i.kind === 'living') payOut.living += i.amount
  }

  // the subscriptions, by the target that sends their money
  const groups = new Map<string, Subscription[]>()
  for (const sub of state.subscriptions) {
    // a subscription with no way of paying said leaves from the source of the outgo card that holds it (S-35)
    const acc = leaves(sub) ?? viaCard('subscription', sub.id) ?? null
    if (offPay(acc)) continue
    const by = (acc ? carriers.get(acc) : undefined) ?? subsHome
    if (by) groups.set(by, [...(groups.get(by) ?? []), sub])
  }
  const subsAcc = state.targets.find((t) => t.kind === 'subscriptions' && t.accountId)?.accountId
  const spendSubsBy = spend.subs
    ? ((has(subsAcc) ? carriers.get(subsAcc) : undefined) ?? subsHome)
    : undefined
  if (spendSubsBy && !groups.has(spendSubsBy)) groups.set(spendSubsBy, [])
  for (const [by, subs] of groups) {
    const extra = by === spendSubsBy ? spend.subs : 0
    const x = transferAt(subs, state.planChanges, s, ym, extra, ctx)
    const o = of(by)
    o.own += x.transfer
    let listed = 0
    for (const it of x.items) {
      const base = subs.find((b) => b.id === it.sub.id) ?? it.sub
      const card = cardOf(base.cardId)
      const charged = chargeOn(base, first, last)[0]
      const date = card && charged ? cardBillDate(charged, card, state.settings, ctx.off) : charged
      o.items.push({
        kind: 'sub',
        id: base.id,
        name: base.name,
        amount: it.monthly,
        ...(date ? { date } : {}),
        ...(card ? { cardId: card.id } : {}),
      })
      listed += it.monthly
    }
    if (extra) o.items.push({ kind: 'spendSubs', id: '', name: '', amount: extra })
    const round = x.transfer - listed - extra
    if (Math.round(round) !== 0) o.items.push({ kind: 'round', id: '', name: '', amount: round })
  }

  // the living items, with the living target's account — one in an outgo card leaves from that card's source (S-35):
  // the money that came in (off the left over), the 나가는 만큼 target of that account, or nobody (the account's own money)
  const livingRows = state.livingItems ? livingAt(state.livingItems, state.phases, ym).rows : null
  const transferOn = dayIn(ym, state.settings.transferDay, 'transfer', ctx).date
  const loose = livingRows
    ? livingRows.filter((r) => viaCard('living', r.item.id) === undefined)
    : null
  for (const r of livingRows ?? []) {
    const src = viaCard('living', r.item.id)
    if (src === undefined || !r.amount) continue
    if (offPay(src)) {
      toPayOut({
        kind: 'living',
        id: r.item.id,
        name: r.item.name,
        amount: r.amount,
        date: transferOn,
      })
      continue
    }
    const by = carriers.get(src)
    if (!by) continue
    const o = of(by)
    o.own += r.amount
    o.items.push({ kind: 'living', id: r.item.id, name: r.item.name, amount: r.amount })
  }
  if (livingHome) {
    const sum = loose
      ? loose.reduce((a, r) => a + r.amount, 0)
      : state.living.food + state.living.transit + state.living.allowance
    const o = of(livingHome)
    o.own += sum
    for (const r of loose ?? [])
      if (r.amount)
        o.items.push({ kind: 'living', id: r.item.id, name: r.item.name, amount: r.amount })
  }

  // the regular transfers out of a carried account — not one back to the account the salary comes into while no 나가는
  // 만큼 target carries that account (review rc2-r5, rc2-10 item 12: the pay account would fund its own returning money
  // and the left over would go down by it; that money leaves the carried account's own balance). When a target carries
  // the pay account, the money coming back pays that much of what leaves it (below), so the sender sends it as any
  // other transfer (review rc2-r6f F-2: it was left out on both sides — the left over grew by it)
  const backOut = (to: string) => to === payAcc && !carriers.has(payAcc)
  for (const { transfer: x, at } of transfersIn(state.transfers ?? [], accounts, ym, ctx)) {
    if (payFree && x.fromAccountId === payAcc) {
      toPayOut({ kind: 'transfer', id: x.id, name: x.name, amount: x.amount, date: at.date })
      continue
    }
    const by = carriers.get(x.fromAccountId)
    if (!by || backOut(x.toAccountId)) continue
    const o = of(by)
    o.own += x.amount
    o.items.push({ kind: 'transfer', id: x.id, name: x.name, amount: x.amount, date: at.date })
  }

  // the cards: their bills this month, and the spendings and refills a carrier sends
  const bills: CardBill[] = []
  for (const card of cards) {
    if (!has(card.accountId)) continue
    const items: BillItem[] = []
    const date = cardBillIn(card, ym, state.settings, ctx)
    for (const o of spend.items) {
      if (o.from !== 'remainder' || o.spending.cardId !== card.id || o.accountId !== card.accountId)
        continue
      items.push({
        kind: o.kind === 'refill' ? 'refill' : 'spend',
        id: o.spending.id,
        name: o.spending.name,
        amount: o.amount,
        date: o.round.date,
      })
    }
    for (const sub of state.subscriptions) {
      if (sub.cardId !== card.id) continue
      for (const charged of chargeOn(sub, addMonths(first, -4), dayPlus(last, SHIFT_LIMIT + 31))) {
        const bill = cardBillDate(charged, card, state.settings, ctx.off)
        if (roundYm(CARD_BILL, { date: bill }, ctx) !== ym) continue
        const amount = chargeKrw(planOn(sub, state.planChanges, charged), s)
        const actual = subActual(sub, charged)
        if (amount)
          items.push({
            kind: 'sub',
            id: sub.id,
            name: sub.name,
            amount,
            date: charged,
            ...(actual !== undefined ? { actual } : {}),
          })
      }
    }
    const sum = (k: BillItem['kind']) =>
      items.filter((i) => i.kind === k).reduce((a, i) => a + i.amount, 0)
    const bill: CardBill = {
      cardId: card.id,
      accountId: card.accountId,
      date,
      subs: sum('sub'),
      spend: sum('spend'),
      refill: sum('refill'),
      items,
    }
    if (!bill.subs && !bill.spend && !bill.refill) continue
    const by = carriers.get(card.accountId)
    // S-31: the subscriptions on a card the pay account pays come off the left over, each charge as billed
    // spec 020 Q-7: what was really charged comes off the left over (no transfer fills the pay account)
    if (payFree && card.accountId === payAcc) {
      for (const i of items) {
        if (i.kind !== 'sub') continue
        if (i.actual !== undefined) i.offPay = true
        toPayOut({
          kind: 'sub',
          id: i.id,
          name: i.name,
          amount: i.actual ?? i.amount,
          date: i.date,
          cardId: card.id,
          ...(i.actual !== undefined ? { expected: i.amount } : {}),
        })
      }
    }
    if (bill.subs && !(payFree && card.accountId === payAcc) && (by ?? subsHome))
      bill.subsBy = by ?? subsHome
    if (by) {
      bill.carrier = by
      const money = bill.spend + bill.refill
      if (money) {
        const o = of(by)
        o.card += money
        o.items.push({ kind: 'card', id: card.id, name: card.name, amount: money, date })
      }
    }
    bills.push(bill)
  }

  // the subscriptions paid straight from an account (or not said: the subscriptions target's account), for the map
  const direct = new Map<string, SubsOut>()
  for (const sub of state.subscriptions) {
    if (sub.cardId) continue
    const inCard = has(sub.accountId) ? undefined : viaCard('subscription', sub.id)
    const acc = has(sub.accountId)
      ? sub.accountId
      : inCard !== undefined
        ? inCard || null
        : has(subsAcc)
          ? subsAcc
          : null
    // S-31: paid straight from the pay account: off the left over, each charge on its date; drawn from the pay card (also
    // one with no way of paying said in an outgo card of the pay account or of an income card, S-35)
    const fromPay =
      (payFree && acc === payAcc && (has(sub.accountId) || inCard !== undefined)) || inCard === ''
    const by = fromPay ? undefined : ((acc ? carriers.get(acc) : undefined) ?? subsHome)
    if (!by && !fromPay) continue
    for (const charged of chargeOn(sub, first, last)) {
      const amount = chargeKrw(planOn(sub, state.planChanges, charged), s)
      if (!amount) continue
      const actual = subActual(sub, charged)
      // spec 020 Q-7: paid straight from the pay account, what was really charged is off the left over
      if (fromPay)
        toPayOut({
          kind: 'sub',
          id: sub.id,
          name: sub.name,
          amount: actual ?? amount,
          date: charged,
          ...(actual !== undefined ? { expected: amount } : {}),
        })
      const key = acc ?? ''
      const out = direct.get(key) ?? {
        accountId: acc,
        ...(by ? { carrier: by } : {}),
        amount: 0,
        date: charged,
        items: [],
      }
      out.amount += amount
      if (charged < out.date) out.date = charged
      out.items.push({
        kind: 'sub',
        id: sub.id,
        name: sub.name,
        amount,
        date: charged,
        ...(actual !== undefined ? { actual } : {}),
        ...(actual !== undefined && fromPay ? { offPay: true as const } : {}),
      })
      direct.set(key, out)
    }
  }
  // the regular transfers into a carried account from another account that month pay that much of what leaves it
  // (review rc2-r6 F-1: the pay account funded it twice — once with the sending target, once with the receiving one; a
  // transfer back and forth cost the left over both ways): an account's 나가는 만큼 = what leaves it − what comes into
  // it that way, never below 0 — off its own part first, then off its card money (`cover`). A transfer out of the pay
  // account that no target sends is not counted: the distribution does not take it off the left over either.
  for (const { transfer: x, at } of transfersIn(state.transfers ?? [], accounts, ym, ctx)) {
    const by = carriers.get(x.toAccountId)
    // a transfer out of the pay account is off the left over now (S-31), so it pays that much of what leaves the account
    // it goes to, as any other transfer in (up to S-31 it came off nothing and paid nothing)
    if (!by || x.fromAccountId === x.toAccountId) continue
    const o = of(by)
    const fromOwn = Math.min(Math.max(0, o.own), x.amount)
    const cover = Math.min(Math.max(0, o.card), x.amount - fromOwn)
    o.own -= fromOwn
    o.card -= cover
    if (cover) o.cover = (o.cover ?? 0) + cover
    o.items.push({
      kind: 'transferIn',
      id: x.id,
      name: x.name,
      amount: -(fromOwn + cover),
      date: at.date,
    })
  }
  for (const o of Object.values(byTarget))
    o.items = o.items.filter((i) => Math.round(i.amount) !== 0)
  payOut.items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { carriers, byTarget, cards: bills, subs: [...direct.values()], payOut }
}

/**
 * The month's pay split over the user's targets, in their order (spec 013 S-3; spec 019 S-25, S-26 — the label does not
 * decide the amount, its mode does): 고정 = the phase's amount for that target, 나가는 만큼 = what leaves its account that
 * month (`parts`, `outgoPlan`), 여유 전부 = pay minus everything else, Savings / Investment = their items' sum.
 * A target of a sending kind gets nothing outside its months or while its account is stopped; a month adjustment takes the
 * place of its amount — of a 나가는 만큼 one all but the card money, which stays on top.
 * Zero rows are hidden, except the remainder. `ym` is a month's name: the phases, the adjustments and the items' from
 * and stop months are compared as names (spec 018 S-4); `ctx` only places the plan changes of the subscription transfer.
 * `paid` is what the month's spendings send through each paying account (`spendingIn().byAccount`): with the
 * subscriptions target's account it makes `payouts`.
 * `parts` is what each 나가는 만큼 target gets, by target id (`outgoPlan().byTarget`; `monthMoney` works it out). Without
 * it (a caller with only the lists) a 나가는 만큼 target gets what its kind got up to rc.2: the living sum, the
 * subscription transfer, or `outgo[id]`. The card part is money already off the remainder (`spendRemainder`), so the
 * remainder does not take it off again.
 */
export function distributionAt(
  ym: string,
  netPay: number,
  phases: Phase[],
  targets: AllocationTarget[],
  living: Living | LivingItem[],
  subs: Subscription[],
  changes: PlanChange[],
  s: Priced,
  spendRemainder = 0,
  spendSubs = 0,
  accounts: Account[] = [],
  adjusts: MonthAdjust[] = [],
  ctx: MonthCtx = CALENDAR,
  paid: readonly PaidThrough[] = [],
  outgo: Readonly<Record<string, number>> = {},
  parts?: Readonly<Record<string, Pick<TargetOutgo, 'own' | 'card' | 'cover'>>>,
  payOut = 0,
  payOutSent = 0,
  payOutLiving = 0,
): Distribution {
  const phase = phaseAt(phases, ym)
  // one month's amount of a target, in place of its phase amount (spec 013 S-14)
  const adjustOf = (t: AllocationTarget) => adjusts.find((a) => a.ym === ym && a.targetId === t.id)
  const livingSum = Array.isArray(living)
    ? livingAt(living, phases, ym).sum
    : living.food + living.transit + living.allowance
  const subsTransfer = transferAt(subs, changes, s, ym, spendSubs, ctx).transfer
  const legacy = (t: AllocationTarget) =>
    t.kind === 'living' ? livingSum : t.kind === 'subscriptions' ? subsTransfer : (outgo[t.id] ?? 0)
  const carries = (t: AllocationTarget) =>
    sendKind(t) && modeOf(t) === 'outgo' && targetLive(t, accounts, ym)
  const cardOf = (t: AllocationTarget) => (carries(t) ? (parts?.[t.id]?.card ?? 0) : 0)
  // the card money a transfer into its account pays (review rc2-r6 F-1): not off the left over, not in the target's amount
  const coverOf = (t: AllocationTarget) => (carries(t) ? (parts?.[t.id]?.cover ?? 0) : 0)
  const baseOf = (t: AllocationTarget) => {
    // a 저축 / 투자 target sends the items it covers (spec 019 S-25, rc2-15b; one target: every item of the menu)
    if (t.kind === 'saving' || t.kind === 'invest')
      return groupAt(t.kind, accounts, phases, targets, s, ym, adjusts).byTarget[t.id] ?? 0
    if (!sendKind(t) || !targetLive(t, accounts, ym)) return 0
    const adj = adjustOf(t)
    if (adj) return adj.amount
    if (modeOf(t) === 'amount') return phase?.amounts[t.id] ?? 0
    return parts ? (parts[t.id]?.own ?? 0) : legacy(t)
  }
  const amountOf = (t: AllocationTarget) => baseOf(t) + cardOf(t)
  const alongCard = targets.reduce((sum, t) => sum + cardOf(t) + coverOf(t), 0)
  const remainderTarget = targets.find((t) => t.kind === 'remainder') ?? null
  const others = targets
    .filter((t) => t.kind !== 'remainder')
    .reduce((sum, t) => sum + amountOf(t), 0)
  // S-31: what leaves the pay account and no target sends (`outgoPlan().payOut`) is off the left over too
  const remainder = netPay - others - spendRemainder + alongCard - payOut
  const rows: AllocRow[] = targets
    .map((t) => {
      const card = cardOf(t)
      const cover = coverOf(t)
      return {
        key: t.id,
        name: t.name,
        kind: t.kind,
        amount: t.kind === 'remainder' ? remainder : amountOf(t),
        detail: t.note || '', // the user's own note; the screens show how the amount is worked out when it is empty (src/lib/labels.ts)
        ...(card || cover ? { along: { base: baseOf(t), card, ...(cover ? { cover } : {}) } } : {}),
      }
    })
    .filter((r) => r.amount !== 0 || r.kind === 'remainder')
  // the paying accounts (spec 018 S-6), in the order of the account list so every month lists them alike (an account
  // that is not in the list comes after, in the order found: the subscriptions target's, then the cards')
  const payouts: Payout[] = []
  const payout = (accountId: string) => {
    let p = payouts.find((x) => x.accountId === accountId)
    if (!p) payouts.push((p = { accountId, subscriptions: 0, card: 0, refill: 0, total: 0 }))
    return p
  }
  for (const t of targets)
    if (t.kind === 'subscriptions' && t.accountId) payout(t.accountId).subscriptions += subsTransfer
  for (const x of paid) {
    const p = payout(x.accountId)
    p.card += x.card
    p.refill += x.refill
  }
  for (const p of payouts) p.total = p.subscriptions + p.card + p.refill
  const place = (p: Payout) => {
    const i = accounts.findIndex((a) => a.id === p.accountId)
    return i < 0 ? accounts.length : i
  }
  payouts.sort((a, b) => place(a) - place(b))
  return {
    phase,
    rows,
    remainder,
    remainderTarget,
    living: targets.some((t) => t.kind === 'living') ? livingSum : 0,
    subscriptions: targets.some((t) => t.kind === 'subscriptions') ? subsTransfer : 0,
    payouts: payouts.filter((p) => p.total !== 0),
    // only when a target carries some, so a month without it is the same object as up to rc.2
    ...(alongCard ? { alongCard } : {}),
    ...(payOut ? { payOut } : {}),
    ...(payOutSent ? { payOutSent } : {}),
    ...(payOutLiving ? { payOutLiving } : {}),
  }
}

// ---------- budget core (spec 013) ----------
/** An item's amount in `phase`: the phase's own amount when it has one, else the item's (S-4). */
const amountIn = (base: number, amounts: Record<string, number> | undefined, phase: Phase | null) =>
  phase && amounts && Object.hasOwn(amounts, phase.id) ? amounts[phase.id]! : base

/** Living items in month `ym` (S-2, S-4): an item counts from its `from` month on. */
export function livingAt(items: LivingItem[], phases: Phase[], ym: string) {
  const phase = phaseAt(phases, ym)
  const rows = items.map((item) => ({
    item,
    amount: item.from && ym < item.from ? 0 : amountIn(item.amount, item.amounts, phase),
  }))
  return { rows, sum: rows.reduce((a, r) => a + r.amount, 0) }
}

/** Is a Savings / Investment account sending in month `ym` (from its `from` month, until `stopFrom`, S-3, S-7)? */
export const accountSends = (a: Account, ym: string) =>
  (!a.from || ym >= a.from) && (!a.stopFrom || ym < a.stopFrom)

/**
 * What a Savings / Investment target gets in a month: its items added up, in both splits (`groupAt` spreads a month
 * adjustment over the items; S-14, review rc2-1 F-2). The one exception: an amount split whose items send nothing that
 * month has no item to carry an adjustment, so the target gets the adjustment itself.
 */
export const groupValue = (g: GroupMonth, _adjust?: MonthAdjust) =>
  g.target ? Object.values(g.byTarget).reduce((a, x) => a + x, 0) : g.sum

/**
 * `total` spread over `amounts` in proportion to them (review rc2-1 F-2): each gets ⌊amount × total ÷ sum⌋ and the last
 * non-zero one takes the rest, so the parts add up to `total`. With a sum of 0 nothing is spread (all stay 0).
 */
export function spreadOver(amounts: number[], total: number): number[] {
  const sum = amounts.reduce((a, x) => a + x, 0)
  if (sum <= 0) return [...amounts]
  const exact = Number.isInteger(sum) && Number.isInteger(total) && amounts.every(Number.isInteger)
  const share = (x: number) =>
    exact ? Number((BigInt(x) * BigInt(total)) / BigInt(sum)) : Math.floor((x * total) / sum)
  const last = amounts.reduce((at, x, i) => (x > 0 ? i : at), -1)
  const parts = amounts.map((x, i) => (i === last || x <= 0 ? 0 : share(x)))
  parts[last] = total - parts.reduce((a, x) => a + x, 0)
  return parts
}

/** Every account use, in the order the account dialog shows them (spec 023 R-1). */
export const ACCOUNT_USES: readonly AccountUse[] = ['living', 'subs', 'saving', 'invest', 'other']
/** The Savings or Investment menu an account is an item of (spec 023 R-1: its `use`; up to 0.1.10 its `group`), or null. */
export const groupOf = (a: Pick<Account, 'use'> | null | undefined): BudgetGroup | null =>
  a?.use === 'saving' || a?.use === 'invest' ? a.use : null

const USE_OF_LABEL: Record<AllocationKind, AccountUse> = {
  living: 'living',
  subscriptions: 'subs',
  saving: 'saving',
  invest: 'invest',
  fixed: 'other',
  remainder: 'other',
}
/**
 * An account written up to 0.1.10 (`group`, no `use`) as it is now (spec 023 R-3; migration 0068 moves the saved rows the
 * same way, the seed reads a data file with it): an account that has a `use` stays as it is; else its `group` (saving or
 * invest) is its use; else the label of the first target that sends to it, a target that is not Savings or Investment
 * first; else other. An account with no group was no menu item, so the monthly amount, ratio and phase amounts it may
 * still hold counted nowhere: when its targets make it a Savings or Investment item they go back to none (0, null, none),
 * so no figure moves (review PR #81 R-1). The `group` key goes.
 */
export function accountFromGroup(
  { group, ...a }: Account & { group?: string | null },
  targets: readonly Pick<AllocationTarget, 'kind' | 'accountId'>[],
): Account {
  if (a.use) return a
  if (group === 'saving' || group === 'invest') return { ...a, use: group }
  const mine = targets.filter((x) => x.accountId === a.id)
  const first = mine.find((x) => x.kind !== 'saving' && x.kind !== 'invest') ?? mine[0]
  const use = first ? USE_OF_LABEL[first.kind] : 'other'
  return groupOf({ use }) ? { ...a, use, amount: 0, ratio: null, amounts: {} } : { ...a, use }
}

/** The split of a menu (S-3): saving defaults to amount, invest to ratio. */
export const splitOf = (
  group: BudgetGroup,
  s: Pick<Settings, 'savingSplit' | 'investSplit'>,
): SplitMode => (group === 'saving' ? (s.savingSplit ?? 'amount') : (s.investSplit ?? 'ratio'))

export interface GroupMonth {
  group: BudgetGroup
  mode: SplitMode
  /** the menu's target (at most one per user), if there is one */
  target: AllocationTarget | null
  /** ratio split: the phase's total for the target; amount split: the sum of the items */
  total: number
  rows: { account: Account; amount: number }[]
  /** what the target gets: the items added up */
  sum: number
  /** ratio split: the ratios added up (1 = 100%) */
  ratioSum: number
  /**
   * What each 저축 / 투자 target of the menu sends (spec 019 S-25, rc2-15b): the items it covers added up — a target on an
   * item's account covers that item; every item no such target covers goes with the menu's first target (`target`). One
   * target (as up to W-20) covers every item. By target id.
   */
  byTarget: Record<string, number>
}

/**
 * The Savings or Investment menu in month `ym` (S-3, S-4): amount split = each item's monthly amount (its
 * phase amount when it has one); ratio split = the phase's total for the target × the item's ratio,
 * rounded to the nearest 1,000. The target gets the items added up, so a ratio sum under 100% leaves
 * the rest in the remainder. An item counts from `from` until `stopFrom`.
 */
export function groupAt(
  group: BudgetGroup,
  accounts: Account[],
  phases: Phase[],
  targets: AllocationTarget[],
  s: Pick<Settings, 'savingSplit' | 'investSplit'>,
  ym: string,
  adjusts: MonthAdjust[] = [],
): GroupMonth {
  const phase = phaseAt(phases, ym)
  const mode = splitOf(group, s)
  // the menu's targets (spec 019 S-25, rc2-15b: one per item account allowed); the first is the menu's own — its phase
  // amount is a ratio split's total and it takes the items no other target covers
  const gTargets = targets.filter((t) => t.kind === group)
  const target = gTargets[0] ?? null
  const items = accounts.filter((a) => groupOf(a) === group)
  const coverOf = (a: Account) => gTargets.find((t) => t.accountId === a.id) ?? target
  const adjustOf = (t: AllocationTarget) => adjusts.find((a) => a.ym === ym && a.targetId === t.id)
  // a ratio split's month adjustment of the menu's target is that month's total (S-14); any other month adjustment of a
  // target is spread over the items it covers in proportion to their amounts, so every view of the items follows it
  // (review rc2-1 F-2)
  const adjust = target ? adjustOf(target) : undefined
  const ratioTotal =
    mode === 'ratio' && adjust
      ? adjust.amount
      : target && phase
        ? (phase.amounts[target.id] ?? 0)
        : 0
  const amounts = items.map((account) =>
    !accountSends(account, ym)
      ? 0
      : mode === 'ratio'
        ? Math.round((ratioTotal * (account.ratio ?? 0)) / 1000) * 1000
        : amountIn(account.amount ?? 0, account.amounts, phase),
  )
  const spread = [...amounts]
  const byTarget: Record<string, number> = {}
  for (const t of gTargets) {
    const idx = items.map((a, i) => (coverOf(a) === t ? i : -1)).filter((i) => i >= 0)
    const adj = adjustOf(t)
    const own = idx.reduce((a, i) => a + amounts[i]!, 0)
    if (adj && !(mode === 'ratio' && t === target)) {
      // an amount split's adjustment whose items send nothing that month has no item to carry it: the target gets it itself
      if (own <= 0) {
        byTarget[t.id] = adj.amount
        continue
      }
      const parts = spreadOver(
        idx.map((i) => amounts[i]!),
        adj.amount,
      )
      idx.forEach((i, k) => {
        spread[i] = parts[k]!
      })
    }
    byTarget[t.id] = idx.reduce((a, i) => a + spread[i]!, 0)
  }
  const rows = items.map((account, i) => ({ account, amount: spread[i]! }))
  const sum = rows.reduce((a, r) => a + r.amount, 0)
  const ratioSum = Math.round(items.reduce((a, x) => a + (x.ratio ?? 0), 0) * 10_000) / 10_000
  return {
    group,
    mode,
    target,
    total: mode === 'ratio' ? ratioTotal : sum,
    rows,
    sum,
    ratioSum,
    byTarget,
  }
}

/**
 * What a Savings / Investment item really gets in month `ym`: its item amount, but only while the menu has its
 * target — without one, the salary split sends nothing to the items (the remainder keeps it; review 1 F-4).
 */
export function itemSent(
  acc: Account,
  st: Pick<MonthState, 'phases' | 'targets' | 'settings' | 'monthAdjusts'> & {
    accounts?: Account[]
  },
  ym: string,
): number {
  const group = groupOf(acc)
  if (!group) return 0
  const g = groupAt(
    group,
    st.accounts ?? [acc],
    st.phases,
    st.targets,
    st.settings,
    ym,
    st.monthAdjusts ?? [],
  )
  return g.target ? (g.rows.find((r) => r.account.id === acc.id)?.amount ?? 0) : 0
}

/**
 * A target that wants an account to send its money to (the one rule of the to-do '받을 통장이 없어요', the accounts tab's
 * 'not linked' note and the map's dashed card): every label that sends — 생활, 구독 and 기타 (spec 019 S-34, W-20: every
 * target sends to an account; up to W-20 a fixed target with no account was money kept in the pay account, S-18's 남김,
 * gone). The remainder target is the left over, and the Savings / Investment totals go to their items.
 */
export const needsAccount = (t: Pick<AllocationTarget, 'kind'>) =>
  t.kind === 'living' || t.kind === 'subscriptions' || t.kind === 'fixed'

/**
 * Does a fixed target send in month `ym` (spec 019 S-16, rc2-7b): from its `fromYm` (none = from the start) until the
 * month before its `stopYm` (none = no end). Outside them it gets nothing; other kinds do not read them.
 */
export const targetSends = (t: Pick<AllocationTarget, 'fromYm' | 'stopYm'>, ym: string) =>
  (!t.fromYm || ym >= t.fromYm) && (!t.stopYm || ym < t.stopYm)

/** A run of months in which a 고정 target (any label that sends, rc2-10 item 5) gets one amount: from `fromYm` until the month before `stopYm` (null = no end). */
export interface TargetRun {
  fromYm: string
  stopYm: string | null
  amount: number
}

/**
 * What a fixed target gets from month `from` on (spec 019 S-16, rc2-7b: a target whose sending account changes keeps
 * every amount as regular transfers), as runs of months with one amount, the months of 0 left out, in order. The amount
 * is the distribution's (`distributionAt`: a month adjustment, else the phase's amount; nothing while its account is
 * stopped or outside the target's own months), so it can only change where a phase starts or ends, an adjustment is, the
 * account stops or the target's months start or stop: those months are looked at, and the last run lasts as long as the
 * last phase does (no end when that phase has none). A target in the 나가는 만큼 mode follows what leaves its account
 * month by month: it has no runs.
 */
export function targetRuns(
  state: Pick<MonthState, 'phases' | 'targets' | 'monthAdjusts' | 'accounts'>,
  targetId: string,
  from: string,
): TargetRun[] {
  const t = state.targets.find((x) => x.id === targetId)
  if (!t || !sendKind(t) || modeOf(t) !== 'amount') return []
  const accounts = state.accounts ?? []
  const adjusts = (state.monthAdjusts ?? []).filter((a) => a.targetId === t.id)
  const acc = t.accountId ? accounts.find((a) => a.id === t.accountId) : undefined
  const amountAt = (ym: string) => {
    if (!targetSends(t, ym) || (acc?.stopFrom && ym >= acc.stopFrom)) return 0
    const adj = adjusts.find((a) => a.ym === ym)
    if (adj) return adj.amount
    return phaseAt(state.phases, ym)?.amounts[t.id] ?? 0
  }
  const marks = new Set<string>([from])
  const mark = (ym: string | null | undefined) => {
    if (ym && ym > from) marks.add(ym)
  }
  for (const p of state.phases) {
    mark(p.from)
    if (p.to) mark(addYm(p.to, 1))
  }
  for (const a of adjusts) {
    mark(a.ym)
    mark(addYm(a.ym, 1))
  }
  mark(acc?.stopFrom)
  mark(t.fromYm)
  mark(t.stopYm)
  const points = [...marks].sort()
  const runs: TargetRun[] = []
  for (const [i, ym] of points.entries()) {
    const amount = amountAt(ym)
    const stop = points[i + 1] ?? null
    const last = runs.at(-1)
    if (last && last.stopYm === ym && last.amount === amount) last.stopYm = stop
    else runs.push({ fromYm: ym, stopYm: stop, amount })
  }
  return runs.filter((r) => r.amount > 0)
}

/** Targets whose money a linked account receives as a transfer: not the Savings / Investment totals, whose money goes to their items (review 1 F-9). */
export const sendsToLinked = (t: AllocationTarget) => t.kind !== 'saving' && t.kind !== 'invest'

/** What a bill date reads from a card: its billing day and the first day of its usage period (both may be empty). */
export type BillCard = { billingDay?: number | null; usageFrom?: number | null }

/** The billing day of a card spending: the card's own, else the settings' (S-13). */
export const billingDayOf = (
  card: Pick<BillCard, 'billingDay'> | null | undefined,
  s: Pick<Settings, 'billingDay'>,
) => card?.billingDay ?? s.billingDay

/** Day `day` of month `ym` as set, or the month's last day when it is shorter: before any weekend and holiday rule. */
const NO_DAYS: ReadonlySet<string> = new Set()
const nominalDay = (ym: string, day: number) => monthDay(ym, day, 'none', NO_DAYS).nominal

/**
 * The usage period of a card that holds `date` (spec 018 S-2), both ends included: from day `usageFrom` of a month to
 * the day before day `usageFrom` of the next month. A month shorter than `usageFrom` starts on its last day, as a
 * billing day does. Without a first day the period is the calendar month, which is also what a first day of 1 gives.
 */
export function usagePeriod(
  date: string,
  usageFrom: number | null | undefined,
): { start: string; end: string } {
  const from = usageFrom ?? 1
  const ym = date.slice(0, 7)
  const here = nominalDay(ym, from)
  const startYm = date >= here ? ym : addYm(ym, -1)
  const next = nominalDay(addYm(startYm, 1), from)
  return {
    start: date >= here ? here : nominalDay(startYm, from),
    end: ymd(dayPlus(parseDate(next), -1)),
  }
}

/**
 * The month whose billing date pays for something bought on `bought` (spec 018 S-2): the first billing date after the
 * usage period that holds the purchase has ended. The month is found by the billing day as set (not moved for weekends
 * and holidays). A card without a usage period, or no card: the month after the purchase (spec 011 S-4).
 */
export function cardBillYm(
  bought: string,
  card: BillCard | null | undefined,
  s: Pick<Settings, 'billingDay'>,
): string {
  if (card?.usageFrom == null) return addYm(bought.slice(0, 7), 1)
  const end = usagePeriod(bought, card.usageFrom).end
  const ym = end.slice(0, 7)
  return nominalDay(ym, billingDayOf(card, s)) > end ? ym : addYm(ym, 1)
}

/**
 * The date a card bill for something bought on `bought` is paid (spec 011 S-4, S-13; spec 018 S-2): the billing day
 * (the card's own, else the settings') of `cardBillYm`, moved by the billing rule.
 */
export function cardBillDate(
  bought: string,
  card: BillCard | null | undefined,
  s: Settings,
  off: ReadonlySet<string>,
): string {
  return monthDay(cardBillYm(bought, card, s), billingDayOf(card, s), shiftOf(s, 'billing'), off)
    .date
}

/**
 * The first pay day on or after `date` (the default refill start of a buffer use, S-8). The pay dates themselves are
 * the same on every month basis (one in each calendar month), so this looks through calendar months.
 */
export function payDayFrom(date: string, s: Settings, off: ReadonlySet<string>): string {
  const ym = date.slice(0, 7)
  const here = monthDay(ym, s.payDay, shiftOf(s, 'pay'), off).date
  return here >= date ? here : monthDay(addYm(ym, 1), s.payDay, shiftOf(s, 'pay'), off).date
}

// ---------- what a month is (spec 018 S-3) ----------
/**
 * The basis of a month, worked out once from the settings (`monthCtx`) and handed to `periodOf`, `ymOfDate` and `dayIn`.
 * `basis` is the one in use: 'calendar' also for a card basis whose card is gone or has no first day.
 */
export interface MonthCtx {
  basis: MonthBasis
  /** 'start': a month is named after the calendar month its period starts in; 'end': after the next one, where it ends. */
  naming: Exclude<MonthNaming, 'auto'>
  /** The period's first day as set: 1 (calendar), the card's `usageFrom`, or the pay day. */
  day: number
  settings: Pick<Settings, 'payDay'> & Partial<Shifts>
  off: ReadonlySet<string>
  /** First days already worked out, by month name: a pay basis asks the same months many times. Only a memo. */
  firsts: Map<string, string>
  /** The month a card bill counts in, by the bill's date (`roundYm`): the same dates are asked for every month. Only a memo. */
  bills: Map<string, string>
}

type MonthSettings = Pick<Settings, 'payDay' | 'monthBasis' | 'monthBasisCardId' | 'monthNaming'> &
  Partial<Shifts>

/**
 * The month basis of the settings (spec 018 S-3). A card basis needs its card and that card's first day of the usage
 * period: without either it is the calendar month. The naming 'auto' is 'start' when the period's first day as set (the
 * pay day, or the card's first day) is the 15th or earlier, 'end' from the 16th. `off` holds the holidays (a pay basis
 * starts on the actual pay date); the calendar and card bases do not read it.
 */
export function monthCtx(
  s: MonthSettings,
  cards: readonly Pick<Card, 'id' | 'usageFrom'>[],
  off: ReadonlySet<string>,
): MonthCtx {
  const settings = {
    payDay: s.payDay,
    payShift: s.payShift,
    transferShift: s.transferShift,
    billingShift: s.billingShift,
  }
  const calendar: MonthCtx = {
    basis: 'calendar',
    naming: 'start',
    day: 1,
    settings,
    off,
    firsts: new Map(),
    bills: new Map(),
  }
  const basis = s.monthBasis ?? 'calendar'
  const usageFrom =
    basis === 'card' ? (cards.find((c) => c.id === s.monthBasisCardId)?.usageFrom ?? null) : null
  if (basis === 'calendar' || (basis === 'card' && usageFrom === null)) return calendar
  const day = basis === 'pay' ? s.payDay : usageFrom!
  const picked = s.monthNaming ?? 'auto'
  return {
    ...calendar,
    basis,
    naming: picked === 'auto' ? (day <= 15 ? 'start' : 'end') : picked,
    day,
  }
}

/**
 * The calendar month: what a call that names no basis counts by. It has no holidays and its pay day is the 1st, never
 * moved, so one value serves every call: a card bill (`roundYm`) counts in the calendar month of its date, one dated on
 * the 1st in the month before. Every sum of the app passes the user's own basis, which carries their pay day.
 */
const CALENDAR: MonthCtx = {
  basis: 'calendar',
  naming: 'start',
  day: 1,
  settings: { payDay: 1 },
  off: NO_DAYS,
  firsts: new Map(),
  bills: new Map(),
}

/**
 * The month basis of a state (spec 018 S-3): its settings, its cards (a card basis reads its card's usage period) and
 * its holiday dates (a pay basis starts on the actual pay date). The holidays are the state's own (`off`: the screens'
 * store holds one list for every question, so a month has the same dates on every screen), else the ones the caller
 * passes. A state without cards and holidays, with settings that name no basis, counts by the calendar month.
 */
export function ctxOf(
  st: {
    settings: MonthSettings
    cards?: readonly Pick<Card, 'id' | 'usageFrom'>[]
    off?: ReadonlySet<string>
  },
  off?: ReadonlySet<string>,
): MonthCtx {
  return monthCtx(st.settings, st.cards ?? [], st.off ?? off ?? NO_DAYS)
}

/** The calendar month the period of month `ym` starts in: `ym` itself, or the month before when months are named by their end. */
const baseYm = (ym: string, ctx: MonthCtx) => (ctx.naming === 'start' ? ym : addYm(ym, -1))

/**
 * The first day of the month named `ym`. Calendar: the 1st. Card: the card's first day in the base month, as set (the
 * last day in a shorter month, never moved). Pay: the actual pay date of the base month, moved by the pay rule.
 */
function monthStart(ym: string, ctx: MonthCtx): string {
  if (ctx.basis === 'calendar') return ym + '-01'
  const known = ctx.firsts.get(ym)
  if (known) return known
  const m0 = baseYm(ym, ctx)
  const first =
    ctx.basis === 'pay'
      ? monthDay(m0, ctx.day, shiftOf(ctx.settings, 'pay'), ctx.off).date
      : nominalDay(m0, ctx.day)
  ctx.firsts.set(ym, first)
  return first
}

/** The dates of month `ym`, both included (spec 018 S-3): from its first day to the day before the next month's. */
export function periodOf(ym: string, ctx: MonthCtx): { ym: string; start: string; end: string } {
  return {
    ym,
    start: monthStart(ym, ctx),
    end: ymd(dayPlus(parseDate(monthStart(addYm(ym, 1), ctx)), -1)),
  }
}

/** The name of the month whose period holds `date` (spec 018 S-3). Calendar: the date's own month. */
export function ymOfDate(date: string, ctx: MonthCtx): string {
  const own = date.slice(0, 7)
  if (ctx.basis === 'calendar') return own
  // the month whose period starts in the date's calendar month, then a step either way: the date may come before that
  // first day, and a pay date moved off a weekend may lie in the calendar month before or after its own. A first day
  // moves SHIFT_LIMIT days at most, so two steps reach any date; the count only keeps a malformed date from looping.
  let ym = ctx.naming === 'start' ? own : addYm(own, 1)
  for (let i = 0; i < 3 && date < monthStart(ym, ctx); i++) ym = addYm(ym, -1)
  for (let i = 0; i < 3 && date >= monthStart(addYm(ym, 1), ctx); i++) ym = addYm(ym, 1)
  return ym
}

/**
 * Day `day` of month `ym` (spec 018 S-3): the occurrence of that day inside the month's period, moved by the rule of
 * `which` date. Calendar: `monthDay(ym, …)` as it is. Otherwise the period touches two calendar months: a day on or
 * after the period's first day (by number) is taken in the first, an earlier one in the second; then it is moved. So
 * with a pay basis the pay day is the period's first day. When the second month is too short for the day to come before
 * the next period (first day 31, day 29, February), it is the last day of the period as set.
 * A date moved off a weekend or holiday may leave the period by a day or two (spec 018, concern 4): it is not pulled back.
 */
export function dayIn(ym: string, day: number, which: ShiftDate, ctx: MonthCtx): MonthDate {
  return dayOn(ym, day, shiftOf(ctx.settings, which), ctx)
}

/**
 * `dayIn` for a day that is not one of the three dates: the occurrence of day `day` inside the period of month `ym`,
 * moved by the rule `shift` (a user's own monthly date has its own; an income's day has none).
 */
export function dayOn(ym: string, day: number, shift: DayShift, ctx: MonthCtx): MonthDate {
  if (ctx.basis === 'calendar') return monthDay(ym, day, shift, ctx.off)
  const m0 = baseYm(ym, ctx)
  if (day >= ctx.day) return monthDay(m0, day, shift, ctx.off)
  const m1 = addYm(m0, 1)
  const next = nominalDay(m1, ctx.day)
  return monthDay(m1, nominalDay(m1, day) < next ? day : Number(next.slice(8)) - 1, shift, ctx.off)
}

/**
 * Pay day, transfer day and card billing day of the month named `ym`, each the one inside the month's period and moved
 * by its own rule (spec 018 S-3). The calendar basis gives `monthDates`.
 */
export function monthDatesIn(
  ym: string,
  s: Pick<Settings, 'payDay' | 'transferDay' | 'billingDay'>,
  ctx: MonthCtx,
) {
  return {
    pay: dayIn(ym, s.payDay, 'pay', ctx),
    transfer: dayIn(ym, s.transferDay, 'transfer', ctx),
    billing: dayIn(ym, s.billingDay, 'billing', ctx),
  }
}

/** What `projectAccount` and the goal and limit checks read. */
export interface AccountState extends MonthState {
  accounts: Account[]
  balances: Balance[]
  cards: Card[]
}

/**
 * One dated movement of an account (S-6). `through` marks the money that comes in for the card bills the account pays
 * (spec 018 S-6): it only passes through — it leaves again with the bills — so it is no money put into the account
 * (`yearContribution`, review 3 F-4).
 */
interface Move {
  date: string
  amount: number
  through?: true
}

/**
 * The movements of account `acc` in month `ym`: transfers in on the transfer day, refills in, card bills out (S-6, S-8, S-13).
 * The month is the one of the basis `ctx` (spec 018 S-3): its transfers are dated on the transfer day inside its period,
 * and the dated movements (bills, rounds) are the ones whose date its period holds.
 * The rounds are the ones of the month's outgoing list (`outgoOf`, spec 018 S-6), so the projection moves the same money
 * the left over and the allocation table count:
 * - a paying account gets, on the month's transfer day, what the month counts of its cards' rounds (`payouts[].card`),
 *   and each round leaves it on its own date — the account that takes the remainder too;
 * - a buffer refill comes in on its date; the buffer use's bill leaves on the card's bill date;
 * - a round paid from the subscription account leaves the account linked to the subscriptions target on its date (the
 *   month's transfer already carries it);
 * - a subscription that says how it is paid leaves with each of its charges (`subCharges`, spec 018 S-9).
 */
function movesIn(
  acc: Account,
  st: AccountState,
  ym: string,
  off: ReadonlySet<string>,
  ctx: MonthCtx,
): Move[] {
  const s = st.settings
  const moves: Move[] = []
  const transfer = dayIn(ym, s.transferDay, 'transfer', ctx).date
  const here = (date: string) => ymOfDate(date, ctx) === ym
  // The account the salary comes into (spec 019 S-10): the salary in, the distribution out (`payMoves`); what the
  // distribution would send it is the salary itself, so nothing of that comes in again.
  const isPay = !!s.payAccountId && s.payAccountId === acc.id
  if (isPay) {
    moves.push(...payMoves(acc, st, ym, ctx, transfer, here))
  } else {
    // a Savings / Investment item gets its item amount, and — like any account — what the targets linked to it send
    // (spec 019 S-37: the menus' totals became one 고정 target per item account; up to W-20 such an account read only
    // its item amount here, while the pay account sent the target's money all the same)
    const sent = groupOf(acc) ? itemSent(acc, st, ym) : 0
    if (sent) moves.push({ date: transfer, amount: sent })
    const dist = monthMoney(st, ym, { ctx }).dist
    for (const r of dist.rows) {
      const t = st.targets.find((x) => x.id === r.key)
      // the card part a target carries (spec 019 S-23) comes in below with the card money, as when no target carries it
      const own = r.amount - (r.along?.card ?? 0)
      if (t?.accountId === acc.id && sendsToLinked(t) && r.amount > 0 && own > 0)
        moves.push({ date: transfer, amount: own })
    }
  }
  // An account that takes the remainder is a paying account like any other (spec 018 S-6 as changed on 2026-11-27,
  // review 3 F-1): the remainder it gets is what is left after the month's spendings, so the money for its cards' bills
  // comes in beside it on the transfer day and each bill leaves on its own date. (Up to rc.1's first cut the bills
  // neither came in nor went out; with S-5 a bill counts in an earlier month than the one that holds its date, so a
  // balance record between that month's transfer and the bill then lost the bill.)
  let cardIn = 0
  // the card money a regular transfer into this account pays (review rc2-r6 F-1) does not come from the pay account
  if (!isPay && !groupOf(acc))
    cardIn -= coverInto(monthPlan(st, ym, ctx), st.targets, (id) => id === acc.id)
  for (const o of outgoOf(st, ctx)) {
    if (o.accountId !== acc.id) continue
    const dated = here(o.round.date)
    if (o.kind === 'refill') {
      if (dated && !isPay) moves.push({ date: o.round.date, amount: o.amount })
    } else if (o.from === 'subs') {
      // the transfer carried the round's amount; what was really paid leaves (spec 020 D-3)
      if (dated) moves.push({ date: o.round.date, amount: -(o.actual ?? o.amount) })
    } else {
      // what the month counts comes in with its transfer (a card bill: the month of the pay date before it); the round leaves on its date
      if (o.ym === ym) cardIn += o.amount
      if (dated) moves.push({ date: o.round.date, amount: -o.amount })
    }
  }
  if (cardIn > 0 && !isPay) moves.push({ date: transfer, amount: cardIn, through: true })
  // a buffer use: the bill leaves the account's buffer on the card's bill date (its refills are the rounds above)
  for (const sp of st.spendings ?? []) {
    if (sp.how !== 'buffer' || !sp.cardId) continue
    const card = st.cards.find((c) => c.id === sp.cardId)
    if (card?.accountId !== acc.id) continue
    const bill = cardBillDate(sp.bought, card, s, off)
    if (here(bill))
      moves.push({ date: bill, amount: -liveRounds([sp]).reduce((a, x) => a + x.round.amount, 0) })
  }
  moves.push(...subCharges(acc, st, ym, off, ctx))
  // a regular transfer between two accounts (spec 019 S-8): out of the one it leaves, into the other, on its date
  for (const { transfer: x, at } of transfersIn(st.transfers ?? [], st.accounts, ym, ctx)) {
    if (x.fromAccountId === acc.id) moves.push({ date: at.date, amount: -x.amount })
    if (x.toAccountId === acc.id) moves.push({ date: at.date, amount: x.amount })
  }
  return moves
}

/** What leaves each account in month `ym` and who sends it (`outgoPlan`), with the month's spendings worked out here. */
export const monthPlan = (state: MonthState, ym: string, ctx: MonthCtx) =>
  outgoPlan(state, ym, ctx, spendingIn(state.spendings ?? [], ym, ctx, state))

/**
 * The card money that regular transfers into accounts pay that month (review rc2-r6 F-1, `TargetOutgo.cover`), summed
 * over the 나가는 만큼 targets linked to an account `which` picks. Read from the plan, not from the distribution's rows: a
 * target the transfers pay in full gets 0 and has no row (review rc2-r6f F-1).
 */
export function coverInto(
  plan: Pick<OutgoPlan, 'byTarget'>,
  targets: readonly Pick<AllocationTarget, 'id' | 'accountId'>[],
  which: (accountId: string | null | undefined) => boolean,
): number {
  return targets.reduce(
    (sum, t) => sum + (which(t.accountId) ? (plan.byTarget[t.id]?.cover ?? 0) : 0),
    0,
  )
}

/**
 * The salary's movements of the account it comes into (spec 019 S-10), in month `ym`:
 * - in on the pay day: the salary the month counts (what was received for it, else the net pay; `incomeAt`'s salary
 *   line); every other income the month counts (regular ones on their day — a yearly one on its date — and the money
 *   that came in once on its date, each what was received, else expected) comes in here on its date, so what comes in
 *   is the `income.total` the distribution splits (review rc2-r2 F-1; an income's `accountId` is still shown only);
 * - out on the transfer day: what the distribution sends to the other accounts — the positive amounts of the targets
 *   linked to another account, what the Savings and Investment items that are other accounts get (`itemSent`), and the
 *   money for the card bills of other paying accounts that the month counts; the shares of targets linked to this
 *   account or to none stay in it (S-10 "그 통장에 연결된 대상 몫은 빼지 않음");
 * - out on their own dates: the refills of other paying accounts (they come in there on that date) and the rounds paid
 *   from the salary (a spending paid with `payBy` salary; A-4).
 * Its own card bills and subscription charges leave it as they leave any account (`movesIn`).
 */
function payMoves(
  acc: Account,
  st: AccountState,
  ym: string,
  ctx: MonthCtx,
  transfer: string,
  here: (date: string) => boolean,
): Move[] {
  const moves: Move[] = []
  const { dist, income } = monthMoney(st, ym, { ctx })
  const plan = monthPlan(st, ym, ctx)
  const salary = income.rows.find((r) => r.key === 'salary')?.used ?? 0
  if (salary) moves.push({ date: dayIn(ym, st.settings.payDay, 'pay', ctx).date, amount: salary })
  // every other income the distribution splits comes in here too, on its own date (review rc2-r2 F-1): what goes out is
  // the distribution of `income.total`, so what comes in is that total — else the account pays out money it never got
  for (const r of income.rows) {
    if (r.key === 'salary' || !r.used) continue
    moves.push({ date: r.date ?? dayOn(ym, r.day, 'none', ctx).date, amount: r.used })
  }
  for (const x of income.extras) if (x.amount) moves.push({ date: x.date, amount: x.amount })
  const elsewhere = (id: string | null | undefined) =>
    !!id && id !== acc.id && st.accounts.some((a) => a.id === id)
  let out = 0
  for (const r of dist.rows) {
    const t = st.targets.find((x) => x.id === r.key)
    // the card part a target carries (spec 019 S-23) is the card money counted below
    if (t && sendsToLinked(t) && r.amount > 0 && elsewhere(t.accountId))
      out += Math.max(0, r.amount - (r.along?.card ?? 0))
  }
  // the card money of another account that a transfer into it pays (review rc2-r6 F-1) is not sent from here
  out -= coverInto(plan, st.targets, elsewhere)
  for (const a of st.accounts) if (groupOf(a) && a.id !== acc.id) out += itemSent(a, st, ym)
  for (const o of outgoOf(st, ctx)) {
    if (o.from !== 'remainder') continue
    if (o.kind === 'direct') {
      if (here(o.round.date)) moves.push({ date: o.round.date, amount: -o.amount })
      continue
    }
    if (!elsewhere(o.accountId)) continue
    if (o.kind === 'refill') {
      if (here(o.round.date)) moves.push({ date: o.round.date, amount: -o.amount })
    } else if (o.ym === ym) out += o.amount
  }
  if (out) moves.push({ date: transfer, amount: -out })
  return moves
}

/** A regular transfer of a month with its date (spec 019 S-8). */
export interface TransferOnDate {
  transfer: AccountTransfer
  at: MonthDate
}

/**
 * The regular transfers of the month named `ym` (spec 019 S-8, S-9), by date (the saved order on the same date): each one
 * whose months hold `ym` — from `fromYm` on, before `stopYm` (names, as an account's from and stop months) — and whose
 * two accounts are both still sending (an account's `stopFrom` stops its transfers from that month on). Its date is day
 * `day` inside the month's period (`dayOn`: past a month's end, its last day), moved by its own rule. The balance
 * projection, the accounts' month column, the calendar and the MCP tools read it.
 */
export function transfersIn(
  transfers: readonly AccountTransfer[],
  accounts: readonly Pick<Account, 'id' | 'stopFrom'>[],
  ym: string,
  ctx: MonthCtx = CALENDAR,
): TransferOnDate[] {
  const stopped = (id: string) => {
    const a = accounts.find((x) => x.id === id)
    return !!a?.stopFrom && ym >= a.stopFrom
  }
  return transfers
    .map((transfer, i) => ({ transfer, i }))
    .filter(
      ({ transfer: x }) =>
        ym >= x.fromYm &&
        (!x.stopYm || ym < x.stopYm) &&
        !stopped(x.fromAccountId) &&
        !stopped(x.toAccountId),
    )
    .map(({ transfer, i }) => ({
      transfer,
      at: dayOn(ym, transfer.day, transfer.shift ?? 'none', ctx),
      i,
    }))
    .sort((a, b) => (a.at.date < b.at.date ? -1 : a.at.date > b.at.date ? 1 : a.i - b.i))
    .map(({ transfer, at }) => ({ transfer, at }))
}

/**
 * The subscription charges that leave account `acc` in month `ym` (spec 018 S-8, S-9): the charges of every
 * subscription that says how it is paid, each on the schedule's own date (`paymentDates`) and priced with the plan in
 * force on that date (`planOn`, S-7) in KRW at the exchange rate (`chargeKrw`: no transfer buffer %, which only the
 * transfer carries).
 * - paid from an account: out of that account on the charge date;
 * - paid with a card: out of the card's paying account on the card's bill date for the charge date (`cardBillDate`: the
 *   first billing date after the usage period that holds it, S-2); a card without a paying account moves nothing.
 * A movement belongs to the month whose period holds its date. An account that takes the left over pays them too.
 * Nothing comes in for them here: subscriptions are never off the left over, their money is the subscription transfer,
 * wherever its target sends it.
 */
function subCharges(
  acc: Account,
  st: AccountState,
  ym: string,
  off: ReadonlySet<string>,
  ctx: MonthCtx,
): Move[] {
  const moves: Move[] = []
  let period: { start: string; end: string } | null = null
  let s: Priced | null = null
  for (const base of st.subscriptions) {
    const card = base.cardId ? (st.cards.find((c) => c.id === base.cardId) ?? null) : null
    if (base.cardId ? card?.accountId !== acc.id : base.accountId !== acc.id) continue
    period ??= periodOf(ym, ctx)
    s ??= priced(st.settings, st.currencies)
    const [first, last] = [parseDate(period.start), parseDate(period.end)]
    // A bill comes after its charge: up to a usage period and a billing cycle later, and the billing rule may move it
    // either way. The charges of four months back to a month ahead are looked at and the bill's own date decides.
    const dates = card
      ? paymentDates(base, st.planChanges, addMonths(first, -4), dayPlus(last, SHIFT_LIMIT))
      : paymentDates(base, st.planChanges, first, last)
    for (const d of dates) {
      const charged = ymd(d)
      const date = card ? cardBillDate(charged, card, st.settings, off) : charged
      if (date < period.start || date > period.end) continue
      // what was really charged for that month, when written down (spec 020 D-3): the transfer stays at the expected
      // amount, so the difference stays in (or comes out of) this account; the charge's share of the month's actual
      // (review 1 F-2, `subChargeActual`)
      const actual = subChargeActual(st, base, charged, ctx, s)
      const amount = actual ?? chargeKrw(planOn(base, st.planChanges, charged), s)
      if (amount) moves.push({ date, amount: -amount })
    }
  }
  return moves
}

/** The last balance record of an account (latest date; on the same date, the later one). */
export function lastBalance(balances: Balance[], accountId: string): Balance | null {
  let last: Balance | null = null
  for (const b of balances)
    if (b.accountId === accountId && (!last || b.date >= last.date)) last = b
  return last
}

export interface ProjectedMonth {
  ym: string
  inflow: number
  outflow: number
  end: number
}

/**
 * The balance of an account month by month (S-6), no interest: from its last record, every movement dated
 * after the record. Months `from` .. `from` + `months` − 1 are returned; null without a record.
 * The months are the ones of the state's basis (spec 018 S-3: its settings and cards, with the holidays `off`); the
 * record belongs to the month whose period holds its date.
 */
export function projectAccount(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  from: string,
  months = 12,
): ProjectedMonth[] | null {
  const rec = lastBalance(st.balances, acc.id)
  if (!rec) return null
  const ctx = ctxOf(st, off)
  const recYm = ymOfDate(rec.date, ctx)
  let bal = rec.amount
  const out: ProjectedMonth[] = []
  const start = recYm < from ? recYm : from
  const last = addYm(from, months - 1)
  for (let ym = start; ym <= last; ym = addYm(ym, 1)) {
    let inflow = 0
    let outflow = 0
    if (ym >= recYm) {
      for (const mv of movesIn(acc, st, ym, off, ctx)) {
        if (mv.date <= rec.date) continue
        if (mv.amount >= 0) inflow += mv.amount
        else outflow -= mv.amount
      }
    }
    bal += inflow - outflow
    if (ym >= from) out.push({ ym, inflow, outflow, end: bal })
  }
  return out
}

/** The first month the projected balance reaches the goal (S-7): the record's month if it already does; null if not within 50 years or without a goal or a record. */
export function goalMonth(acc: Account, st: AccountState, off: ReadonlySet<string>): string | null {
  const rec = lastBalance(st.balances, acc.id)
  if (acc.goal === null || acc.goal === undefined || !rec) return null
  const recYm = ymOfDate(rec.date, ctxOf(st, off))
  if (rec.amount >= acc.goal) return recYm
  const rows = projectAccount(acc, st, off, recYm, 600) ?? []
  return rows.find((r) => r.end >= acc.goal!)?.ym ?? null
}

/**
 * What goes into an account in calendar year `year` (S-7): the planned transfers and refills of that year, plus the
 * money put in at once that the balance records of that year name (`deposit`; review 1 F-12, user: "잔액 기록에 '넣은 돈'
 * 표시" — a balance alone is not counted as paid in). The money that comes in for the card bills the account pays is
 * not put in: it leaves again with the bills (spec 018 S-6, review 3 F-4), so a paying account's yearly limit is not
 * used up by its cards.
 * The year stays the calendar year on every month basis (spec 018 S-3: the tax year is the calendar year). With the
 * calendar basis that is the twelve months named in the year, as before. With a card or pay basis a month's name and
 * its dates differ, so the movements are taken by their date: the twelve months and one on either side are looked
 * through, and what is dated in the year counts.
 */
export function yearContribution(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  year: number,
): number {
  let total = 0
  const ctx = ctxOf(st, off)
  if (ctx.basis === 'calendar') {
    for (let m = 1; m <= 12; m++) {
      const ym = `${year}-${String(m).padStart(2, '0')}`
      for (const mv of movesIn(acc, st, ym, off, ctx))
        if (mv.amount > 0 && !mv.through) total += mv.amount
    }
  } else {
    for (let ym = `${year - 1}-12`; ym <= `${year + 1}-01`; ym = addYm(ym, 1)) {
      for (const mv of movesIn(acc, st, ym, off, ctx))
        if (mv.amount > 0 && !mv.through && mv.date.slice(0, 4) === String(year)) total += mv.amount
    }
  }
  for (const r of st.balances)
    if (r.accountId === acc.id && r.date.slice(0, 4) === String(year)) total += r.deposit ?? 0
  return total
}

export interface BufferGauge {
  buffer: number
  /** buffer-use principal not refilled yet (refills dated after `today`) */
  used: number
  left: number
}
/** The buffer of an account on `today` (S-8): its buffer, minus what buffer uses through its cards took and have not refilled yet. */
export function bufferGauge(
  acc: Account,
  st: Pick<AccountState, 'cards' | 'spendings'>,
  todayYmd: string,
  exceptId?: string,
): BufferGauge {
  const cards = new Set(st.cards.filter((c) => c.accountId === acc.id).map((c) => c.id))
  let used = 0
  for (const sp of st.spendings ?? []) {
    if (
      sp.how !== 'buffer' ||
      sp.cancelled ||
      !sp.cardId ||
      !cards.has(sp.cardId) ||
      sp.id === exceptId
    )
      continue
    for (const r of sp.rounds) if (r.state !== 'merged' && r.date > todayYmd) used += r.amount
  }
  const buffer = acc.buffer ?? 0
  return { buffer, used, left: buffer - used }
}

/**
 * The month a stop starts: this month when its transfer day is still to come, else the next one (S-7). "This month" is
 * the month of the basis that holds `today` (spec 018 S-3; `cards` for a card basis), and the transfer day the one
 * inside that month's period.
 */
export function nextTransferYm(
  todayYmd: string,
  s: Settings,
  off: ReadonlySet<string>,
  cards: readonly Pick<Card, 'id' | 'usageFrom'>[] = [],
): string {
  const ctx = monthCtx(s, cards, off)
  const transfer = (ym: string) => dayIn(ym, s.transferDay, 'transfer', ctx).date
  const ym = ymOfDate(todayYmd, ctx)
  if (transfer(ym) > todayYmd) return ym
  const next = addYm(ym, 1)
  // with a card or pay basis a transfer date moved off a weekend can come before its own period (spec 018, concern 4):
  // when the next month's has passed too, it is the month after
  return ctx.basis !== 'calendar' && transfer(next) <= todayYmd ? addYm(next, 1) : next
}

export interface GoalAlert {
  account: Account
  month: string
  stopFrom: string
}
/**
 * The goal cards of 대기 중인 변경 (S-7): an account with a goal whose projected balance has reached it by this
 * month, still sending (no stop), and whose goal the user has not chosen to keep sending past.
 */
export function goalAlerts(
  st: AccountState,
  todayYmd: string,
  off: ReadonlySet<string>,
): GoalAlert[] {
  const now = ymOfDate(todayYmd, ctxOf(st, off))
  const out: GoalAlert[] = []
  for (const a of st.accounts) {
    if (a.goal === null || a.goal === undefined || a.stopFrom || a.goalAck === a.goal) continue
    const month = goalMonthBy(a, st, off, now)
    // the next transfer month reads the same holidays as this month does (the state's own, else the caller's)
    if (month)
      out.push({
        account: a,
        month,
        stopFrom: nextTransferYm(todayYmd, st.settings, st.off ?? off, st.cards),
      })
  }
  return out
}

/** The goal month if it is `until` or earlier: projects only up to `until`, so the badge does not work out decades (review 1 F-15). */
function goalMonthBy(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  until: string,
): string | null {
  const rec = lastBalance(st.balances, acc.id)
  if (acc.goal === null || acc.goal === undefined || !rec) return null
  const from = ymOfDate(rec.date, ctxOf(st, off))
  if (rec.amount >= acc.goal) return from <= until ? from : null
  if (from > until) return null
  let n = 1
  for (let ym = from; ym < until; ym = addYm(ym, 1)) n++
  return (projectAccount(acc, st, off, from, n) ?? []).find((r) => r.end >= acc.goal!)?.ym ?? null
}

// ---------- one-off spending (spec 011 S-3..S-6) ----------
export interface SpendInput {
  bought: string // YYYY-MM-DD
  how: SpendHow
  payBy: PayBy
  count: number // 1..60
  /** the KRW principal (spendingKrw) */
  principal: number
  /** total fee in KRW; only a card installment carries one */
  fee?: number
  interval?: SpendInterval | null
  /** split: the first date (default `bought`) */
  first?: string
  /** split with interval 'custom': one date per round */
  dates?: string[]
  /** card: the card's billing day (S-13); default the settings' one */
  billingDay?: number | null
  /** card: the first day of the card's usage period (spec 018 S-2); empty = billed the month after the purchase */
  usageFrom?: number | null
  /** buffer use: the first refill date (S-8); the next ones are the pay days after it */
  refillFrom?: string
}

/** The KRW principal of a spending: USD = amount × rate × (1 + buffer%), rounded to the won (S-3). */
export function spendingKrw(
  amount: number,
  currency: Currency,
  s: Pick<Settings, 'fxRate' | 'fxBuffer'>,
): number {
  return currency !== 'KRW' ? Math.round(amount * s.fxRate * (1 + s.fxBuffer / 100)) : amount
}

/**
 * Rounds of a spending (S-4): total = principal + fee, each ⌊total ÷ n ÷ 10⌋ × 10, the last takes the rest.
 * A buffer use (spec 013 S-8) has no fee; its rounds are the refills: the first on `refillFrom`, then the pay day of each month after.
 * A card's rounds are its billing dates: the first is the bill of the purchase (`cardBillYm`, spec 018 S-2).
 */
export function planRounds(
  input: SpendInput,
  s: Settings,
  off: ReadonlySet<string>,
): SpendingRound[] {
  const { how, payBy } = input
  const n = how === 'lump' ? 1 : input.count
  if (!Number.isInteger(n) || n < 1 || n > 60)
    throw new RangeError(`rounds must be 1..60, got ${n}`)
  const fee = how === 'installment' && payBy === 'card' ? (input.fee ?? 0) : 0
  const total = input.principal + fee
  const each = Math.floor(total / n / 10) * 10
  const amounts = Array.from({ length: n }, (_, i) => (i === n - 1 ? total - each * (n - 1) : each))
  let dates: string[]
  if (how === 'buffer') {
    const first = input.refillFrom ?? payDayFrom(input.bought, s, off)
    // the refills are pay days: the pay day's rule. Like the billing dates below they are a run of dates, one in each
    // calendar month, the same on every month basis (spec 018 S-3): which month a round counts in is decided when it is summed
    dates = Array.from({ length: n }, (_, i) =>
      i === 0
        ? first
        : monthDay(addYm(first.slice(0, 7), i), s.payDay, shiftOf(s, 'pay'), off).date,
    )
  } else if (how === 'split') {
    const first = input.first ?? input.bought
    if (input.interval === 'custom') {
      if (!input.dates || input.dates.length !== n)
        throw new RangeError(`custom dates must have ${n} entries`)
      dates = [...input.dates]
    } else if (input.interval === 'biweekly') {
      dates = Array.from({ length: n }, (_, i) => ymd(dayPlus(parseDate(first), 14 * i)))
    } else {
      dates = Array.from({ length: n }, (_, i) => ymd(addMonths(parseDate(first), i)))
    }
  } else if (payBy === 'card') {
    // the first round is the bill that follows the purchase's usage period (spec 018 S-2), then one billing date a month
    const from = cardBillYm(input.bought, input, s)
    const day = billingDayOf(input, s)
    // card rounds are billing dates: the billing rule, also for a card's own billing day
    dates = Array.from(
      { length: n },
      (_, i) => monthDay(addYm(from, i), day, shiftOf(s, 'billing'), off).date,
    )
  } else {
    dates = Array.from({ length: n }, () => input.bought)
  }
  return amounts.map((amount, i) => ({
    no: i + 1,
    date: dates[i]!,
    amount,
    state: 'left' as const,
    edited: false,
  }))
}

/** Early payoff (S-6): every left round is merged into one new left round on `date` (the sum, or `amount`). Paid rounds stay. */
export function payOffEarly(
  rounds: SpendingRound[],
  date: string,
  amount?: number,
): SpendingRound[] {
  const left = rounds.filter((r) => r.state === 'left')
  if (!left.length) return rounds.map((r) => ({ ...r }))
  // The rounds still to count add up to at most ROUND_MAX (server rule), so the sum fits one round; an `amount` the user types is checked by the server.
  const sum = left.reduce((a, r) => a + r.amount, 0)
  const no = Math.max(...rounds.map((r) => r.no)) + 1
  return [
    ...rounds.map((r) => (r.state === 'left' ? { ...r, state: 'merged' as const } : { ...r })),
    { no, date, amount: amount ?? sum, state: 'left' as const, edited: false },
  ]
}

/** Rounds that count in the month sums: not merged; a cancelled spending keeps only its paid rounds (S-5). */
export function liveRounds(
  spendings: readonly Spending[],
): { spending: Spending; round: SpendingRound }[] {
  const out: { spending: Spending; round: SpendingRound }[] = []
  for (const spending of spendings)
    for (const round of spending.rounds) {
      if (round.state === 'merged') continue
      if (spending.cancelled && round.state === 'left') continue
      out.push({ spending, round })
    }
  return out
}

export interface SpendingItem {
  spending: Spending
  round: SpendingRound
  amount: number
}

// ---------- the month's outgoing rounds (spec 018 S-5, S-6) ----------
/**
 * The last actual pay date — the pay day of a calendar month, moved by the pay rule — strictly before `date`, and the
 * calendar month whose pay it is (a pay moved off a weekend may be dated in the month before or after: pay day 1 moved
 * back is November's pay dated 10-30). A date that is itself a pay date gets the pay date before it.
 */
function payBefore(date: string, ctx: MonthCtx): { date: string; ym: string } {
  const pay = (ym: string) =>
    monthDay(ym, ctx.settings.payDay, shiftOf(ctx.settings, 'pay'), ctx.off).date
  // from the month after the date's, back until a pay date comes before the date. The count only keeps a malformed date from looping.
  let ym = addYm(date.slice(0, 7), 1)
  let p = pay(ym)
  for (let i = 0; i < 4 && !(p < date); i++) {
    ym = addYm(ym, -1)
    p = pay(ym)
  }
  return { date: p, ym }
}

/** A card bill: a round of a lump sum or an installment paid by card. A buffer use's rounds are refills, a split's the dates the user pays on. */
const isCardBill = (sp: Pick<Spending, 'how' | 'payBy'>) =>
  sp.payBy === 'card' && (sp.how === 'lump' || sp.how === 'installment')

/**
 * The month a round counts in (spec 018 S-5, A-14). A card bill is paid with the pay that came in last before it: it
 * counts in the month of the pay whose actual date is the last one strictly before the bill's date (a bill dated on a
 * pay date: the pay before). Pay day 25, calendar months: a bill of 12-14 or 12-25 counts in November, one of 12-26 in December.
 * Every other round — a buffer refill, a split, a round paid from the salary or the subscription account — counts in
 * the month whose period holds its date.
 */
export function roundYm(
  spending: Pick<Spending, 'how' | 'payBy'>,
  round: Pick<SpendingRound, 'date'>,
  ctx: MonthCtx,
): string {
  if (!isCardBill(spending)) return ymOfDate(round.date, ctx)
  const known = ctx.bills.get(round.date)
  if (known) return known
  // The month of that pay. On a pay basis a month starts on the actual pay date, so it is the month whose period that
  // date opens. Otherwise it is the month whose period holds the pay's date as set (the pay day in its calendar month,
  // before the pay rule moves it): a pay the rule moves across a month's edge still is its own month's pay. On the
  // calendar basis that is the calendar month the pay is named for (A-14: pay day 1 moved back is November's pay dated
  // 10-30); on a card basis the same holds at the edge of the card's period (review 3 F-2: first day 12, pay day 12
  // moved back to 04-10 is still the pay of the month that starts on 04-12).
  const pay = payBefore(round.date, ctx)
  const ym =
    ctx.basis === 'pay'
      ? ymOfDate(pay.date, ctx)
      : ymOfDate(nominalDay(pay.ym, ctx.settings.payDay), ctx)
  ctx.bills.set(round.date, ym)
  return ym
}

/** One outgoing round of a month: what `monthOutgo` lists, and what the left over, the allocation table and the balance projection all read (spec 018 S-6). */
export interface Outgo extends SpendingItem {
  /** the month it counts in (`roundYm`) */
  ym: string
  /**
   * What was really paid for the round, when written down (spec 020 D-1, `roundActual`). A round off the left over
   * counts it: `amount` is this value then. A round paid from the subscription account keeps `amount` at the round's
   * amount (the transfer sends that, D-3); this value leaves the account in the balance projection instead.
   */
  actual?: number
  /** 'remainder': taken off the month's left over; 'subs': added to the month's subscription transfer */
  from: 'remainder' | 'subs'
  /** 'card': paid through a card (a bill, or a split paid by card); 'refill': a buffer use's refill; 'direct': paid from the salary or the subscription account */
  kind: 'card' | 'refill' | 'direct'
  /**
   * The account the money goes through, when there is one: the paying account of the spending's card (a card round,
   * a refill), or the account linked to the subscriptions target (a round paid from the subscription account).
   */
  accountId: string | null
}

/** What `monthOutgo` reads of a state: the spendings, the cards (their paying accounts) and the targets (the subscriptions target's account). */
export interface OutgoState {
  spendings?: readonly Spending[]
  cards?: readonly Pick<Card, 'id' | 'accountId'>[]
  targets?: readonly Pick<AllocationTarget, 'kind' | 'accountId'>[]
  /** what was really paid (spec 020 D-1); missing = nothing written down, every round at its amount */
  actuals?: readonly ActualAmount[]
}

/** Every round that counts (`liveRounds`: not merged, and of a cancelled spending only the paid ones) with the month it counts in and how it is paid. */
export function outgoOf(state: OutgoState, ctx: MonthCtx): Outgo[] {
  const cards = state.cards ?? []
  const subsAccount =
    (state.targets ?? []).find((t) => t.kind === 'subscriptions' && t.accountId)?.accountId ?? null
  return liveRounds(state.spendings ?? []).map(({ spending, round }) => {
    const byCard = spending.payBy === 'card'
    // spec 020 D-3: the actual of a round off the left over takes its place; one paid from the subscription account
    // keeps the round's amount (the transfer's), its actual only moves that account (`movesIn`)
    const actual = roundActual(state.actuals, spending, round)?.amount
    const counted = actual !== undefined && spending.payBy !== 'subs' ? actual : round.amount
    return {
      spending,
      round,
      amount: counted,
      ym: roundYm(spending, round, ctx),
      ...(actual !== undefined ? { actual } : {}),
      from: spending.payBy === 'subs' ? ('subs' as const) : ('remainder' as const),
      kind:
        spending.how === 'buffer'
          ? ('refill' as const)
          : byCard
            ? ('card' as const)
            : ('direct' as const),
      accountId: byCard
        ? spending.cardId
          ? (cards.find((c) => c.id === spending.cardId)?.accountId ?? null)
          : null
        : spending.payBy === 'subs'
          ? subsAccount
          : null,
    }
  })
}

/**
 * The outgoing rounds of month `ym` (spec 018 S-6): every round that counts in it (`roundYm`), each with where it is
 * taken from, its kind and the account it goes through. The one list behind the month's left over (`spendingIn`), the
 * allocation table's paying-account block (`Distribution.payouts`) and the balance projection (`movesIn`).
 */
export function monthOutgo(state: OutgoState, ym: string, ctx: MonthCtx): Outgo[] {
  return outgoOf(state, ctx).filter((o) => o.ym === ym)
}

/** What an account gets in a month for the rounds paid through its cards: the card rounds and the buffer refills. */
export interface PaidThrough {
  accountId: string
  card: number
  refill: number
}

export interface SpendingMonth {
  /** paid from the subscription account: added to the month's subscription transfer */
  subs: number
  /** salary and card: taken off the month's remainder */
  remainder: number
  /** of `remainder`, the lump-sum part and the installment/split part */
  general: number
  installment: number
  items: Outgo[]
  /** of `remainder`, what goes through each paying account: its cards' rounds and its buffer refills (spec 018 S-6). Accounts with nothing are left out. */
  byAccount: PaidThrough[]
}

/**
 * What the spendings put on month `ym` (S-5): the sum of the month's outgoing rounds (`monthOutgo`, spec 018 S-6) —
 * the rounds that count in it by the basis `ctx` (`roundYm`: a card bill by the pay date before it, the others by
 * their date). `links` are the state's cards and targets, for the account each round goes through (`byAccount`).
 */
export function spendingIn(
  spendings: readonly Spending[],
  ym: string,
  ctx: MonthCtx = CALENDAR,
  links: Pick<OutgoState, 'cards' | 'targets' | 'actuals'> = {},
): SpendingMonth {
  const out: SpendingMonth = {
    subs: 0,
    remainder: 0,
    general: 0,
    installment: 0,
    items: [],
    byAccount: [],
  }
  for (const o of monthOutgo(
    { spendings, cards: links.cards, targets: links.targets, actuals: links.actuals },
    ym,
    ctx,
  )) {
    out.items.push(o)
    if (o.from === 'subs') {
      out.subs += o.amount
      continue
    }
    out.remainder += o.amount
    if (o.spending.how === 'lump') out.general += o.amount
    else out.installment += o.amount
    if (!o.accountId) continue
    let a = out.byAccount.find((x) => x.accountId === o.accountId)
    if (!a) out.byAccount.push((a = { accountId: o.accountId, card: 0, refill: 0 }))
    if (o.kind === 'refill') a.refill += o.amount
    else a.card += o.amount
  }
  return out
}

// ---------- actual amounts (spec 020 D-1 … D-4) ----------
/** What an actual amount is for: a subscription's charge of a month, a lump-sum spending, one round of a spending. */
export type ActualKey =
  | { subject: 'sub'; subId: string; ym: string }
  | { subject: 'spend'; spendingId: string }
  | { subject: 'round'; spendingId: string; roundNo: number }

/** The actual amount written down for `key` (one per key, D-1), or undefined. The one place a key is matched. */
export function actualFor(
  actuals: readonly ActualAmount[] | undefined,
  key: ActualKey,
): ActualAmount | undefined {
  if (!actuals?.length) return undefined
  return actuals.find(
    (a) =>
      a.subject === key.subject &&
      (key.subject === 'sub'
        ? a.subId === key.subId && a.ym === key.ym
        : key.subject === 'spend'
          ? a.spendingId === key.spendingId
          : a.spendingId === key.spendingId && a.roundNo === key.roundNo),
  )
}

/**
 * The actual amount of a spending's round (D-1): a lump sum's is its 'spend' row (else a 'round' row of round 1, as a
 * lump sum is one round); every other spending's is the 'round' row of that round.
 */
export function roundActual(
  actuals: readonly ActualAmount[] | undefined,
  spending: Pick<Spending, 'id' | 'how'>,
  round: Pick<SpendingRound, 'no'>,
): ActualAmount | undefined {
  if (!actuals?.length) return undefined
  if (spending.how === 'lump')
    return (
      actualFor(actuals, { subject: 'spend', spendingId: spending.id }) ??
      actualFor(actuals, { subject: 'round', spendingId: spending.id, roundNo: round.no })
    )
  return actualFor(actuals, { subject: 'round', spendingId: spending.id, roundNo: round.no })
}

/**
 * What was really charged for one charge (`charged`) of subscription `sub` (spec 020 D-1, review 1 F-2). The actual is the
 * month's total for that subscription — the month whose period holds the charge, as the line (`monthActuals`) counts it:
 * expected = the sum of the month's charges. A month's period can hold two charges (a pay-basis month of 33 days), so the
 * actual is shared out over the month's charges by their expected amounts (scaled: each gets actual × its expected / the
 * month's expected sum, rounded; the last charge with an expected amount takes the rest), and the month's charges together
 * are the actual — the difference counts once. With an expected sum of 0 the last charge takes it all. undefined when
 * nothing was written down for that month.
 */
export function subChargeActual(
  state: Pick<MonthState, 'actuals' | 'planChanges' | 'settings' | 'currencies'>,
  sub: Subscription,
  charged: string,
  ctx: MonthCtx,
  s: Priced = priced(state.settings, state.currencies),
): number | undefined {
  const ym = ymOfDate(charged, ctx)
  const total = actualFor(state.actuals, { subject: 'sub', subId: sub.id, ym })?.amount
  if (total === undefined) return undefined
  const period = periodOf(ym, ctx)
  const dates = paymentDates(
    sub,
    state.planChanges,
    parseDate(period.start),
    parseDate(period.end),
  ).map((d) => ymd(d))
  const at = dates.indexOf(charged)
  if (dates.length < 2 || at < 0) return total
  const expected = dates.map((d) => chargeKrw(planOn(sub, state.planChanges, d), s))
  const sum = expected.reduce((x, y) => x + y, 0)
  let rest = expected.length - 1
  while (rest > 0 && !expected[rest]) rest--
  if (!sum) return at === rest ? total : 0
  const share = (i: number) => Math.round((total * expected[i]!) / sum)
  if (at !== rest) return share(at)
  return total - expected.reduce((x, _, i) => (i === rest ? x : x + share(i)), 0)
}

/**
 * One line as the screens mark it (spec 020 R-3): `expected`, what was really paid (`actual`, null while it is 예상),
 * `diff` = actual − expected (0 while 예상), `confirmed` (확인됨), and the row written down (`record`) when there is one.
 * A round in state paid with nothing written down is confirmed at its round amount (D-4: the same number as before).
 */
export interface ActualLine {
  expected: number
  actual: number | null
  diff: number
  confirmed: boolean
  record?: ActualAmount
}

export function actualLine(
  expected: number,
  record: ActualAmount | undefined,
  paid = false,
): ActualLine {
  if (record)
    return {
      expected,
      actual: record.amount,
      diff: record.amount - expected,
      confirmed: true,
      record,
    }
  if (paid) return { expected, actual: expected, diff: 0, confirmed: true }
  return { expected, actual: null, diff: 0, confirmed: false }
}

/** A spending's round as a line (D-1, D-4): expected its round amount, confirmed by an actual or by the paid state. */
export const roundLine = (
  state: Pick<MonthState, 'actuals'>,
  spending: Pick<Spending, 'id' | 'how'>,
  round: Pick<SpendingRound, 'no' | 'amount' | 'state'>,
): ActualLine =>
  actualLine(round.amount, roundActual(state.actuals, spending, round), round.state === 'paid')

/** An income line as a line (D-2: the receipts are its actual): confirmed once something was received for it. */
export const incomeActualLine = (line: Pick<IncomeLine, 'expected' | 'received'>): ActualLine =>
  line.received === null
    ? { expected: line.expected, actual: null, diff: 0, confirmed: false }
    : {
        expected: line.expected,
        actual: line.received,
        diff: line.received - line.expected,
        confirmed: true,
      }

/** A subscription's month: its charges in the month's period and the expected sum (in KRW at the rate, no buffer), with its line. */
export interface SubActual extends ActualLine {
  sub: Subscription
  ym: string
  dates: string[]
  /** charged from the account the salary comes into, which no transfer fills (`subOffPay`): its difference is the left over's (Q-7) */
  offPay: boolean
}
/** A round of the month (`monthOutgo`) with its line; `from` says where a difference goes (D-3). */
export interface RoundActual extends ActualLine {
  spending: Spending
  round: SpendingRound
  ym: string
  from: 'remainder' | 'subs'
  accountId: string | null
}

/**
 * Month `ym` line by line (spec 020 R-3, for the screens and the tools): every subscription charged in its period (by
 * the month basis; the expected amount is the charge in KRW at the rate, `chargeKrw`), every round the month counts
 * (`monthOutgo`: expected the round's amount) and every income line (`incomeAt`), each with its `ActualLine`. `leftOver`
 * is what the actuals move the left over by (the incomes' differences less the rounds' off it; negative = less left
 * over); `accounts` is actual − expected by the account it leaves (the subscription charges of the month's period —
 * a card's: its paying account — and the rounds paid from the subscription account), which the transfer does not
 * follow (D-3): that much less stays in the account. Accounts with no difference are left out.
 * A subscription charged from the account the salary comes into, which no transfer fills (`subOffPay`), moves the left
 * over instead, like a spending paid from that account (spec 020 Q-7). `leftOver` and `accounts` are read from the
 * month's plan (`outgoPlan`, `actualDiffs`), so they are what the distribution and the money flow count: a card's
 * charge by the month of its bill.
 */
export function monthActuals(state: MonthState, ym: string, ctx: MonthCtx = ctxOf(state)) {
  const s = priced(state.settings, state.currencies)
  const period = periodOf(ym, ctx)
  const subs: SubActual[] = []
  for (const sub of state.subscriptions) {
    const dates = paymentDates(
      sub,
      state.planChanges,
      parseDate(period.start),
      parseDate(period.end),
    ).map((d) => ymd(d))
    if (!dates.length) continue
    const expected = dates.reduce((a, d) => a + chargeKrw(planOn(sub, state.planChanges, d), s), 0)
    subs.push({
      ...actualLine(expected, actualFor(state.actuals, { subject: 'sub', subId: sub.id, ym })),
      sub,
      ym,
      dates,
      offPay: subOffPay(state, sub, ym),
    })
  }
  const rounds: RoundActual[] = monthOutgo(state, ym, ctx).map((o) => ({
    ...actualLine(
      o.round.amount,
      roundActual(state.actuals, o.spending, o.round),
      o.round.state === 'paid',
    ),
    spending: o.spending,
    round: o.round,
    ym: o.ym,
    from: o.from,
    accountId: o.accountId,
  }))
  const income = incomeAt(state, ym, ctx)
  const incomes = income.rows.map((r) => ({ ...incomeActualLine(r), key: r.key, name: r.name }))
  const spend = spendingIn(state.spendings ?? [], ym, ctx, state)
  const plan = outgoPlan(state, ym, ctx, spend)
  // Q-7: the subscriptions charged from the pay account count what was really charged (`payOut`)
  const offPay = plan.payOut.items.reduce(
    (a, i) => a + (i.kind === 'sub' && i.expected !== undefined ? i.amount - i.expected : 0),
    0,
  )
  const leftOver =
    incomes.reduce((a, l) => a + l.diff, 0) -
    rounds.filter((r) => r.from === 'remainder').reduce((a, r) => a + r.diff, 0) -
    offPay
  const accounts = actualDiffs(plan, spend)
  return { ym, subs, rounds, incomes, leftOver, accounts }
}

/**
 * Whether subscription `sub` is charged from the account the salary comes into while no transfer fills it (spec 019
 * S-31, the same rule as `outgoPlan`'s `payOut`): straight from it, with a card it pays, or — with no way of paying said —
 * in an outgo card of it or of an income card. Its actual difference is then the left over's (spec 020 Q-7); any other
 * subscription's stays in the account it leaves (D-3).
 */
export function subOffPay(
  state: MonthState,
  sub: Pick<Subscription, 'id' | 'cardId' | 'accountId'>,
  ym: string,
): boolean {
  const accounts = state.accounts ?? []
  const has = (id: string | null | undefined): id is string =>
    !!id && accounts.some((a) => a.id === id)
  const payAcc = has(state.settings.payAccountId) ? state.settings.payAccountId : null
  const payFree = payAcc !== null && !outgoCarriers(state.targets, accounts, ym).has(payAcc)
  if (sub.cardId) {
    const acc = (state.cards ?? []).find((c) => c.id === sub.cardId)?.accountId
    return payFree && has(acc) && acc === payAcc
  }
  if (has(sub.accountId)) return payFree && sub.accountId === payAcc
  const inCard = outgoSourceOf(state, 'subscription', sub.id)
  return inCard === '' || (inCard !== undefined && payFree && inCard === payAcc)
}

/**
 * What was really paid minus what was expected, by the account it leaves, for one month's plan (spec 020 D-3): the
 * subscription charges of the cards' bills and of the subscriptions paid straight from an account, and the rounds paid
 * from the subscription account. A round off the left over is not here: the left over counts its actual already.
 */
export function actualDiffs(
  plan: Pick<OutgoPlan, 'cards' | 'subs'>,
  spend: Pick<SpendingMonth, 'items'>,
): Record<string, number> {
  const out: Record<string, number> = {}
  const add = (acc: string | null | undefined, d: number) => {
    if (acc && d) out[acc] = (out[acc] ?? 0) + d
  }
  for (const b of plan.cards)
    for (const i of b.items)
      if (i.kind === 'sub' && i.actual !== undefined && !i.offPay)
        add(b.accountId, i.actual - i.amount)
  for (const x of plan.subs)
    for (const i of x.items)
      if (i.actual !== undefined && !i.offPay) add(x.accountId, i.actual - i.amount)
  for (const o of spend.items)
    if (o.from === 'subs' && o.actual !== undefined) add(o.accountId, o.actual - o.amount)
  return out
}

export interface Replan {
  /** the new rounds with the states that carry over */
  rounds: SpendingRound[]
  /** old paid rounds whose paid mark stays on the round with the same number */
  keptPaid: number
  /** old paid rounds that have no round with their number any more, or whose mark a lump sum does not keep */
  droppedPaid: number
  /** edited rounds (not merged): their date and amount go back to the calculated ones */
  droppedEdited: number
  /** rounds an early payoff merged: they are gone */
  droppedMerged: number
  /** a lump sum made of these rounds: paid only if every round that still counted was paid (spec 011 A-22, A-38, A-39) */
  lumpDefault: 'left' | 'paid'
}
/**
 * What happens to a spending's stored rounds when its rounds are worked out again (`next`, from planRounds): the one rule the editor
 * shows in its warning and saves, so the two cannot differ.
 * - a new round is paid when the old round with the same number was paid (a merged round is not);
 * - an old paid round whose number is gone, a payoff round above the new count included, is dropped;
 * - every edited and every merged round is dropped (the new rounds are the calculated ones);
 * - a lump sum is one round: `lump` says its state (paid, or left / cancelled = left, A-38); without it, `lumpDefault`.
 *   A lump sum worked out again as a lump sum (one old round) keeps whatever `lump` says and counts nothing as dropped.
 */
export function replan(
  old: SpendingRound[],
  next: SpendingRound[],
  toHow: SpendHow,
  lump?: 'left' | 'paid' | 'cancelled',
): Replan {
  const counted = old.filter((r) => r.state !== 'merged')
  const lumpDefault =
    counted.length > 0 && counted.every((r) => r.state === 'paid') ? 'paid' : 'left'
  const oldPaid = old.filter((r) => r.state === 'paid')
  const droppedEdited = old.filter((r) => r.edited && r.state !== 'merged').length
  const droppedMerged = old.length - counted.length
  if (toHow === 'lump') {
    const state = (lump ?? lumpDefault) === 'paid' ? 'paid' : 'left'
    const again = old.length === 1 // a lump sum that is a lump sum again: the user's state is a choice, not a loss
    return {
      rounds: next.map((r) => ({ ...r, state, edited: false })),
      keptPaid: again || state !== 'paid' ? 0 : oldPaid.length,
      droppedPaid: again || state === 'paid' ? 0 : oldPaid.length,
      droppedEdited,
      droppedMerged,
      lumpDefault,
    }
  }
  const keep = new Set(oldPaid.map((r) => r.no))
  const rounds = next.map((r) => ({
    ...r,
    state: keep.has(r.no) ? ('paid' as const) : ('left' as const),
    edited: false,
  }))
  const keptPaid = rounds.filter((r) => r.state === 'paid').length
  return {
    rounds,
    keptPaid,
    droppedPaid: oldPaid.length - keptPaid,
    droppedEdited,
    droppedMerged,
    lumpDefault,
  }
}

export interface SpendDue {
  date: Date
  spending: Spending
  round: SpendingRound
  krw: number
  dday: number
}
/**
 * The rounds still to pay (left, not cancelled) from `from` through `from` + `days` (both inclusive, local dates), by date (spec 011 S-8):
 * what the home's upcoming payments and the schedule calendar show next to the subscription charges.
 */
export function upcomingSpendRounds(spendings: Spending[], from: Date, days: number): SpendDue[] {
  const lo = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
  const out: SpendDue[] = []
  for (const { spending, round } of liveRounds(spendings)) {
    if (round.state !== 'left' || !/^\d{4}-\d{2}-\d{2}$/.test(round.date)) continue
    const d = parseDate(round.date)
    if (d >= lo && d <= end)
      out.push({
        date: d,
        spending,
        round,
        krw: round.amount,
        dday: Math.round((d.getTime() - lo.getTime()) / DAY),
      })
  }
  return out.sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() ||
      a.spending.name.localeCompare(b.spending.name) ||
      a.round.no - b.round.no,
  )
}

/**
 * What `monthMoney` reads. `spendings` may be missing (none). With `livingItems` the living sum is theirs
 * (spec 013 S-2), else the old `living` row's; `accounts` are the Savings / Investment items and the
 * accounts whose stop ends a fixed target (S-3, S-7).
 */
export interface MonthState {
  settings: Settings
  phases: Phase[]
  targets: AllocationTarget[]
  living: Living
  livingItems?: LivingItem[]
  accounts?: Account[]
  /** one month's amounts of targets (spec 013 S-14) */
  monthAdjusts?: MonthAdjust[]
  subscriptions: Subscription[]
  planChanges: PlanChange[]
  spendings?: Spending[]
  /** foreign currencies other than USD (spec 013 S-23); none = USD and KRW only */
  currencies?: ForeignCurrency[]
  /** regular incomes, money received for them, money that came in once (spec 014 S-2–S-4) */
  incomes?: IncomeItem[]
  incomeReceipts?: IncomeReceipt[]
  incomeExtras?: IncomeExtra[]
  /** regular transfers between two accounts (spec 019 S-8): they move money in the balance projection, never the left over */
  transfers?: AccountTransfer[]
  /**
   * The outgo cards of the money flow (spec 019 S-35): a grouping, except that a living item or a subscription with no way
   * of paying said leaves from the card's source (`outgoPlan`). Missing = none.
   */
  outgoCards?: OutgoCard[]
  /**
   * What was really paid (spec 020 D-1): a round's actual takes the place of its amount in the left over (a round paid
   * from the subscription account: only in that account's balance), a subscription charge's only in the balance of the
   * account it leaves — but in the left over when that is the account the salary comes into, which no transfer fills
   * (Q-7, `subOffPay`). Missing or empty = every number as before.
   */
  actuals?: ActualAmount[]
  /**
   * What a month is read from, next to the settings (spec 018 S-3, `ctxOf`): the cards (a card basis is its card's usage
   * period) and the holiday dates (a pay basis starts on the actual pay date). Missing = no cards; no holidays but the
   * ones a function is handed (`off`).
   */
  cards?: Card[]
  off?: ReadonlySet<string>
}

/** One income line of a month (spec 014 S-5): `received` is the sum of its receipts, null when none; `used` is what counts. */
export interface IncomeLine {
  key: string // 'salary' or the income's id
  name: string | null // null = the salary (the screens name it)
  day: number
  /** A yearly income counted in this month: its calendar date (its month number and day in the year that falls in the month's period). */
  date?: string
  expected: number
  received: number | null
  used: number
  diff: number // used − expected (0 until something is received)
}

/** A yearly income of another month, with the month it comes next (after the month asked for). */
export interface IncomeLater {
  id: string
  name: string
  amount: number
  ym: string
}

/**
 * What comes in in month `ym` (spec 014 S-5): the salary (settings.netPay on payDay) and every regular income of that
 * month (monthly ones always, yearly ones in their month), each with what was received for it that month or else its
 * expected amount, plus the money that came in once in that month. With no incomes, receipts or extras, `total` is
 * netPay: the month is what it was before 0.1.8.
 * `ym` is the month's name (spec 018 S-4): the salary line and the receipts (their saved month) go by the name, and a
 * monthly income's day is the one inside the month's period. What has a calendar date counts in the month whose period
 * holds it: money that came in once, and a yearly income — its month number and day are a date of the calendar
 * (month 12, day 28 is 12-28 of some year; review 2 F-5), so with a pay basis of the 25th it belongs to the month named
 * for 12-25 … 01-24, not to "day 28 of the period named 12". With the calendar basis that is the month of that number.
 */
export function incomeAt(
  state: Pick<
    MonthState,
    'settings' | 'incomes' | 'incomeReceipts' | 'incomeExtras' | 'cards' | 'off'
  >,
  ym: string,
  ctx: MonthCtx = ctxOf(state),
) {
  const receipts = (state.incomeReceipts ?? []).filter((r) => r.ym === ym)
  const got = (itemId: string | null) => {
    const mine = receipts.filter((r) => r.itemId === itemId)
    return mine.length ? mine.reduce((a, r) => a + r.amount, 0) : null
  }
  const line = (
    key: string,
    itemId: string | null,
    name: string | null,
    day: number,
    expected: number,
    date?: string,
  ): IncomeLine => {
    const received = got(itemId)
    const used = received ?? expected
    return {
      key,
      name,
      day,
      ...(date ? { date } : {}),
      expected,
      received,
      used,
      diff: used - expected,
    }
  }
  const year = Number(ym.slice(0, 4))
  const items = state.incomes ?? []
  /** The calendar date of a yearly income in year `y` (a month without that day uses its last day). */
  const yearlyDateIn = (i: IncomeItem, y: number) =>
    nominalDay(`${y}-${String(i.month).padStart(2, '0')}`, i.day)
  /** The date on which a yearly income falls in this month's period, or null: the year of the name, or the one next to it. */
  const dueOn = (i: IncomeItem): string | null =>
    i.cycle === 'yearly' && i.month
      ? ([year - 1, year, year + 1]
          .map((y) => yearlyDateIn(i, y))
          .find((d) => ymOfDate(d, ctx) === ym) ?? null)
      : null
  const rows: IncomeLine[] = [
    line('salary', null, null, state.settings.payDay, state.settings.netPay),
    // an income of another month (yearly) shows only when something was written down for it in this month: it counts
    // with nothing expected, so a receipt is never dropped (an early bonus is this month's, and its own month still expects it)
    ...items.flatMap((i) => {
      const due = dueOn(i)
      const counts = i.cycle === 'monthly' || due !== null
      return counts || got(i.id) !== null
        ? [line(i.id, i.id, i.name, i.day, counts ? i.amount : 0, due ?? undefined)]
        : []
    }),
  ]
  const extras = (state.incomeExtras ?? []).filter((x) => ymOfDate(x.date, ctx) === ym)
  const extraSum = extras.reduce((a, x) => a + x.amount, 0)
  const expected = rows.reduce((a, r) => a + r.expected, 0)
  const total = rows.reduce((a, r) => a + r.used, 0) + extraSum
  // the yearly incomes of other months, each with the next month it comes in (after ym): the month of its next date
  const later: IncomeLater[] = items
    .filter((i) => i.cycle === 'yearly' && i.month && dueOn(i) === null)
    .map((i) => {
      const next = [year - 1, year, year + 1, year + 2]
        .map((y) => ymOfDate(yearlyDateIn(i, y), ctx))
        .find((m) => m > ym)!
      return { id: i.id, name: i.name, amount: i.amount, ym: next }
    })
    .sort((a, b) => a.ym.localeCompare(b.ym))
  return {
    rows,
    extras,
    extraSum,
    expected,
    total,
    diff: total - expected,
    allReceived: rows.every((r) => r.received !== null),
    later,
  }
}

/**
 * The month a yearly income comes in next, seen from month `ym` (수입's "다음 YYYY.MM"; review 6 finding 3): `ym` itself
 * when `incomeAt` counts it there (its calendar date lies in the month's period), else the month `later` names. Null
 * for an income that is in neither list (a monthly one).
 */
export const incomeNextYm = (
  at: Pick<ReturnType<typeof incomeAt>, 'rows' | 'later'>,
  id: string,
  ym: string,
): string | null =>
  at.rows.some((r) => r.key === id && r.date) ? ym : (at.later.find((l) => l.id === id)?.ym ?? null)

/**
 * The month's real money in one call (spec 011 S-5): the subscription transfer with the month's
 * subscription-account spendings, the distribution with the same and with the salary/card spendings
 * off the remainder, and the spendings themselves. Every screen and tool that shows the user's month
 * goes through here so no half is forgotten. `pay` and `phases` are for what-if screens; a what-if
 * passes the same spendings to both of its sides.
 * `ym` is the name of a month of the state's basis (spec 018 S-3, `ctxOf`: its settings, cards and holidays): what has
 * a date counts in the month whose period holds it, what is saved by month name stays with that name (S-4). `ctx` is
 * for a caller that has worked the basis out already.
 */
export function monthMoney(
  state: MonthState,
  ym: string,
  opt: { pay?: number; phases?: Phase[]; ctx?: MonthCtx } = {},
) {
  const ctx = opt.ctx ?? ctxOf(state)
  const spend = spendingIn(state.spendings ?? [], ym, ctx, state)
  const s = priced(state.settings, state.currencies)
  const transfer = transferAt(state.subscriptions, state.planChanges, s, ym, spend.subs, ctx)
  const income = incomeAt(state, ym, ctx)
  const phases = opt.phases ?? state.phases
  // what each 나가는 만큼 target pays for (spec 019 S-26), with the phases the distribution uses (a living item's amount is by phase)
  const plan = outgoPlan(phases === state.phases ? state : { ...state, phases }, ym, ctx, spend)
  const dist = distributionAt(
    ym,
    opt.pay ?? income.total,
    phases,
    state.targets,
    state.livingItems ?? state.living,
    state.subscriptions,
    state.planChanges,
    s,
    spend.remainder,
    spend.subs,
    state.accounts ?? [],
    state.monthAdjusts ?? [],
    ctx,
    spend.byAccount,
    {},
    plan.byTarget,
    plan.payOut.total,
    plan.payOut.sent,
    plan.payOut.living,
  )
  return { transfer, dist, spend, income }
}

export type SpendStateName = 'cancelled' | 'paid' | 'billing' | 'planned'

/** The state shown in the general tab (S-6). `today` is YYYY-MM-DD; `card` is the spending's card, for one that has no round. */
export function spendState(
  sp: Spending,
  todayYmd: string,
  s: Settings,
  off: ReadonlySet<string>,
  card?: BillCard | null,
): SpendStateName {
  if (sp.cancelled) return 'cancelled'
  const live = sp.rounds.filter((r) => r.state !== 'merged')
  if (live.length && live.every((r) => r.state === 'paid')) return 'paid'
  if (sp.payBy === 'card') {
    const bill = live[0]?.date ?? cardBillDate(sp.bought, card, s, off)
    if (todayYmd >= sp.bought && todayYmd < bill) return 'billing'
  }
  return 'planned'
}

// ---------- the money flow of a month (spec 019 S-11, S-14) ----------

/** The meaning a place of the money flow is drawn in (the kit's meaning colours, `src/components/ui/tone.ts`). */
export type FlowTone = 'living' | 'spend' | 'saving' | 'invest' | 'rest' | 'out' | 'in' | 'bal'

/**
 * A place of the money flow (spec 019 S-11), in one of three columns, in the order the money moves (S-27): 0 = the account
 * the salary comes into (`pay`, on the pay date), 1 = a target of the distribution (`target`; the remainder target too;
 * on the transfer day; or an account whose transfers leave its own balance, `account`), 2 = what leaves an account of column 1 or the pay account, each on its own date: a card's bill
 * (`card`, id `cd:<card>`, named by the card, on its bill date — its subscriptions, spendings and refills in one), the
 * subscriptions paid straight from an account (`subs`, id `sb:<account>`, on the first charge date) and a regular
 * transfer (`transfer`, on its date). Names are the screen's: a node carries ids, a target node its target's name.
 */
export interface FlowNode {
  id: string
  /** the column (S-11 up to W-19: 0, 1, 2; the map of S-32 `Flow.map`: any column, the card it hangs off + 1) */
  col: number
  /**
   * 'account' (id `ac:<account>`, column 1, rc2-11 item 3): an account whose regular transfers leave it this month while
   * no target sends it money that month — the money comes from its own balance, so its ribbons start at the account
   * itself (never at a target with nothing this month). Its amount is what leaves it that way; no ribbon from the pay
   * card; `accountId` is the account, `tone` 'bal'.
   */
  kind: 'pay' | 'target' | 'card' | 'subs' | 'transfer' | 'account' | 'income' | 'outgo'
  amount: number
  tone: FlowTone
  /** target: its id, name, kind and linked account (when that account exists) */
  targetId?: string
  name?: string
  targetKind?: AllocationKind
  accountId?: string | null
  /** target: no account where one is wanted (`unlinkedTargets`'s rule): the screen draws it dashed with '통장 고르기' */
  unlinked?: boolean
  /** subscriptions target: the month's spendings paid from the subscription account, added to its transfer (S-14) */
  addedSpend?: number
  /** the date it moves on (S-27, from the data): the pay date, the transfer day, a card's bill date, a charge, a regular transfer's date */
  date?: string
  /** subs: every day it moves on (each charge's date, in order, each once) — `date` is the first (rc2-10 item 2) */
  dates?: string[]
  /** transfer: the regular transfer */
  transferId?: string
  /** card: the card */
  cardId?: string
  /** income (S-33): 'salary', an income's id, or 'x:<id>' for money that came in once */
  incomeKey?: string
  /** outgo (S-35): the outgo card's id and kind */
  outgoId?: string
  outgoKind?: OutgoCard['kind']
  /** account on the map (S-34): the targets that send to it this month (ids, in the user's order) */
  targetIds?: string[]
  /** the map (S-32): the card it hangs off — an income card, the pay card, an account card */
  source?: string
  /** card, subs: the 나가는 만큼 target that sends its money (S-26); none = it comes from the pay account, off the left over */
  carrier?: string
  /** target: the card money it sends (the row's `along`, S-26) */
  along?: { base: number; card: number }
  /** target in the 나가는 만큼 mode: what it pays for, each part with its date (S-26, `outgoPlan`) */
  outgo?: TargetOutgo
  /**
   * target: money kept in the account the salary comes into (spec 019 S-18) — a fixed target linked to that account or
   * to none. The map draws it inside the pay card, not as a ribbon to an account.
   */
  kept?: true
  /**
   * target: nothing this month (spec 019 S-17) — its amount is 0 (no amount in the phase, a stopped account, …) and no
   * card of column 2 leaves it. The map, the box and 현황 leave it out; the box lists it under '이번 달에 없음'.
   */
  absent?: true
  /**
   * target, absent: stopped long enough ago to be left out of '이번 달에 없음' too (rc2-10 item 10) — past the month after
   * its stop (its own `stopYm` or its account's `stopFrom`), or stopped with no account any more.
   */
  gone?: true
}

/** A ribbon of the money flow: `amount` moves from one node to another (never negative). */
export interface FlowLink {
  from: string
  to: string
  amount: number
  tone: FlowTone
}

export interface Flow {
  ym: string
  nodes: FlowNode[]
  links: FlowLink[]
  /**
   * The month's totals (S-11 KPIs, S-14): `in` = what comes in (the pay), `sent` = what the targets other than the
   * remainder get, `left` = in − sent (보내고 남음), `spend` = the month's spendings off the left over (이 달 지출) that no target carries (S-23),
   * with what leaves the pay account and no target sends (`payOut`, S-31; also on its own), `rest` = left − spend = the
   * distribution's remainder (여유).
   */
  totals: { in: number; sent: number; left: number; spend: number; rest: number; payOut?: number }
  /**
   * the ratio bar's parts (S-11; rc2-10 item 3 — by label, S-25): what the targets of each label get (생활, 구독, 저축,
   * 투자, 기타), the month's spendings no target sends (지출 = `totals.spend`) and the left over (≥ 0)
   */
  parts: BarParts
  /** the month's regular transfers by date (`transfersIn`) */
  transfers: TransferOnDate[]
  /** what leaves each account and who sends it (S-26, `outgoPlan`): the cards' bills, the subscriptions paid from an account */
  plan: OutgoPlan
  /** the map the screen draws (spec 019 S-32, `flowMap`): income, allotment and outgo cards and the ribbons between them */
  map: { cards: FlowNode[]; links: FlowLink[] }
  /** the month of each outgo card (S-35, `outgoCardsAt`) */
  outgo: OutgoCardMonth[]
  /**
   * What was really paid minus what was expected, by the account it leaves (spec 020 D-3, `actualDiffs`): subscription
   * charges and rounds paid from the subscription account. The transfer sends the expected amount, so this much less
   * (more, when negative) stays in that account: the box's 남는 돈 takes it off. Accounts with no difference are left out.
   */
  actualDiff: Record<string, number>
  /** the dates of the month (`periodOf`): a date after its end is next month's (S-27 '다음 달 n일') */
  period: { start: string; end: string }
  /** the account the salary comes into (settings.payAccountId when that account exists), else null: the unnamed pay account */
  payAccountId: string | null
  transferDate: string
  payDate: string
  dist: Distribution
  income: ReturnType<typeof incomeAt>
  spend: SpendingMonth
}

/**
 * The parts of the month's ratio bar (rc2-10 item 3): one per label (spec 019 S-25 — the kind is the label, and the label
 * names the colour and the group), then the month's spendings no target sends, then the left over. In this order.
 */
export const BAR_KEYS = [
  'living',
  'subscriptions',
  'saving',
  'invest',
  'other',
  'spend',
  'rest',
] as const
export type BarKey = (typeof BAR_KEYS)[number]
export type BarParts = Record<BarKey, number>
/** The bar part of a label: 기타 is a fixed target (the remainder target is the left over's part). */
export const barKeyOf = (kind: AllocationKind): BarKey =>
  kind === 'fixed' ? 'other' : kind === 'remainder' ? 'rest' : kind
/**
 * The colour of each label (spec 019 S-1, S-25; rc2-10 item 3): 생활 living, 구독 spend, 저축 saving, 투자 invest, 기타 out
 * (보냄), 여유 rest. The label alone decides it (up to rc2-10 a fixed target took the group of its account).
 */
export const LABEL_TONE: Record<AllocationKind, FlowTone> = {
  living: 'living',
  subscriptions: 'spend',
  saving: 'saving',
  invest: 'invest',
  fixed: 'out',
  remainder: 'rest',
}
/** The tone of a target (S-1 "one colour per meaning"): its label's (`LABEL_TONE`), on the map, 현황 and the bar alike. */
export function targetTone(
  t: Pick<AllocationTarget, 'kind'> & { accountId?: string | null },
  _accounts?: readonly Pick<Account, 'id' | 'use'>[],
): FlowTone {
  return LABEL_TONE[t.kind]
}

/**
 * The money flow of month `ym` (spec 019 S-11, S-14, S-27, V-3): made only from `monthMoney` (the distribution, the
 * month's spendings and incomes, what leaves each account — `outgoPlan`) and the month's regular transfers — the screen
 * works nothing out itself. Column 0 is the pay account with what comes in; column 1 every target in the user's order (a
 * target with nothing this month too, so each stays reachable; the remainder target last of them, with the remainder —
 * negative when short, then its ribbon is empty); column 2 what leaves the accounts — each card's bill, the subscriptions
 * paid from an account, each regular transfer of the month that leaves an account of column 0 or 1 — after the node it
 * leaves, by date. Every date is the data's (S-28). `pay` is a take-home tried on the screen (never saved).
 * Totals: in = sent + spend + rest, and rest is the distribution's remainder.
 */
export function flowAt(
  state: MonthState & { accounts?: Account[] },
  ym: string,
  opt: { pay?: number; ctx?: MonthCtx } = {},
): Flow {
  const ctx = opt.ctx ?? ctxOf(state)
  const { dist, income, spend } = monthMoney(state, ym, {
    ctx,
    ...(opt.pay === undefined ? {} : { pay: opt.pay }),
  })
  const plan = outgoPlan(state, ym, ctx, spend)
  const accounts = state.accounts ?? []
  const has = (id: string | null | undefined) => !!id && accounts.some((a) => a.id === id)
  const payAccountId = has(state.settings.payAccountId) ? state.settings.payAccountId! : null
  const pay = opt.pay ?? income.total
  const transferDate = dayIn(ym, state.settings.transferDay, 'transfer', ctx).date
  const payDate = dayIn(ym, state.settings.payDay, 'pay', ctx).date
  const amountOf = (id: string) => dist.rows.find((r) => r.key === id)?.amount ?? 0
  const nodes: FlowNode[] = [
    {
      id: 'pay',
      col: 0,
      kind: 'pay',
      amount: pay,
      tone: 'in',
      accountId: payAccountId,
      date: payDate,
    },
  ]
  const links: FlowLink[] = []
  const ordered = [
    ...state.targets.filter((t) => t.kind !== 'remainder'),
    ...state.targets.filter((t) => t.kind === 'remainder'),
  ]
  for (const t of ordered) {
    const amount = t.kind === 'remainder' ? dist.remainder : amountOf(t.id)
    const tone = targetTone(t, accounts)
    const wantsAccount = needsAccount(t)
    const kept = t.kind === 'fixed' && (!has(t.accountId) || t.accountId === payAccountId)
    const along = dist.rows.find((r) => r.key === t.id)?.along
    const outgo = plan.byTarget[t.id]
    nodes.push({
      id: `t:${t.id}`,
      col: 1,
      kind: 'target',
      amount,
      tone,
      targetId: t.id,
      name: t.name,
      targetKind: t.kind,
      accountId: has(t.accountId) ? t.accountId! : null,
      unlinked: wantsAccount && !has(t.accountId),
      date: transferDate,
      ...(t.kind === 'subscriptions' && spend.subs ? { addedSpend: spend.subs } : {}),
      ...(kept ? { kept: true as const } : {}),
      ...(along ? { along } : {}),
      ...(outgo && modeOf(t) === 'outgo' && amount !== 0 ? { outgo } : {}),
    })
    links.push({ from: 'pay', to: `t:${t.id}`, amount: Math.max(0, amount), tone })
  }
  // column 2, after the node it leaves: the target that sends what leaves the account (S-26), else a target that sends it
  // money this month (not the Savings / Investment totals, whose money goes to their items; never one with nothing this
  // month — rc2-11 item 3: a stopped ₩0 target is not what funds it), else the pay account, else the account itself
  const drawnTarget = (id: string | undefined) =>
    id ? nodes.find((x) => x.id === `t:${id}` && !x.kept) : undefined
  const own: FlowNode[] = []
  const ownOf = (accountId: string) => {
    let a = own.find((x) => x.accountId === accountId)
    if (!a)
      own.push(
        (a = { id: `ac:${accountId}`, col: 1, kind: 'account', amount: 0, tone: 'bal', accountId }),
      )
    return a.id
  }
  // `back`: a transfer to the pay account, which the carrier does not send (rc2-10 item 12) — review rc2-r6 F-4 (a)
  const sourceOf = (accountId: string, back = false) => {
    // S-30: what leaves the account the salary comes into leaves the money that came in (the pay card), never a target —
    // no money goes into the account it comes from
    if (accountId === payAccountId) return 'pay'
    const carrier = drawnTarget(plan.carriers.get(accountId))
    if (carrier && !back) return carrier.id
    const n = nodes.find(
      (x) =>
        x.kind === 'target' &&
        !x.kept &&
        x.id !== carrier?.id &&
        x.accountId === accountId &&
        x.targetKind !== 'saving' &&
        x.targetKind !== 'invest' &&
        x.amount > 0,
    )
    if (n) return n.id
    return has(accountId) ? ownOf(accountId) : null
  }
  const transfers = transfersIn(state.transfers ?? [], accounts, ym, ctx)
  const next: { node: FlowNode; from: string; amount?: number }[] = []
  // a card's bill (S-27): one card, on its bill date, from the target that sends its account's outgo; else from the pay
  // account (the card money is off the left over) — only its subscriptions with nobody to send them are not drawn
  for (const b of plan.cards) {
    const money = b.spend + b.refill
    // the card's spendings and refills nobody sends come from the pay account (off the left over); a card with only
    // subscriptions comes from whoever sends them; subscriptions nobody sends are not drawn
    // S-31: a card the pay account pays brings its subscriptions too (off the left over, nobody sends them)
    const amount = money + (b.subsBy || b.accountId === payAccountId ? b.subs : 0)
    // S-30: a card paid from the account the salary comes into is paid from the pay card, never from a target
    const from =
      b.accountId === payAccountId
        ? 'pay'
        : b.carrier
          ? (drawnTarget(b.carrier)?.id ?? 'pay')
          : money
            ? 'pay'
            : b.subsBy
              ? (drawnTarget(b.subsBy)?.id ?? 'pay')
              : null
    if (!from || !amount) continue
    next.push({
      from,
      node: {
        id: `cd:${b.cardId}`,
        col: 2,
        kind: 'card',
        amount,
        tone: 'spend',
        accountId: b.accountId,
        cardId: b.cardId,
        date: b.date,
        ...(b.carrier ? { carrier: b.carrier } : {}),
      },
    })
  }
  for (const x of plan.subs) {
    const by = drawnTarget(x.carrier)
    if (!x.amount) continue
    const dates = [...new Set(x.items.map((i) => i.date))].sort()
    next.push({
      from: by?.id ?? 'pay',
      node: {
        id: `sb:${x.accountId ?? ''}`,
        col: 2,
        kind: 'subs',
        amount: x.amount,
        tone: 'spend',
        accountId: x.accountId,
        date: x.date,
        dates,
        carrier: x.carrier,
      },
    })
  }
  for (const { transfer: x, at } of transfers) {
    const from = sourceOf(
      x.fromAccountId,
      !!payAccountId && x.toAccountId === payAccountId && !plan.carriers.has(payAccountId),
    )
    if (!from) continue
    const to = accounts.find((a) => a.id === x.toAccountId)
    const tone: FlowTone = to?.use === 'invest' ? 'invest' : to?.use === 'saving' ? 'saving' : 'out'
    next.push({
      from,
      node: {
        id: `tr:${x.id}`,
        col: 2,
        kind: 'transfer',
        amount: x.amount,
        tone,
        accountId: x.toAccountId,
        transferId: x.id,
        date: at.date,
      },
    })
  }
  // the ribbons out of a target never carry more than it gets (review rc2-r6 F-4): what leaves its account beyond that —
  // a yearly subscription's whole charge on a card while the target sends its twelfth, what a transfer into the account
  // pays (rc2-11b F-1) — leaves the account's own balance, so that part of the ribbon starts at the account itself. In
  // date order: the first of them come with the target.
  const byDate = (a: { node: FlowNode }, b: { node: FlowNode }) =>
    a.node.date! < b.node.date! ? -1 : a.node.date! > b.node.date! ? 1 : 0
  const left = new Map(
    nodes.filter((n) => n.kind === 'target').map((n) => [n.id, Math.max(0, n.amount)] as const),
  )
  for (const e of [...next].sort(byDate)) {
    const room = left.get(e.from)
    const acc = room === undefined ? null : nodes.find((n) => n.id === e.from)?.accountId
    if (room === undefined || !acc) continue
    const want = Math.max(0, e.node.amount)
    const give = Math.min(want, room)
    left.set(e.from, room - give)
    if (give === want) continue
    if (give === 0) {
      e.from = ownOf(acc)
      continue
    }
    e.amount = give
    next.push({ from: ownOf(acc), node: e.node, amount: want - give })
  }
  // the accounts whose money leaves their own balance: column 1, after the targets, in the account list's order; each is
  // what leaves it that way
  const at = (n: FlowNode) => accounts.findIndex((a) => a.id === n.accountId)
  for (const a of own)
    a.amount = next
      .filter((e) => e.from === a.id)
      .reduce((sum, e) => sum + (e.amount ?? Math.max(0, e.node.amount)), 0)
  nodes.push(...own.sort((a, b) => at(a) - at(b)))
  // in the order the money moves (S-27): beside the card it leaves, by date
  const place = (id: string) => nodes.findIndex((n) => n.id === id)
  next.sort((a, b) => place(a.from) - place(b.from) || byDate(a, b))
  for (const { from, node, amount } of next) {
    if (!nodes.includes(node)) nodes.push(node)
    links.push({ from, to: node.id, amount: amount ?? Math.max(0, node.amount), tone: node.tone })
  }
  for (const n of nodes)
    if (
      n.kind === 'target' &&
      n.targetKind !== 'remainder' &&
      n.amount === 0 &&
      !links.some((l) => l.from === n.id)
    )
      n.absent = true
  // a stopped target (its own stop month, or its account's) is '이번 달에 없음' only in the month it stopped and the next,
  // and never once its account is gone (rc2-10 item 10): after that it is nowhere on the map, the box or 현황
  for (const n of nodes) {
    if (!n.absent) continue
    const t = state.targets.find((x) => x.id === n.targetId)
    if (!t) continue
    const accStop = t.accountId ? accounts.find((a) => a.id === t.accountId)?.stopFrom : null
    const stop = [t.stopYm, accStop].filter((x): x is string => !!x && ym >= x).sort()[0]
    if (stop && (ym > addYm(stop, 1) || !has(t.accountId))) n.gone = true
  }
  // 보냄: the targets but the remainder, and the regular transfers out of the pay account (S-31, rc2-13c: money sent to
  // another account, in the send colour — the bar's 기타)
  const sent =
    dist.rows.filter((r) => r.kind !== 'remainder').reduce((a, r) => a + r.amount, 0) +
    (dist.payOutSent ?? 0)
  // the bar by label (rc2-10 item 3, S-25): each target's whole amount under its label — the card money a target sends
  // (S-26) is in it — and 지출 the month's spendings no target sends (`totals.spend`)
  // 지출 also holds the subscriptions paid from the pay account that no target sends (S-31: off the left over); its
  // regular transfers out are 보냄 (above, rc2-13c)
  const spent =
    spend.remainder - (dist.alongCard ?? 0) + (dist.payOut ?? 0) - (dist.payOutSent ?? 0)
  // the living items of outgo cards on the pay account (S-35) are spending, drawn in the living colour
  const parts: BarParts = {
    living: dist.payOutLiving ?? 0,
    subscriptions: 0,
    saving: 0,
    invest: 0,
    other: dist.payOutSent ?? 0,
    spend: spent - (dist.payOutLiving ?? 0),
    rest: Math.max(0, dist.remainder),
  }
  for (const n of nodes) {
    if (n.kind !== 'target' || !n.targetKind || n.targetKind === 'remainder' || n.amount <= 0)
      continue
    parts[barKeyOf(n.targetKind)] += n.amount
  }
  // the card money a target sends is in `sent`, so 이 달 지출 is the rest of the month's spendings
  const period = periodOf(ym, ctx)
  const outgo = outgoCardsAt(state, ym, ctx, { plan, spend, dist })
  const map = flowMap(state, ym, ctx, {
    nodes,
    transfers,
    plan,
    outgo,
    income,
    payAccountId,
    payDate,
  })
  return {
    ym,
    nodes,
    links,
    transfers,
    payAccountId,
    transferDate,
    payDate,
    dist,
    income,
    spend,
    parts,
    plan,
    map,
    outgo,
    actualDiff: actualDiffs(plan, spend),
    period: { start: period.start, end: period.end },
    totals: {
      in: pay,
      sent,
      left: pay - sent,
      spend: spent,
      rest: dist.remainder,
      ...(dist.payOut ? { payOut: dist.payOut } : {}),
    },
  }
}

/** One part of an outgo card in a month (spec 019 S-35, its box): an item with its month's amount and date. */
export interface OutgoPart {
  /** the item's type; a deposit card's parts are 'transfer' (a regular transfer into its account) and 'target' (what a target or a Savings / Investment item sends it) */
  type: OutgoItemType | 'transfer' | 'target'
  id: string
  name: string
  amount: number
  /** the date it leaves (a charge, a round, a bill, a transfer); the transfer date for a living item and a target */
  date: string
}
/** An outgo card in a month (spec 019 S-35): what its items come to and the first date of them. */
export interface OutgoCardMonth {
  card: OutgoCard
  /** the account it hangs off (`outgoCardSource`; '' = the unnamed pay account) */
  source: string
  amount: number
  date: string
  parts: OutgoPart[]
}

/**
 * The month's amount of every outgo card (spec 019 S-35; the user's "그 달 들어가는 돈" for a deposit card): a regular or
 * general card adds up its items in month `ym` — a subscription as charged in the month's period (each charge, in KRW at
 * the rate), a living item its month's amount, a spending the rounds the month counts (`spendingIn`), a credit card that
 * month's bill (`OutgoPlan.cards`: its subscriptions, spendings and refills); a deposit card what goes into its account
 * that month — the regular transfers into it and what the targets and the Savings / Investment items send it. Display
 * only: the left over and the balances are the distribution's (`monthMoney`). Each won once (rc2-16b): a subscription or
 * a spending paid with a credit card that is itself an item of an outgo card (this one or another) is in that card's
 * bill, so it adds nothing of its own.
 */
export function outgoCardsAt(
  state: MonthState,
  ym: string,
  ctx: MonthCtx,
  m: { plan: OutgoPlan; spend: SpendingMonth; dist: Distribution },
): OutgoCardMonth[] {
  const cards = state.outgoCards ?? []
  if (!cards.length) return []
  const s = priced(state.settings, state.currencies)
  const period = periodOf(ym, ctx)
  const transferOn = dayIn(ym, state.settings.transferDay, 'transfer', ctx).date
  const living = state.livingItems ? livingAt(state.livingItems, state.phases, ym).rows : []
  const accounts = state.accounts ?? []
  // the credit cards whose bill an outgo card holds: what is paid with them is in that bill already
  const billed = new Set(
    cards
      .filter((c) => c.kind !== 'deposit')
      .flatMap((c) => c.items.filter((i) => i.type === 'card').map((i) => i.id))
      .filter((id) => m.plan.cards.some((b) => b.cardId === id)),
  )
  const inBill = (cardId: string | null | undefined) => !!cardId && billed.has(cardId)
  const partsOf = (c: OutgoCard): OutgoPart[] => {
    if (c.kind === 'deposit') {
      const acc = c.depositAccountId
      if (!acc) return []
      const out: OutgoPart[] = []
      for (const { transfer: x, at } of transfersIn(state.transfers ?? [], accounts, ym, ctx))
        if (x.toAccountId === acc)
          out.push({ type: 'transfer', id: x.id, name: x.name, amount: x.amount, date: at.date })
      for (const r of m.dist.rows) {
        const t = state.targets.find((x) => x.id === r.key)
        if (t && t.accountId === acc && sendsToLinked(t) && r.amount > 0)
          out.push({ type: 'target', id: t.id, name: t.name, amount: r.amount, date: transferOn })
      }
      const a = accounts.find((x) => x.id === acc)
      const sent = a ? itemSent(a, state, ym) : 0
      if (a && sent)
        out.push({ type: 'target', id: a.id, name: a.name, amount: sent, date: transferOn })
      return out
    }
    const out: OutgoPart[] = []
    for (const i of c.items) {
      if (i.type === 'subscription') {
        const sub = state.subscriptions.find((x) => x.id === i.id)
        if (!sub || inBill(sub.cardId)) continue
        for (const d of paymentDates(
          sub,
          state.planChanges,
          parseDate(period.start),
          parseDate(period.end),
        )) {
          const date = ymd(d)
          const amount = chargeKrw(planOn(sub, state.planChanges, date), s)
          if (amount) out.push({ type: 'subscription', id: sub.id, name: sub.name, amount, date })
        }
      } else if (i.type === 'living') {
        const r = living.find((x) => x.item.id === i.id)
        if (r?.amount)
          out.push({
            type: 'living',
            id: r.item.id,
            name: r.item.name,
            amount: r.amount,
            date: transferOn,
          })
      } else if (i.type === 'spending') {
        for (const o of m.spend.items)
          if (
            o.spending.id === i.id &&
            o.amount &&
            !(o.spending.payBy === 'card' && inBill(o.spending.cardId))
          )
            out.push({
              type: 'spending',
              id: o.spending.id,
              name: o.spending.name,
              amount: o.amount,
              date: o.round.date,
            })
      } else {
        const b = m.plan.cards.find((x) => x.cardId === i.id)
        const name = (state.cards ?? []).find((x) => x.id === i.id)?.name ?? ''
        const amount = b ? b.subs + b.spend + b.refill : 0
        if (b && amount) out.push({ type: 'card', id: i.id, name, amount, date: b.date })
      }
    }
    return out
  }
  return cards.map((card) => {
    const parts = partsOf(card).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    return {
      card,
      source: outgoCardSource(state, card),
      amount: parts.reduce((a, x) => a + x.amount, 0),
      date: parts[0]?.date ?? transferOn,
      parts,
    }
  })
}

/**
 * The map of 돈의 흐름 (spec 019 S-32…S-36, the user's model of 2026-12-01: "카드 자체가 3종류"), from the month's flow:
 * - income cards (S-33), column 0: each income the month counts (received, else expected; the salary, the regular incomes,
 *   money that came in once), into the pay card — the account the salary comes into, or the unnamed one (column 1), where
 *   the incomes are split and the left over stays (S-10, S-34);
 * - allotment cards (S-34): one per account the targets send to (their amounts summed; the box splits them by purpose) or
 *   that a regular transfer reaches or leaves; a regular transfer between two accounts is a ribbon from one card to the
 *   other. A target with no account is its own dashed card (the remainder target with none: that is the left over itself);
 *   an account shown by a deposit card is not an allotment card (S-36);
 * - outgo cards (S-35): each attached to its source — an income card, the pay card or an account card — with its month
 *   (`outgoCardsAt`); a card's bill and the subscriptions paid from an account that are in no outgo card are drawn as
 *   before (`cd:`, `sb:`) on the card of their account.
 * A card's column is the column of the card it hangs off + 1 (S-32); inside a column, by date (S-27). Display only.
 */
export function flowMap(
  state: MonthState,
  ym: string,
  ctx: MonthCtx,
  f: {
    nodes: FlowNode[]
    transfers: TransferOnDate[]
    plan: OutgoPlan
    outgo: OutgoCardMonth[]
    income: ReturnType<typeof incomeAt>
    payAccountId: string | null
    payDate: string
  },
): { cards: FlowNode[]; links: FlowLink[] } {
  const accounts = state.accounts ?? []
  const has = (id: string | null | undefined): id is string =>
    !!id && accounts.some((a) => a.id === id)
  const cards: FlowNode[] = []
  const links: FlowLink[] = []
  const byId = new Map<string, FlowNode>()
  const add = (n: FlowNode) => {
    cards.push(n)
    byId.set(n.id, n)
    return n
  }
  const link = (from: string, to: string, amount: number, tone: FlowTone) => {
    if (amount > 0) links.push({ from, to, amount, tone })
  }
  const pay = f.nodes.find((n) => n.id === 'pay')!
  // income cards
  for (const r of f.income.rows) {
    if (!r.used) continue
    const item = (state.incomes ?? []).find((i) => i.id === r.key)
    const date = r.key === 'salary' ? f.payDate : (r.date ?? dayOn(ym, r.day, 'none', ctx).date)
    add({
      id: `in:${r.key}`,
      col: 0,
      kind: 'income',
      amount: r.used,
      tone: 'in',
      incomeKey: r.key,
      ...(r.name ? { name: r.name } : {}),
      date,
      accountId:
        r.key === 'salary' ? f.payAccountId : has(item?.accountId) ? item!.accountId! : null,
    })
  }
  for (const x of f.income.extras)
    if (x.amount)
      add({
        id: `in:x:${x.id}`,
        col: 0,
        kind: 'income',
        amount: x.amount,
        tone: 'in',
        incomeKey: `x:${x.id}`,
        name: x.name,
        date: x.date,
        accountId: null,
      })
  // the pay card: the account the salary comes into (수입통장), one of the allotment cards (rc2-15b: no hub before them);
  // its amount is what stays in it — set below, once the targets' money is known
  const payCard = add({ ...pay, col: 1 })
  // the pay card is the account the salary comes into: its account card is the pay card
  const cardOfAccount = (id: string) => (id === f.payAccountId ? 'pay' : `ac:${id}`)
  // the source card of an outgo card: its account's card, else its income card, else the pay card
  const outgoFrom = (c: OutgoCard) =>
    c.sourceAccountId && has(c.sourceAccountId)
      ? cardOfAccount(c.sourceAccountId)
      : c.sourceIncome && byId.has(`in:${c.sourceIncome}`)
        ? `in:${c.sourceIncome}`
        : 'pay'
  // an outgo card on an income card is drawn once, from that income card (rc2-15c, review rc2-r10 F-2): its money (off
  // the left over in the calc, S-35) is not also in the pay card, and that income feeds the allotment cards with the rest
  const onIncome = new Map<string, number>()
  for (const m of f.outgo) {
    const from = outgoFrom(m.card)
    if (from.startsWith('in:')) onIncome.set(from, (onIncome.get(from) ?? 0) + m.amount)
  }
  const incomeOut = [...onIncome.values()].reduce((a, x) => a + x, 0)
  // the incomes are split together (S-10): every allotment card is fed by the income cards in proportion to what each
  // has left once its own outgo cards are paid
  const incomes = cards.filter((c) => c.kind === 'income')
  const availOf = (c: FlowNode) => Math.max(0, c.amount - (onIncome.get(c.id) ?? 0))
  const inSum = incomes.reduce((a, c) => a + availOf(c), 0)
  const fromIncomes = (to: string, amount: number, tone: FlowTone) => {
    if (amount <= 0 || inSum <= 0) return
    for (const c of incomes) link(c.id, to, (amount * availOf(c)) / inSum, tone)
  }
  const deposits = new Set(
    (state.outgoCards ?? [])
      .filter((c) => c.kind === 'deposit' && has(c.depositAccountId))
      .map((c) => c.depositAccountId!),
  )
  const allot = (id: string) => {
    const key = cardOfAccount(id)
    const have = byId.get(key)
    if (have) return have
    const acc = accounts.find((a) => a.id === id)
    return add({
      id: key,
      col: 2,
      kind: 'account',
      amount: 0,
      tone: acc?.use === 'invest' ? 'invest' : acc?.use === 'saving' ? 'saving' : 'bal',
      accountId: id,
      targetIds: [],
    })
  }
  // the targets: summed by account (S-34)
  for (const n of f.nodes) {
    if (n.kind !== 'target' || n.absent) continue
    // the 여유 전부 target with an account keeps its account card also when the left over is 0 or short (it stays reachable)
    if (
      n.amount <= 0 &&
      !(n.targetKind === 'remainder' && has(n.accountId) && !deposits.has(n.accountId))
    )
      continue
    // a Savings / Investment total sends to its items' accounts (`groupAt`), whatever account it names
    if (n.targetKind === 'saving' || n.targetKind === 'invest') {
      const g = groupAt(
        n.targetKind,
        accounts,
        state.phases,
        state.targets,
        state.settings,
        ym,
        state.monthAdjusts ?? [],
      )
      const gt = state.targets.filter((t) => t.kind === n.targetKind)
      const covers = (a: Account) =>
        (gt.find((t) => t.accountId === a.id) ?? g.target)?.id === n.targetId
      for (const r of g.rows) {
        if (
          !covers(r.account) ||
          r.amount <= 0 ||
          deposits.has(r.account.id) ||
          r.account.id === f.payAccountId
        )
          continue
        const a = allot(r.account.id)
        a.amount += r.amount
        if (!a.targetIds!.includes(n.targetId!)) a.targetIds!.push(n.targetId!)
        a.date = n.date
      }
      continue
    }
    if (!has(n.accountId)) {
      if (n.targetKind === 'remainder') continue // the left over itself: it stays in the pay card
      add({ ...n, col: 1, unlinked: true })
      fromIncomes(n.id, n.amount, n.tone)
      continue
    }
    if (deposits.has(n.accountId) || n.accountId === f.payAccountId) continue
    const a = allot(n.accountId)
    a.amount += Math.max(0, n.amount)
    a.targetIds!.push(n.targetId!)
    a.date = n.date
  }
  for (const c of cards)
    if ((c.kind === 'account' || c.kind === 'target') && c.amount > 0)
      fromIncomes(c.id, c.amount, c.tone)
  // what stays in the pay card: what came in less what the targets send to the other cards (the left over, and what
  // leaves the pay account itself — S-31, its outgo cards, the card money off the left over)
  payCard.amount = Math.max(
    0,
    pay.amount -
      incomeOut -
      cards
        .filter((c) => c.kind === 'account' || c.kind === 'target')
        .reduce((a, c) => a + Math.max(0, c.amount), 0),
  )
  fromIncomes('pay', payCard.amount, 'in')
  // the regular transfers: a ribbon from one account card to the other (into a deposit card's account: inside that card)
  for (const { transfer: x, at } of f.transfers) {
    if (deposits.has(x.toAccountId)) continue
    const from = cardOfAccount(x.fromAccountId)
    if (from !== 'pay') allot(x.fromAccountId)
    if (x.toAccountId === f.payAccountId) {
      // back into the pay card (to its left): a card of its own beside the account it leaves, as up to W-19
      add({
        id: `tr:${x.id}`,
        col: 2,
        kind: 'transfer',
        amount: x.amount,
        tone: 'out',
        accountId: x.toAccountId,
        transferId: x.id,
        date: at.date,
        source: from,
      })
      link(from, `tr:${x.id}`, x.amount, 'out')
      continue
    }
    const to = allot(x.toAccountId)
    to.amount += x.amount
    to.date ??= at.date
    to.source ??= from
    link(from, to.id, x.amount, to.tone)
  }
  // the outgo cards, each on the card it hangs off (S-35)
  const inOutgo = (type: OutgoItemType, id: string) =>
    (state.outgoCards ?? []).some(
      (c) => c.kind !== 'deposit' && c.items.some((i) => i.type === type && i.id === id),
    )
  for (const m of f.outgo) {
    const c = m.card
    const from = outgoFrom(c)
    if (from.startsWith('ac:')) allot(c.sourceAccountId!)
    const tone: FlowTone = c.kind === 'deposit' ? 'saving' : 'spend'
    add({
      id: `oc:${c.id}`,
      col: 2,
      kind: 'outgo',
      amount: m.amount,
      tone,
      outgoId: c.id,
      outgoKind: c.kind,
      name: c.name,
      date: m.date,
      accountId: c.kind === 'deposit' ? (c.depositAccountId ?? null) : null,
      source: from,
    })
    link(from, `oc:${c.id}`, m.amount, tone)
  }
  // a card's bill and the subscriptions paid from an account that are in no outgo card: as before, on their account's card
  for (const b of f.plan.cards) {
    if (inOutgo('card', b.cardId)) continue
    // the bill's spendings and subscriptions that are items of an outgo card are drawn there, not here too: each won
    // once (rc2-16c, review rc2-r12 F-1, as `sb:` below)
    const amount = b.items
      .filter(
        (i) => !(i.kind === 'sub' ? inOutgo('subscription', i.id) : inOutgo('spending', i.id)),
      )
      .reduce((a, i) => a + i.amount, 0)
    if (!amount || deposits.has(b.accountId)) continue
    const from = cardOfAccount(b.accountId)
    if (from !== 'pay') allot(b.accountId)
    add({
      id: `cd:${b.cardId}`,
      col: 2,
      kind: 'card',
      amount,
      tone: 'spend',
      accountId: b.accountId,
      cardId: b.cardId,
      date: b.date,
      source: from,
    })
    link(from, `cd:${b.cardId}`, amount, 'spend')
  }
  for (const x of f.plan.subs) {
    const items = x.items.filter((i) => !inOutgo('subscription', i.id))
    const amount = items.reduce((a, i) => a + i.amount, 0)
    if (!amount) continue
    const from = x.accountId && has(x.accountId) ? cardOfAccount(x.accountId) : 'pay'
    if (from !== 'pay') allot(x.accountId!)
    const dates = [...new Set(items.map((i) => i.date))].sort()
    add({
      id: `sb:${x.accountId ?? ''}`,
      col: 2,
      kind: 'subs',
      amount,
      tone: 'spend',
      accountId: x.accountId,
      date: dates[0],
      dates,
      source: from,
    })
    link(from, `sb:${x.accountId ?? ''}`, amount, 'spend')
  }
  // an account card nothing comes into this month (only its own money goes out): its amount is what leaves it, as up to
  // W-19 (rc2-11 item 3, '잔액에서')
  for (const c of cards)
    if (c.kind === 'account' && !links.some((l) => l.to === c.id))
      c.amount = links.filter((l) => l.from === c.id).reduce((a, l) => a + l.amount, 0)
  // the columns: the card it hangs off + 1 (the ribbons into a card; a card with none — an account with only money of its
  // own going out — sits in the allotment column), a few passes so a chain of transfers moves along
  const colOf = new Map<string, number>(cards.map((c) => [c.id, c.kind === 'income' ? 0 : 1]))
  for (let pass = 0; pass < 8; pass++) {
    let moved = false
    for (const c of cards) {
      if (c.kind === 'income') continue
      const ins = links.filter((l) => l.to === c.id).map((l) => (colOf.get(l.from) ?? 0) + 1)
      const src = c.source && byId.has(c.source) ? (colOf.get(c.source) ?? 0) + 1 : 1
      const want = Math.min(8, Math.max(src, ...ins))
      if (want !== colOf.get(c.id)) {
        colOf.set(c.id, want)
        moved = true
      }
    }
    if (!moved) break
  }
  for (const c of cards) c.col = colOf.get(c.id)!
  const byDate = (a: FlowNode, b: FlowNode) =>
    a.col - b.col ||
    ((a.date ?? '') < (b.date ?? '') ? -1 : (a.date ?? '') > (b.date ?? '') ? 1 : 0)
  return { cards: [...cards].sort(byDate), links }
}

/**
 * What the map of 돈의 흐름 draws of a month's flow (spec 019 S-17, S-18): every node but the targets that are absent
 * (nothing this month) or kept (money that stays in the pay account), and the ribbons between the nodes drawn. `kept` are
 * the kept targets with money this month (drawn inside the pay card), `absent` the targets with nothing ('이번 달에 없음').
 */
export function drawnOf(f: Pick<Flow, 'nodes' | 'links'>): {
  nodes: FlowNode[]
  links: FlowLink[]
  kept: FlowNode[]
  absent: FlowNode[]
} {
  const nodes = f.nodes.filter((n) => !n.absent && !n.kept)
  const ids = new Set(nodes.map((n) => n.id))
  return {
    nodes,
    links: f.links.filter((l) => ids.has(l.from) && ids.has(l.to)),
    kept: f.nodes.filter((n) => n.kept && !n.absent),
    absent: f.nodes.filter((n) => n.absent && !n.gone),
  }
}

/** The remainder split by ratio: every item but the last is rounded to 10,000; the last takes what is left. */
export function splitRemainder(
  remainder: number,
  split: RemainderSplit[],
): (RemainderSplit & { amount: number })[] {
  const total = Math.max(remainder, 0)
  let left = total
  return split.map((x, i) => {
    const amount = i === split.length - 1 ? left : Math.round((total * x.ratio) / 10_000) * 10_000
    left -= amount
    return { ...x, amount }
  })
}

// ---------- format ----------
// Plain numbers only. Amounts with a unit (원, 만, ₩ …) are in src/lib/format.ts, which follows the screen language.
export const num = (n: number) => Math.round(n).toLocaleString('ko-KR')
export const usd = (n: number) =>
  '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const ymLabel = (ym: string) => `${ym.slice(0, 4)}.${ym.slice(5, 7)}`
export const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`

// ---------- maturity (spec 013 S-15, rc.2) ----------
/** How many months from `from` to `to` (YYYY-MM each; negative when `to` is earlier). */
export const monthsBetween = (from: string, to: string) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7))

export interface Maturity {
  /** the maturity month */
  ym: string
  /** the months paid in before it: `from` up to the month before `ym` */
  months: number
}
// "N개월" / "N months" and "YYYY-MM까지" / "until YYYY-MM" (the Hangul as escapes: the screen-code check reads this file)
const TERM_MONTHS = /^(\d{1,4})\s*(?:\uAC1C\uC6D4|months?)$/i
const TERM_UNTIL = /^(\d{4})-(0[1-9]|1[0-2])\s*\uAE4C\uC9C0$/
const TERM_UNTIL_EN = /^until\s+(\d{4})-(0[1-9]|1[0-2])$/i

/**
 * The maturity of a Savings item (S-15): its free-text `term` read as "N개월" (N months after `from`) or
 * "YYYY-MM까지" (that month), and only with a `from` month. Anything else is not read (null): the term stays
 * free text, nothing is refused.
 */
export function maturityOf(a: Pick<Account, 'term' | 'from'>): Maturity | null {
  const term = (a.term ?? '').trim()
  if (!a.from || !term) return null
  const n = TERM_MONTHS.exec(term)
  if (n) {
    const months = Number(n[1])
    return months > 0 ? { ym: addYm(a.from, months), months } : null
  }
  const u = TERM_UNTIL.exec(term) ?? TERM_UNTIL_EN.exec(term)
  if (!u) return null
  const ym = `${u[1]}-${u[2]}`
  const months = monthsBetween(a.from, ym)
  return months >= 0 ? { ym, months } : null
}

export interface MaturityAmount {
  amount: number
  /** true = the projected balance from the last balance record; false = what the plan sends from `from` on */
  projected: boolean
}
/**
 * What a Savings item holds at maturity, before tax and without interest (S-15): with a balance record, the projected
 * balance after the last transfer before the maturity month (`projectAccount`); without one, what the pay split sends
 * it from `from` up to that month (its monthly amount × the months, with its phase amounts, stop month and adjustments).
 */
export function maturityAmount(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  m: Maturity,
): MaturityAmount {
  const last = addYm(m.ym, -1)
  if (lastBalance(st.balances, acc.id))
    return { amount: projectAccount(acc, st, off, last, 1)?.[0]?.end ?? 0, projected: true }
  let amount = 0
  // the whole account list: an amount-split month adjustment is spread over all of the month's items (review rc2-2 F-1)
  const all = st.accounts.some((a) => a.id === acc.id)
    ? st
    : { ...st, accounts: [...st.accounts, acc] }
  for (let ym = acc.from ?? m.ym; ym < m.ym; ym = addYm(ym, 1)) amount += itemSent(acc, all, ym)
  return { amount, projected: false }
}

/**
 * The maturity cards of 대기 중인 변경 (S-15, the goal card's shape): a Savings item whose maturity month is this month
 * or past and which still sends (no stop month), unless `handled` says the user chose to keep sending for that maturity.
 * 멈추기 writes `stopFrom` = the next transfer month, as a goal card does.
 */
export function maturityAlerts(
  st: AccountState,
  todayYmd: string,
  off: ReadonlySet<string>,
  handled: (accountId: string, ym: string) => boolean = () => false,
): GoalAlert[] {
  // this month by the basis; the maturity month is a name (the item's start month + its term) and is compared as one
  const now = ymOfDate(todayYmd, ctxOf(st, off))
  const out: GoalAlert[] = []
  for (const a of st.accounts) {
    if (a.use !== 'saving' || a.stopFrom) continue
    const m = maturityOf(a)
    if (!m || m.ym > now || handled(a.id, m.ym)) continue
    out.push({
      account: a,
      month: m.ym,
      stopFrom: nextTransferYm(todayYmd, st.settings, st.off ?? off, st.cards),
    })
  }
  return out
}
