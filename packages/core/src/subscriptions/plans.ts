import { CALENDAR, ymOfDate, type MonthCtx } from '../calendar/month-context.ts'
import type { PlanChange, Priced, Subscription } from '../data/types.ts'
import { monthlyKrw, rateOf } from './fx.ts'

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
