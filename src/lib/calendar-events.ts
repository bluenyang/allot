// What the month calendar shows (spec 007 S-11): our own dates, handed to FullCalendar as events.
// Monthly dates after the weekend/holiday shift (the three fixed ones and the user's own), subscription payments, scheduled plan changes and
// the holidays of the sets that are on. Month-only events (PlanEvent.when = YYYY-MM, a range) are not
// put on the grid: putting them on the 1st would claim a date they do not have. The agenda lists them
// apart, for every month of their range (`inMonth` in event-when.ts; spec 013 S-18).
import { addYm, billingDayOf, monthCtx, monthDates, monthDay, parseDate, shiftOf, transfersIn, upcomingPayments, upcomingSpendRounds, ymd, ymOf, ymOfDate, DAY } from './calc'
import { enabledSets, holidaysIn } from './holidays'
import { fmtMoney } from './display'
import { pricedSettings, store, subName } from './store'
import type { HolidaySet } from '../data/types'
import { t, type MessageKey } from '../i18n'
import { roundSuffix } from './labels'
import { holidayName } from './holiday-names'
import { scheduleItemsIn } from './schedule-items'

/** 'in' and 'out': the user's own monthly dates (spec 013 S-22), by the way the money goes. */
export type CalKind = 'pay' | 'transfer' | 'billing' | 'in' | 'out' | 'move' | 'sub' | 'spend' | 'change' | 'holiday'
// 'move': a regular transfer between two accounts (spec 019 S-8)
/** `name` and `krw` are set for subscription payments, spending rounds and regular transfers (the agenda shows the amount apart from the name); `name` also for an own date. */
export interface CalEvent { date: string; title: string; kind: CalKind; name?: string; krw?: number }

export const kindLabel = (kind: CalKind) => t((kind === 'in' || kind === 'out' ? `schedule.kind.${kind}` : `calendar.kind.${kind}`) as MessageKey)

/** Holidays of the given sets (those that are on), between two YYYY-MM-DD dates (inclusive). */
export const holidaysBetween = (sets: HolidaySet[], from: string, to: string) => holidaysIn(enabledSets(sets), from, to)

/** Only the holidays, for the settings preview: from inclusive, to exclusive. */
export function holidayEvents(sets: HolidaySet[], from: string, to: string): CalEvent[] {
  const last = ymd(new Date(parseDate(to).getTime() - DAY))
  return holidaysBetween(sets, from, last).map((h) => ({ date: h.date, title: holidayName(h.name), kind: 'holiday' }))
}

/**
 * Every event between from (inclusive) and to (exclusive), YYYY-MM-DD. The calendar's cells are dates: the monthly dates
 * are worked out for each calendar month (`monthDates`), not for the months of the user's month basis (spec 018 S-3) —
 * the same dates come out either way, each one once.
 */
export function calendarEvents(from: string, to: string): CalEvent[] {
  const last = ymd(new Date(parseDate(to).getTime() - DAY))
  // A monthly date moves at most SHIFT_LIMIT (31) days, so it can come from up to two months away
  // (Jan 31 → Mar 3; review 1 R3, review 2 F1), and its move needs the holidays one month further:
  // compute those months, then keep the range.
  const firstYm = addYm(ymOf(parseDate(from)), -2)
  const lastYm = addYm(ymOf(parseDate(last)), 2)
  const wide = holidaysBetween(store.holidaySets, `${addYm(firstYm, -1)}-01`, ymd(new Date(parseDate(`${addYm(lastYm, 2)}-01`).getTime() - DAY)))
  const off = new Set(wide.map((h) => h.date))
  const out: CalEvent[] = wide.filter((h) => h.date >= from && h.date <= last).map((h) => ({ date: h.date, title: holidayName(h.name), kind: 'holiday' }))

  const moved = (x: { shifted: string | null; unresolved?: true }) =>
    x.unresolved ? ` (${t('calendar.noBizDay')})` : x.shifted === 'before' ? ` (${t('calendar.before')})` : x.shifted === 'after' ? ` (${t('calendar.after')})` : ''
  for (let ym = firstYm; ym <= lastYm; ym = addYm(ym, 1)) {
    const d = monthDates(ym, store.settings, off)
    for (const [kind, x] of [['pay', d.pay], ['transfer', d.transfer]] as const) {
      if (x.date >= from && x.date <= last) out.push({ date: x.date, title: kindLabel(kind) + moved(x), kind })
    }
    // a card bill is each card's own (rc2-10 item 1, spec 019 S-28): its billing day (its own, else the settings'), moved by
    // the billing rule, named by the card; no card, no card bill on the calendar
    for (const card of store.cards) {
      const x = monthDay(ym, billingDayOf(card, store.settings), shiftOf(store.settings, 'billing'), off)
      if (x.date >= from && x.date <= last) out.push({ date: x.date, title: t('calendar.billingOf', { name: card.name }) + moved(x), kind: 'billing', name: card.name })
    }
    // The user's own dates, each moved by its own rule (spec 013 S-22, spec 018 S-1): the title is the name, the kind says in or out.
    for (const { item, at } of scheduleItemsIn(store.schedules, ym, off)) {
      if (at.date >= from && at.date <= last) out.push({ date: at.date, title: item.name + moved(at), kind: item.direction, name: item.name })
    }
  }

  // Regular transfers between two accounts (spec 019 S-8): a transfer belongs to a month of the user's basis (its from and
  // stop months are names), so the months of the basis around the range are walked, each giving each transfer once.
  const ctx = monthCtx(store.settings, store.cards, off)
  const accName = (id: string) => store.accounts.find((a) => a.id === id)?.name ?? ''
  for (let ym = addYm(ymOfDate(from, ctx), -1); ym <= addYm(ymOfDate(last, ctx), 1); ym = addYm(ym, 1)) {
    for (const { transfer: x, at } of transfersIn(store.transfers, store.accounts, ym, ctx)) {
      if (at.date < from || at.date > last) continue
      const name = `${x.name} (${accName(x.fromAccountId)} → ${accName(x.toAccountId)})`
      out.push({ date: at.date, title: `${name}${moved(at)} ${fmtMoney(x.amount)}`, kind: 'move', name, krw: x.amount })
    }
  }

  const start = parseDate(from)
  const days = Math.round((parseDate(to).getTime() - start.getTime()) / DAY) - 1
  for (const p of upcomingPayments(store.subscriptions, store.planChanges, pricedSettings(), start, days)) {
    out.push({ date: ymd(p.date), title: `${p.sub.name} ${fmtMoney(p.krw)}`, kind: 'sub', name: p.sub.name, krw: p.krw })
  }
  // A round still to pay of a one-off spending, with its name and "n/N회" (spec 011 S-8).
  for (const d of upcomingSpendRounds(store.spendings, start, days)) {
    const name = `${d.spending.name} ${roundSuffix(d.spending, d.round)}`.trim()
    out.push({ date: ymd(d.date), title: `${name} ${fmtMoney(d.krw)}`, kind: 'spend', name, krw: d.krw })
  }
  for (const c of store.planChanges) {
    if (c.effective && c.effective >= from && c.effective <= last) out.push({ date: c.effective, title: t('calendar.changeOf', { name: subName(c.subId) }), kind: 'change' })
  }
  const order: CalKind[] = ['holiday', 'pay', 'transfer', 'billing', 'in', 'out', 'move', 'change', 'sub', 'spend']
  return out.sort((a, b) => (a.date === b.date ? order.indexOf(a.kind) - order.indexOf(b.kind) : a.date < b.date ? -1 : 1))
}
