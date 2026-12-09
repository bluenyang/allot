import { DAY, addMonths, dayPlus, parseDate, ymd } from '../calendar/dates.ts'
import type { Cycle, PlanChange, Priced, Subscription } from '../data/types.ts'
import { chargeKrw } from './fx.ts'
import { planOn } from './plans.ts'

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
