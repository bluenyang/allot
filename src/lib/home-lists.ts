// 현황 (0.1.10 UI rebuild of spec 019 S-13, S-14): the lists the screen shows that the old page worked out inline — the
// payments due from today (subscription charges and spending rounds, by date), the six months of the subscription
// monthly sum, what a scheduled plan change does to that sum, and which to-dos the info box lists. Pure: the store,
// the clock and the month basis come in as arguments; the money is monthMoney's and upcomingPayments'.
import type { PlanChange, Priced, Spending, SpendingRound, Subscription } from '../data/types'
import { DAY, monthMoney, parseDate, upcomingPayments, upcomingSpendRounds, ymd, ymRange, type MonthState } from './calc'
import type { CalEvent, CalKind } from './calendar-events'

/** One payment due: a subscription's charge or a spending's round. */
export type DuePay =
  | { kind: 'sub'; key: string; date: Date; sub: Subscription; krw: number; dday: number }
  | { kind: 'round'; key: string; date: Date; spending: Spending; round: SpendingRound; krw: number; dday: number }

/** What is due from `from` over `days` days: the charges and the rounds still to pay, the soonest first (spec 011 S-8). */
export function duePays(subs: Subscription[], changes: PlanChange[], s: Priced, spendings: Spending[], from: Date, days: number): DuePay[] {
  const a: DuePay[] = upcomingPayments(subs, changes, s, from, days).map((p) => ({ kind: 'sub', key: p.sub.id + p.date.getTime(), date: p.date, sub: p.sub, krw: p.krw, dday: p.dday }))
  const b: DuePay[] = upcomingSpendRounds(spendings, from, days).map((d) => ({ kind: 'round', key: `${d.spending.id}-${d.round.no}`, date: d.date, spending: d.spending, round: d.round, krw: d.krw, dday: d.dday }))
  // a stable sort keeps the charges before the rounds of the same day, as the old list did
  return [...a, ...b].sort((x, y) => x.date.getTime() - y.date.getTime())
}

/** The subscription monthly sum (monthly charges + yearly ones per month) of `n` months from `ym`, with the plan changes. */
export function subsTrend(st: MonthState, ym: string, n = 6): { ym: string; v: number }[] {
  return ymRange(ym, n).map((m) => {
    const x = monthMoney(st, m).transfer
    return { ym: m, v: x.monthlySum + x.yearlyMonthly }
  })
}

/**
 * What the plan change `id` does to the subscription monthly sum of the month `m` it takes effect in (that month with it,
 * less the same month without it). Only the monthly sums are compared; the spendings are the same on both sides.
 */
export function planChangeDelta(st: MonthState, id: string, m: string): number {
  const before = monthMoney({ ...st, planChanges: st.planChanges.filter((c) => c.id !== id) }, m).transfer
  const after = monthMoney(st, m).transfer
  return (after.monthlySum + after.yearlyMonthly) - (before.monthlySum + before.yearlyMonthly)
}

export type TodoKey = 'salary' | 'ai' | 'checks' | 'short'
/**
 * The info box's to-dos, in order: the salary not written yet (a month up to this one), AI proposals waiting, open check
 * items, and a left over below zero.
 */
export function homeTodos(x: { salaryWaiting: boolean; ym: string; thisYm: string; proposals: number; openChecks: number; short: boolean }): TodoKey[] {
  const out: TodoKey[] = []
  if (x.salaryWaiting && x.ym <= x.thisYm) out.push('salary')
  if (x.proposals > 0) out.push('ai')
  if (x.openChecks > 0) out.push('checks')
  if (x.short) out.push('short')
  return out
}

/** One line of 현황's 다가오는 7일 (spec 023 R-4, D-5): a payment due (with its DuePay) or a calendar event. */
export interface NextDay {
  key: string
  /** YYYY-MM-DD */
  date: string
  kind: CalKind
  name: string
  krw?: number
  pay?: DuePay
  ev?: CalEvent
}

/**
 * 다가오는 7일 (spec 023 R-4, D-5; Q-2): the payments due (subscription charges and spending rounds, `duePays`) and the
 * calendar's dated events (the pay, the split, card bills, plan changes, what starts or stops, the user's own dates —
 * `calendarEvents`; its charges and rounds are the payments', holidays are left out) from `today` for `days` days, by date
 * (a day's payments first). With none in the window: the nearest one after it, alone (`nearest`). Month-only plan events
 * have no day and are not put on one, as the calendar does.
 */
export function nextDays(pays: readonly DuePay[], events: readonly CalEvent[], today: string, days = 7): { rows: NextDay[]; nearest: boolean } {
  const end = ymd(new Date(parseDate(today).getTime() + days * DAY))
  const a: NextDay[] = pays.map((p) => ({ key: `p:${p.key}`, date: ymd(p.date), kind: p.kind === 'sub' ? 'sub' : 'spend', name: p.kind === 'sub' ? p.sub.name : p.spending.name, krw: p.krw, pay: p }))
  const b: NextDay[] = events.filter((e) => e.kind !== 'sub' && e.kind !== 'spend' && e.kind !== 'holiday')
    .map((e, i) => ({ key: `e:${e.kind}:${e.date}:${i}`, date: e.date, kind: e.kind, name: e.name ?? e.title, krw: e.krw, ev: e }))
  const all = [...a, ...b].filter((x) => x.date >= today).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
  const rows = all.filter((x) => x.date < end)
  if (rows.length) return { rows, nearest: false }
  return all.length ? { rows: [all[0]!], nearest: true } : { rows: [], nearest: false }
}
