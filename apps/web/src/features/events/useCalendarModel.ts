import { parseDate, ymd } from '@allot/core/calc'
import { inMonth } from '@allot/core/event-when'
import { moneyFlow } from '@allot/core/money-flow'
import { computed, ref, watch, type Ref } from 'vue'

import type { CalChip } from '../../components/ui/CalendarGrid.vue'
import type { Tone } from '../../components/ui/tone'
import { lang, t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { monthLong, monthShort, weekdayShort } from '../../lib/format'
import { homeFigures } from '../../lib/home'
import { store } from '../../lib/store'
import { calendarEvents, calTone, kindLabel, type CalEvent, type CalTone } from './calendar'
import { stateText, v } from './labels'

export const toneOf = (c: CalTone): Tone | 'ink' =>
  c === 'in' ? 'in' : c === 'send' ? 'out' : c === 'spend' ? 'spend' : 'ink'
export const amountOf = (e: CalEvent) => (e.krw === undefined ? undefined : fmtMoney(e.krw))
const chipName = (e: CalEvent) =>
  e.kind === 'pay' || e.kind === 'transfer' ? kindLabel(e.kind) : (e.name ?? e.title)
export const leadOf = (date: string) => `${Number(date.slice(8))} ${weekdayShort(parseDate(date))}`
export const subOf = (e: CalEvent) =>
  [
    e.kind === 'holiday' ? '' : kindLabel(e.kind),
    e.state ? stateText(e.state) : '',
    e.expected !== undefined && e.expected !== e.krw
      ? v('expectedWas', { amount: fmtMoney(e.expected) })
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
export const dayText = (date: string) =>
  lang.value === 'en'
    ? `${monthShort(Number(date.slice(5, 7)))} ${Number(date.slice(8))}`
    : v('dayLabel', { month: Number(date.slice(5, 7)), day: Number(date.slice(8)) })

/** The month calendar's data for the 일정 screen: the grid's days and events, the chosen day, the month list and totals. */
export function useCalendarModel(ym: Ref<string>, today: string, nowYm: string) {
  const monthNum = computed(() => Number(ym.value.slice(5, 7)))
  const monthName = computed(() => monthLong(monthNum.value))
  /** The dates the grid shows: from the Sunday on or before the 1st to the Saturday on or after the last day. */
  const range = computed(() => {
    const first = parseDate(`${ym.value}-01`)
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay())
    const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0)
    const end = new Date(
      lastDay.getFullYear(),
      lastDay.getMonth(),
      lastDay.getDate() + (6 - lastDay.getDay()) + 1,
    )
    return { from: ymd(start), to: ymd(end) }
  })
  const events = computed(() => calendarEvents(range.value.from, range.value.to, today))
  const monthEvents = computed(() => events.value.filter((e) => e.date.slice(0, 7) === ym.value))
  const holidays = computed(() =>
    Object.fromEntries(
      events.value.filter((e) => e.kind === 'holiday').map((e) => [e.date, e.title]),
    ),
  )
  const chips = computed(() => {
    const out: Record<string, CalChip[]> = {}
    events.value.forEach((e, i) => {
      if (e.kind === 'holiday') return
      ;(out[e.date] ??= []).push({
        key: `${i}`,
        name: chipName(e),
        amount: amountOf(e),
        tone: calTone(e.kind),
        dashed: e.state === 'due',
      })
    })
    return out
  })
  const legend = computed(() =>
    (['in', 'send', 'spend', 'plan'] as const).map((tone) => ({
      tone,
      label: v(`legend.${tone}`),
    })),
  )
  const weekdays = computed(() => v('weekdays').split(','))

  const firstOf = (m: string) => (today.slice(0, 7) === m ? today : `${m}-01`)
  const selected = ref(firstOf(ym.value))
  watch(ym, (m) => {
    if (selected.value.slice(0, 7) !== m) selected.value = firstOf(m)
  })
  // a day of the month before or after, pressed in the grid: that month is shown
  watch(selected, (d) => {
    if (d.slice(0, 7) !== ym.value) ym.value = d.slice(0, 7)
  })
  const dayEvents = computed(() => events.value.filter((e) => e.date === selected.value))

  const plans = computed(() => store.events.filter((e) => inMonth(e.when, ym.value)))
  const subTotal = computed(() =>
    monthEvents.value.reduce((n, e) => n + (e.kind === 'sub' ? (e.krw ?? 0) : 0), 0),
  )
  const subsLabel = computed(() =>
    ym.value === nowYm
      ? t('timeline.subsThisMonth')
      : t('timeline.subsOfMonth', {
          month: lang.value === 'en' ? monthName.value : monthNum.value,
        }),
  )
  const agendaTitle = computed(() =>
    t('timeline.agendaTitle', { month: lang.value === 'en' ? monthName.value : monthNum.value }),
  )

  // the month's totals (현황's four numbers: 들어옴 − 보냄 − 빠짐 = 여유)
  const fig = computed(() => homeFigures(moneyFlow(store, ym.value).money))
  const totals = computed(() => [
    { k: v('in'), v: fmtMoney(fig.value.in), c: 'text-income-ink' },
    { k: v('send'), v: fmtMoney(fig.value.send), c: 'text-send-ink' },
    { k: v('out'), v: fmtMoney(fig.value.out), c: 'text-spend-ink' },
    {
      k: v('rest'),
      v: fmtMoney(fig.value.rest),
      c: fig.value.rest < 0 ? 'text-warn-ink' : 'text-rest-ink',
    },
  ])

  return {
    monthName,
    events,
    monthEvents,
    holidays,
    chips,
    legend,
    weekdays,
    selected,
    dayEvents,
    plans,
    subTotal,
    subsLabel,
    agendaTitle,
    totals,
  }
}
export type CalendarModel = ReturnType<typeof useCalendarModel>
