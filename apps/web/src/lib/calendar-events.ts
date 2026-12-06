// What the month calendar shows (spec 007 S-11; spec 022 R-7: the 일정 screen's month grid, CalendarGrid): our own dates.
// Monthly dates after the weekend/holiday shift (the three fixed ones and the user's own), the incomes with what came in,
// the split with what the month sends, subscription payments and spending rounds with their actual amounts, scheduled plan
// changes, what starts or stops sending, and the holidays of the sets that are on. Month-only events (PlanEvent.when =
// YYYY-MM, a range) are not put on the grid: putting them on the 1st would claim a date they do not have. The agenda lists
// them apart, for every month of their range (`inMonth` in event-when.ts; spec 013 S-18).
import {
  actualFor,
  addYm,
  billingDayOf,
  groupOf,
  incomeAt,
  liveRounds,
  monthCtx,
  monthDates,
  monthDatesIn,
  monthDay,
  monthMoney,
  parseDate,
  roundActual,
  shiftOf,
  transfersIn,
  upcomingPayments,
  ymd,
  ymOf,
  ymOfDate,
  DAY,
} from '@allot/core/calc'
import type { HolidaySet } from '@allot/core/data/types'
import { enabledSets, holidaysIn } from '@allot/core/holidays'
import { scheduleItemsIn } from '@allot/core/schedule-items'

import { t, type MessageKey } from '../i18n'
import { wonCell, type CsvCell } from './csv'
import { fmtMoney } from './display'
import { holidayName } from './holiday-names'
import { homeFigures } from './home'
import { roundSuffix } from './labels'
import { pricedSettings, store, subName } from './store'

/** 'in' and 'out': the user's own monthly dates (spec 013 S-22), by the way the money goes. */
export type CalKind =
  | 'pay'
  | 'income'
  | 'extra'
  | 'transfer'
  | 'billing'
  | 'in'
  | 'out'
  | 'move'
  | 'sub'
  | 'spend'
  | 'change'
  | 'plan'
  | 'holiday'
// 'move': a regular transfer between two accounts (spec 019 S-8)
// spec 022 R-7 (일정): 'income' a regular income on its day, 'extra' money that came in once, 'plan' a phase, a target or a
// Savings / Investment item that starts or stops sending (on the transfer date of its month: the split is when it applies)
/**
 * The state of an event's amount (spec 022 R-7): an income 'expected' or 'received' (something written down for it that
 * month; `krw` is then what came in); a charge or a round 'expected', 'actual' (an actual amount written down: `krw` is it),
 * 'paid' (a round marked paid) or 'due' (its day has passed and nothing is written down); a plan 'starts' or 'stops'.
 */
export type CalState = 'expected' | 'received' | 'actual' | 'paid' | 'due' | 'starts' | 'stops'
/** What an event belongs to, so a screen can open its editor or its page. */
export interface CalRef {
  list:
    | 'salary'
    | 'incomes'
    | 'incomeExtras'
    | 'transfers'
    | 'schedules'
    | 'subscriptions'
    | 'spendings'
    | 'planChanges'
    | 'phases'
    | 'targets'
    | 'accounts'
    | 'cards'
    | 'split'
  id: string
}
/**
 * `name` and `krw` are set for every event with an amount (the agenda shows the amount apart from the name); `name` also for
 * an own date. `expected` is the planned amount when `krw` is what came in or was paid instead; `ym` the month (of the user's
 * month basis) the amount belongs to.
 */
export interface CalEvent {
  date: string
  title: string
  kind: CalKind
  name?: string
  krw?: number
  expected?: number
  state?: CalState
  ym?: string
  ref?: CalRef
}

export const kindLabel = (kind: CalKind) =>
  t(
    (kind === 'in' || kind === 'out'
      ? `schedule.kind.${kind}`
      : `calendar.kind.${kind}`) as MessageKey,
  )

/** The design's four meanings of a day's event (들어옴 · 보냄 · 빠짐 · 계획); a holiday has none. */
export type CalTone = 'in' | 'send' | 'spend' | 'plan' | 'none'
const TONE: Record<CalKind, CalTone> = {
  pay: 'in',
  income: 'in',
  extra: 'in',
  in: 'in',
  transfer: 'send',
  move: 'send',
  billing: 'spend',
  sub: 'spend',
  spend: 'spend',
  out: 'spend',
  change: 'plan',
  plan: 'plan',
  holiday: 'none',
}
export const calTone = (kind: CalKind): CalTone => TONE[kind]

/** Holidays of the given sets (those that are on), between two YYYY-MM-DD dates (inclusive). */
export const holidaysBetween = (sets: HolidaySet[], from: string, to: string) =>
  holidaysIn(enabledSets(sets), from, to)

/** Only the holidays, for the settings preview: from inclusive, to exclusive. */
export function holidayEvents(sets: HolidaySet[], from: string, to: string): CalEvent[] {
  const last = ymd(new Date(parseDate(to).getTime() - DAY))
  return holidaysBetween(sets, from, last).map((h) => ({
    date: h.date,
    title: holidayName(h.name),
    kind: 'holiday',
  }))
}

/**
 * Every event between from (inclusive) and to (exclusive), YYYY-MM-DD. The calendar's cells are dates: the monthly dates
 * are worked out for each calendar month (`monthDates`), not for the months of the user's month basis (spec 018 S-3) —
 * the same dates come out either way, each one once. What has an amount carries the month of the basis it counts in.
 * `today` (YYYY-MM-DD) marks a charge or a round whose day has passed with nothing written down as 'due'.
 */
export function calendarEvents(from: string, to: string, today?: string): CalEvent[] {
  const last = ymd(new Date(parseDate(to).getTime() - DAY))
  // A monthly date moves at most SHIFT_LIMIT (31) days, so it can come from up to two months away
  // (Jan 31 → Mar 3; review 1 R3, review 2 F1), and its move needs the holidays one month further:
  // compute those months, then keep the range.
  const firstYm = addYm(ymOf(parseDate(from)), -2)
  const lastYm = addYm(ymOf(parseDate(last)), 2)
  const wide = holidaysBetween(
    store.holidaySets,
    `${addYm(firstYm, -1)}-01`,
    ymd(new Date(parseDate(`${addYm(lastYm, 2)}-01`).getTime() - DAY)),
  )
  const off = new Set(wide.map((h) => h.date))
  const out: CalEvent[] = wide
    .filter((h) => h.date >= from && h.date <= last)
    .map((h) => ({ date: h.date, title: holidayName(h.name), kind: 'holiday' }))
  const ctx = monthCtx(store.settings, store.cards, off)
  const state = { ...store, off }
  // a month's incomes, worked out once per month name asked for
  const incomes = new Map<string, ReturnType<typeof incomeAt>>()
  const incomeOf = (name: string) => {
    let x = incomes.get(name)
    if (!x) incomes.set(name, (x = incomeAt(state, name, ctx)))
    return x
  }
  const incomeFields = (
    line: { expected: number; received: number | null } | undefined,
    fallback = 0,
  ): Pick<CalEvent, 'krw' | 'expected' | 'state'> =>
    !line
      ? { krw: fallback, state: 'expected' }
      : line.received === null
        ? { krw: line.expected, state: 'expected' }
        : { krw: line.received, expected: line.expected, state: 'received' }

  const moved = (x: { shifted: string | null; unresolved?: true }) =>
    x.unresolved
      ? ` (${t('calendar.noBizDay')})`
      : x.shifted === 'before'
        ? ` (${t('calendar.before')})`
        : x.shifted === 'after'
          ? ` (${t('calendar.after')})`
          : ''
  for (let ym = firstYm; ym <= lastYm; ym = addYm(ym, 1)) {
    const d = monthDates(ym, store.settings, off)
    // the salary with what came in for it that month, else its expected amount (spec 022 R-7)
    if (d.pay.date >= from && d.pay.date <= last) {
      const name = ymOfDate(d.pay.date, ctx)
      const line = incomeOf(name).rows.find((r) => r.key === 'salary')
      out.push({
        date: d.pay.date,
        title: kindLabel('pay') + moved(d.pay),
        kind: 'pay',
        ...incomeFields(line),
        ym: name,
        ref: { list: 'salary', id: 'salary' },
      })
    }
    // the split (분배) with what the month sends: 현황's 보냄 (`homeFigures` of `monthMoney`), the same number (spec 022 R-7)
    if (d.transfer.date >= from && d.transfer.date <= last) {
      const name = ymOfDate(d.transfer.date, ctx)
      const send = homeFigures(monthMoney(state, name, { ctx })).send
      out.push({
        date: d.transfer.date,
        title: kindLabel('transfer') + moved(d.transfer),
        kind: 'transfer',
        krw: send,
        ym: name,
        ref: { list: 'split', id: name },
      })
    }
    // the regular incomes on their day (an income has no weekend rule), each with what came in for it in its month
    for (const i of store.incomes ?? []) {
      if (i.cycle === 'yearly' && i.month !== Number(ym.slice(5))) continue
      const at = monthDay(ym, i.day, 'none', off)
      if (at.date < from || at.date > last) continue
      const name = ymOfDate(at.date, ctx)
      const line = incomeOf(name).rows.find((r) => r.key === i.id)
      out.push({
        date: at.date,
        title: i.name,
        kind: 'income',
        name: i.name,
        ...incomeFields(line, i.amount),
        ym: name,
        ref: { list: 'incomes', id: i.id },
      })
    }
    // a card bill is each card's own (rc2-10 item 1, spec 019 S-28): its billing day (its own, else the settings'), moved by
    // the billing rule, named by the card; no card, no card bill on the calendar
    for (const card of store.cards) {
      const x = monthDay(
        ym,
        billingDayOf(card, store.settings),
        shiftOf(store.settings, 'billing'),
        off,
      )
      if (x.date >= from && x.date <= last)
        out.push({
          date: x.date,
          title: t('calendar.billingOf', { name: card.name }) + moved(x),
          kind: 'billing',
          name: card.name,
          ref: { list: 'cards', id: card.id },
        })
    }
    // The user's own dates, each moved by its own rule (spec 013 S-22, spec 018 S-1): the title is the name, the kind says in or out.
    for (const { item, at } of scheduleItemsIn(store.schedules, ym, off)) {
      if (at.date >= from && at.date <= last)
        out.push({
          date: at.date,
          title: item.name + moved(at),
          kind: item.direction,
          name: item.name,
          ref: { list: 'schedules', id: item.id },
        })
    }
  }

  // Regular transfers between two accounts (spec 019 S-8): a transfer belongs to a month of the user's basis (its from and
  // stop months are names), so the months of the basis around the range are walked, each giving each transfer once.
  const accName = (id: string) => store.accounts.find((a) => a.id === id)?.name ?? ''
  for (
    let ym = addYm(ymOfDate(from, ctx), -1);
    ym <= addYm(ymOfDate(last, ctx), 1);
    ym = addYm(ym, 1)
  ) {
    for (const { transfer: x, at } of transfersIn(store.transfers, store.accounts, ym, ctx)) {
      if (at.date < from || at.date > last) continue
      const name = `${x.name} (${accName(x.fromAccountId)} → ${accName(x.toAccountId)})`
      out.push({
        date: at.date,
        title: `${name}${moved(at)} ${fmtMoney(x.amount)}`,
        kind: 'move',
        name,
        krw: x.amount,
        ym,
        ref: { list: 'transfers', id: x.id },
      })
    }
    // spec 022 R-7: what starts or stops sending in this month of the basis, on its transfer date (the split applies it):
    // a phase's first month, a target's first and stop month, a Savings / Investment item's first and stop month
    const tr = monthDatesIn(ym, store.settings, ctx).transfer.date
    if (tr < from || tr > last) continue
    const plan = (title: string, st: 'starts' | 'stops', ref: CalRef) =>
      out.push({ date: tr, title, kind: 'plan', name: title, state: st, ym, ref })
    for (const p of store.phases)
      if (p.from === ym)
        plan(t('calendar.phaseFrom', { name: p.name || p.label }), 'starts', {
          list: 'phases',
          id: p.id,
        })
    for (const x of store.targets) {
      if (x.fromYm === ym)
        plan(t('calendar.sendFrom', { name: x.name }), 'starts', { list: 'targets', id: x.id })
      if (x.stopYm === ym)
        plan(t('calendar.sendStop', { name: x.name }), 'stops', { list: 'targets', id: x.id })
    }
    for (const a of store.accounts) {
      if (!groupOf(a)) continue
      if (a.from === ym)
        plan(t('calendar.sendFrom', { name: a.name }), 'starts', { list: 'accounts', id: a.id })
      if (a.stopFrom === ym)
        plan(t('calendar.sendStop', { name: a.name }), 'stops', { list: 'accounts', id: a.id })
    }
  }
  // money that came in once, on its day
  for (const x of store.incomeExtras ?? []) {
    if (x.date >= from && x.date <= last)
      out.push({
        date: x.date,
        title: x.name,
        kind: 'extra',
        name: x.name,
        krw: x.amount,
        state: 'received',
        ym: ymOfDate(x.date, ctx),
        ref: { list: 'incomeExtras', id: x.id },
      })
  }

  const start = parseDate(from)
  const days = Math.round((parseDate(to).getTime() - start.getTime()) / DAY) - 1
  // a charge with its actual amount when one is written down for its month (spec 020 D-1: one per subscription and month;
  // with two charges in a month the actual is the month's and shows on its first one), else 'due' once its day has passed
  const seen = new Set<string>()
  for (const p of upcomingPayments(
    store.subscriptions,
    store.planChanges,
    pricedSettings(),
    start,
    days,
  )) {
    const date = ymd(p.date)
    const name = ymOfDate(date, ctx)
    const key = `${p.sub.id}|${name}`
    const a = seen.has(key)
      ? undefined
      : actualFor(store.actuals, { subject: 'sub', subId: p.sub.id, ym: name })
    seen.add(key)
    const money: Pick<CalEvent, 'krw' | 'expected' | 'state'> = a
      ? { krw: a.amount, expected: p.krw, state: 'actual' }
      : { krw: p.krw, state: today && date < today ? 'due' : 'expected' }
    out.push({
      date,
      title: `${p.sub.name} ${fmtMoney(p.krw)}`,
      kind: 'sub',
      name: p.sub.name,
      ...money,
      ym: name,
      ref: { list: 'subscriptions', id: p.sub.id },
    })
  }
  // A round of a one-off spending, with its name and "n/N회" (spec 011 S-8): one still to pay, and (spec 022 R-7) one marked
  // paid or with its actual amount written down — the calendar of a past month shows what was paid.
  for (const { spending, round } of liveRounds(store.spendings ?? [])) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(round.date) || round.date < from || round.date > last) continue
    const name = `${spending.name} ${roundSuffix(spending, round)}`.trim()
    const a = roundActual(store.actuals, spending, round)
    const st: CalState = a
      ? 'actual'
      : round.state === 'paid'
        ? 'paid'
        : today && round.date < today
          ? 'due'
          : 'expected'
    out.push({
      date: round.date,
      title: `${name} ${fmtMoney(round.amount)}`,
      kind: 'spend',
      name,
      krw: a ? a.amount : round.amount,
      ...(a ? { expected: round.amount } : {}),
      state: st,
      ref: { list: 'spendings', id: spending.id },
    })
  }
  for (const c of store.planChanges) {
    if (c.effective && c.effective >= from && c.effective <= last)
      out.push({
        date: c.effective,
        title: t('calendar.changeOf', { name: subName(c.subId) }),
        kind: 'change',
        ref: { list: 'planChanges', id: c.subId },
      })
  }
  const order: CalKind[] = [
    'holiday',
    'pay',
    'income',
    'extra',
    'transfer',
    'billing',
    'in',
    'out',
    'move',
    'plan',
    'change',
    'sub',
    'spend',
  ]
  return out.sort((a, b) =>
    a.date === b.date ? order.indexOf(a.kind) - order.indexOf(b.kind) : a.date < b.date ? -1 : 1,
  )
}

/** One CSV row per event (spec 022 R-7, 일정 CSV): date, kind, name, amount (whole won, empty without one), expected, state. */
export function calendarCsvRows(
  head: {
    date: string
    kind: string
    name: string
    amount: string
    expected: string
    state: string
  },
  events: readonly CalEvent[],
  label: { kind: (k: CalKind) => string; state: (s: CalState) => string },
): CsvCell[][] {
  return [
    [head.date, head.kind, head.name, head.amount, head.expected, head.state],
    ...events.map((e) => [
      e.date,
      label.kind(e.kind),
      e.name ?? e.title,
      e.krw === undefined ? '' : wonCell(e.krw),
      e.expected === undefined ? '' : wonCell(e.expected),
      e.state ? label.state(e.state) : '',
    ]),
  ]
}
