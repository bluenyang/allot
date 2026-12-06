<script setup lang="ts">
import { parseDate, ymd, ymOf } from '@allot/core/calc'
import type {
  AccountTransfer,
  Debt,
  EventState,
  IncomeExtra,
  IncomeItem,
  PlanEvent,
  ScheduleItem,
} from '@allot/core/data/types'
import { inMonth, whenShort, whenYears } from '@allot/core/event-when'
import { moneyFlow } from '@allot/core/money-flow'
// 일정 (spec 010 S-9; spec 022 R-4: the design's 일정 board). The head: the name, a line, the month, CSV and 일정 추가.
// Three views as tabs, as the screen before (master Timeline.vue): 달력, 타임라인 (the month plans) and 부채.
// 달력: the month grid (kit CalendarGrid; the events of calendar-events.ts — what comes in with what was received, the
// split with what the month sends, charges and rounds with their actual amounts, own dates, card bills, regular
// transfers, plan changes, what starts or stops sending, holidays) with the legend; under it the whole month's list as
// before (the month plans first, past days faint, this month's subscription sum at the foot). The aside: the chosen day's
// list (a line opens what it belongs to) and the month's totals (현황's four numbers). On a phone the grid shows dots, the
// chosen day's list follows the grid, and the totals are left out (the design's phone board).
// 일정 추가 opens one dialog that asks the kind first, then that kind's own editor (AddDialog): no new schema.
// The grid is the calendar month (spec 018 S-3: the calendar's cells are dates); the totals are the month of the user's
// month basis with the same name.
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AddDialog, { type AddKind } from '../components/events/AddDialog.vue'
import DebtEditor from '../components/events/DebtEditor.vue'
import EventEditor from '../components/events/EventEditor.vue'
import ScheduleItemEditor from '../components/events/ScheduleItemEditor.vue'
import TransferEditor from '../components/flow/TransferEditor.vue'
import ExtraIncomeEditor from '../components/income/ExtraIncomeEditor.vue'
import IncomeEditor from '../components/income/IncomeEditor.vue'
import SalaryEditor from '../components/income/SalaryEditor.vue'
import Button from '../components/ui/Button.vue'
import CalendarGrid, { type CalChip } from '../components/ui/CalendarGrid.vue'
import Dropdown from '../components/ui/Dropdown.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import LedgerRow from '../components/ui/LedgerRow.vue'
import MonthPicker from '../components/ui/MonthPicker.vue'
import PageHead from '../components/ui/PageHead.vue'
import Switch from '../components/ui/Switch.vue'
import Tabs from '../components/ui/Tabs.vue'
import type { Tone } from '../components/ui/tone'
import { lang, t, type MessageKey } from '../i18n'
import {
  calendarCsvRows,
  calendarEvents,
  calTone,
  kindLabel,
  type CalEvent,
  type CalState,
  type CalTone,
} from '../lib/calendar-events'
import { downloadCsv } from '../lib/csv'
import { fmtMoney } from '../lib/display'
import { monthLong, monthShort, weekdayShort } from '../lib/format'
import { homeFigures } from '../lib/home'
import { debtMethodLabel, eventKindLabel, rateText } from '../lib/labels'
import { localToday } from '../lib/now'
import { saveItem, store } from '../lib/store'

const router = useRouter()
const v = (k: string, vars?: Record<string, string | number>) =>
  t(`timeline.v.${k}` as MessageKey, vars ?? {})
const today = ymd(localToday())
// The grid is always the calendar month, whatever the month basis is (spec 018 S-3: 일정's calendar runs from the 1st to
// the last day): its cells are dates, and so are the month list and the totals beside it. It opens on the calendar month
// that holds today and moves on its own, apart from the month the other screens look at.
const nowYm = ymOf(localToday())
const ym = ref(nowYm)
const monthNum = computed(() => Number(ym.value.slice(5, 7)))
const monthName = computed(() => monthLong(monthNum.value))

// ---------- tabs ----------
type TabId = 'cal' | 'timeline' | 'debt'
const tab = ref<TabId>('cal')
const tabs = computed(() => [
  { id: 'cal' as TabId, label: t('timeline.tabCal') },
  {
    id: 'timeline' as TabId,
    label: t('timeline.tabTimeline'),
    count: store.events.length || undefined,
  },
  { id: 'debt' as TabId, label: t('timeline.tabDebt'), count: store.debts.length || undefined },
])

// ---------- the grid's days and events ----------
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
const toneOf = (c: CalTone): Tone | 'ink' =>
  c === 'in' ? 'in' : c === 'send' ? 'out' : c === 'spend' ? 'spend' : 'ink'
const chipName = (e: CalEvent) =>
  e.kind === 'pay' || e.kind === 'transfer' ? kindLabel(e.kind) : (e.name ?? e.title)
const amountOf = (e: CalEvent) => (e.krw === undefined ? undefined : fmtMoney(e.krw))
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
const dayText = (date: string) =>
  lang.value === 'en'
    ? `${monthShort(Number(date.slice(5, 7)))} ${Number(date.slice(8))}`
    : v('dayLabel', { month: Number(date.slice(5, 7)), day: Number(date.slice(8)) })

// ---------- the chosen day ----------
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
const stateText = (s: CalState) => v(`st.${s}`)
const subOf = (e: CalEvent) =>
  [
    e.kind === 'holiday' ? '' : kindLabel(e.kind),
    e.state ? stateText(e.state) : '',
    e.expected !== undefined && e.expected !== e.krw
      ? v('expectedWas', { amount: fmtMoney(e.expected) })
      : '',
  ]
    .filter(Boolean)
    .join(' · ')

// ---------- the whole month (as before: the month plans first, past days faint, the subscription sum) ----------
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
const leadOf = (date: string) => `${Number(date.slice(8))} ${weekdayShort(parseDate(date))}`

// ---------- the month's totals (현황's four numbers: 들어옴 − 보냄 − 빠짐 = 여유) ----------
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

// ---------- 타임라인 (month plans, master Timeline.vue) ----------
const crossYear = (when: string) => /^\d{4}-\d{2}~\d{4}-\d{2}$/.test(when)
const whenMonth = (when: string) => {
  if (crossYear(when)) return whenShort(when)
  const m = when.slice(5).split('~')
  return t('timeline.monthOf', {
    m: (lang.value === 'en' ? m.map((x) => monthShort(Number(x))) : m).join('~'),
  })
}
const planKinds = computed(() => [...new Set(store.events.map((e) => e.kind as string))])
const kindFilter = ref('')
const kindOpts = computed(() => [
  ['', t('timeline.allCategories')] as const,
  ...planKinds.value.map((k) => [k, eventKindLabel(k)] as const),
])
const hideDone = ref(false)
const filtered = computed(() =>
  store.events.filter(
    (e) =>
      (!kindFilter.value || e.kind === kindFilter.value) && (!hideDone.value || e.state !== 'done'),
  ),
)
const years = computed(() => {
  const map = new Map<string, PlanEvent[]>()
  // an event shows under every year its range covers (spec 013 S-18), in the order the years first appear
  for (const e of filtered.value)
    for (const y of whenYears(e.when)) map.set(y, [...(map.get(y) ?? []), e])
  return [...map.entries()]
})
const isFiltered = computed(() => !!kindFilter.value || hideDone.value)
const NEXT: Record<EventState, EventState> = { todo: 'doing', doing: 'done', done: 'todo' }
const stateLabel = (s: EventState) => t(`timeline.state.${s}`)
const stateAria = (s: EventState) =>
  t('timeline.stateAria', { state: stateLabel(s), next: stateLabel(NEXT[s]) })
const cycle = (e: PlanEvent) => saveItem('events', { ...e, state: NEXT[e.state] }).catch(() => {})

// ---------- 부채 ----------
const firstLine = (s: string) => s.split('\n')[0] ?? ''
const debtSub = (d: Debt) =>
  [rateText(d.rate), d.method && debtMethodLabel(d.method), firstLine(d.plan)]
    .filter(Boolean)
    .join(' · ')

// ---------- editors ----------
// undefined = closed, null = a new one
const evEd = ref<PlanEvent | null | undefined>(undefined)
const debtEd = ref<Debt | null | undefined>(undefined)
const siEd = ref<ScheduleItem | null | undefined>(undefined)
const incEd = ref<IncomeItem | null | undefined>(undefined)
const exEd = ref<IncomeExtra | null | undefined>(undefined)
const trEd = ref<AccountTransfer | null | undefined>(undefined)
const salaryOpen = ref(false)
const adding = ref(false)
const find = <T extends { id: string }>(list: readonly T[], id: string) =>
  list.find((x) => x.id === id)
/** A line of the chosen day or the month list opens what it belongs to: its editor here, else its page. */
function open(e: CalEvent) {
  const r = e.ref
  if (!r) return
  switch (r.list) {
    case 'salary':
      salaryOpen.value = true
      break
    case 'incomes':
      incEd.value = find(store.incomes, r.id) ?? undefined
      break
    case 'incomeExtras':
      exEd.value = find(store.incomeExtras, r.id) ?? undefined
      break
    case 'transfers':
      trEd.value = find(store.transfers, r.id) ?? undefined
      break
    case 'schedules':
      siEd.value = find(store.schedules, r.id) ?? undefined
      break
    case 'subscriptions':
    case 'planChanges':
      router.push('/spend/subs')
      break
    case 'spendings':
      router.push('/spend/general')
      break
    case 'cards':
      router.push({ path: '/flow', query: { tab: 'accounts' } })
      break
    case 'accounts':
      router.push(find(store.accounts, r.id)?.use === 'invest' ? '/invest' : '/saving')
      break
    default:
      router.push({ path: '/flow', query: { ym: e.ym ?? ym.value } })
  }
}
const canOpen = (e: CalEvent) => !!e.ref
function pick(kind: AddKind) {
  adding.value = false
  switch (kind) {
    case 'extra':
      exEd.value = null
      break
    case 'income':
      incEd.value = null
      break
    case 'transfer':
      trEd.value = null
      break
    case 'split':
      router.push({ path: '/flow', query: { ym: ym.value } })
      break
    case 'spend':
      router.push({ path: '/spend/general', query: { add: '' } })
      break
    case 'sub':
      router.push({ path: '/spend/subs', query: { add: '' } })
      break
    case 'schedule':
      siEd.value = null
      break
    case 'plan':
      evEd.value = null
      break
    case 'debt':
      debtEd.value = null
      break
  }
}

// ---------- CSV ----------
function exportCsv() {
  const H = (k: string) => v(`csvHead.${k}`)
  const rows = calendarCsvRows(
    {
      date: H('date'),
      kind: H('kind'),
      name: H('name'),
      amount: H('amount'),
      expected: H('expected'),
      state: H('state'),
    },
    monthEvents.value,
    { kind: kindLabel, state: stateText },
  )
  for (const p of plans.value)
    rows.push([p.when, v('planKind'), p.title, '', '', stateLabel(p.state)])
  downloadCsv(`allot-events-${ym.value}.csv`, rows)
}
</script>

<template>
  <main
    class="mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="events"
  >
    <PageHead
      :title="t('timeline.title')"
      :desc="v('desc', { month: monthName })"
      :csv="{ label: v('csv', { month: monthName }), testid: 'events-csv' }"
      :add="{ label: v('add'), icon: 'plus', testid: 'events-add' }"
      @csv="exportCsv"
      @add="adding = true"
    >
      <template #month
        ><MonthPicker
          v-model="ym"
          :now="nowYm"
      /></template>
    </PageHead>
    <Tabs
      v-model="tab"
      :items="tabs"
      :label="t('timeline.tabsLabel')"
    />

    <div
      v-if="tab === 'cal'"
      class="flex flex-wrap items-start gap-5 max-[760px]:gap-4 [&:has(>_.fpanel)]:grid [&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)] [&:has(>_.paside)]:grid [&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)]"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          :aria-label="v('calLabel', { month: monthName })"
          data-testid="events-cal"
        >
          <CalendarGrid
            v-model:selected="selected"
            :ym="ym"
            :events="chips"
            :holidays="holidays"
            :today="today"
            :weekdays="weekdays"
            :label="t('timeline.calendarLabel')"
            :day-label="dayText"
            :more="(n: number) => v('more', { n })"
            :count="(n: number) => v('count', { n })"
            :legend="legend"
            :help="t('timeline.calNote')"
          />
        </section>

        <!-- the chosen day on a phone, right under the grid (the design's phone board) -->
        <section
          class="scard evday hidden min-w-0 flex-col flex-col! gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:flex! max-[760px]:p-3"
          data-testid="events-day-phone"
        >
          <h2 class="m-0 m-0! text-15 text-16! font-bold">
            {{ dayText(selected) }}
          </h2>
          <p
            v-if="!dayEvents.length"
            class="m-0 text-12 text-ink-3"
          >
            {{ v('dayEmpty') }}
          </p>
          <LedgerRow
            v-for="(e, i) in dayEvents"
            :key="i"
            :name="e.name ?? e.title"
            :sub="subOf(e)"
            :amount="amountOf(e)"
            :tone="toneOf(calTone(e.kind))"
            :pick="canOpen(e)"
            :label="v('open', { name: e.name ?? e.title })"
            @pick="open(e)"
          />
        </section>

        <section
          class="scard evday flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          :aria-label="agendaTitle"
          data-testid="events-agenda"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 class="m-0 text-15 font-bold">{{ agendaTitle }}</h2>
            <span class="text-12 text-ink-3 tabular-nums">{{
              t('timeline.agendaCount', { n: monthEvents.length + plans.length })
            }}</span>
          </div>
          <template v-if="plans.length">
            <div
              class="flex items-center justify-between gap-2 px-0 py-1.5 text-12 font-semibold text-ink-3"
              aria-hidden="true"
            >
              {{ t('timeline.agendaPlans') }}
            </div>
            <div
              data-testid="evrow"
              class="flex items-center gap-2.5 border-t border-t-line"
              v-for="p in plans"
              :key="p.id"
              :class="['evrow', { 'opacity-60': p.state === 'done' }]"
              data-kind="plan"
            >
              <LedgerRow
                :lead="t('timeline.planWhole')"
                :name="p.title"
                :sub="stateLabel(p.state)"
                :chip="{ text: eventKindLabel(p.kind) }"
                pick
                :label="t('common.editLabel', { name: p.title })"
                @pick="evEd = p"
              />
            </div>
          </template>
          <div
            data-testid="evrow"
            class="flex items-center gap-2.5 border-t border-t-line"
            v-for="(e, i) in monthEvents"
            :key="i"
            :class="['evrow', { 'opacity-60': e.date < today }]"
            :data-kind="e.kind"
          >
            <LedgerRow
              :lead="leadOf(e.date)"
              :name="e.name ?? e.title"
              :sub="subOf(e)"
              :chip="e.kind === 'holiday' ? { text: kindLabel('holiday') } : undefined"
              :amount="amountOf(e)"
              :tone="toneOf(calTone(e.kind))"
              :pick="canOpen(e)"
              :label="v('open', { name: e.name ?? e.title })"
              @pick="open(e)"
            />
          </div>
          <p
            v-if="!monthEvents.length && !plans.length"
            class="m-0 text-12 text-ink-3"
          >
            {{ t('timeline.agendaEmpty') }}
          </p>
          <div
            class="flex items-center justify-between gap-2 border-t border-t-line pt-2.5 text-13"
          >
            <span class="text-ink-3">{{ subsLabel }}</span
            ><b class="tabular-nums">{{ fmtMoney(subTotal) }}</b>
          </div>
        </section>
      </div>

      <aside
        class="paside flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="dayText(selected)"
      >
        <section
          class="scard evday flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:hidden! max-[760px]:p-3"
          data-testid="events-day"
        >
          <h2 class="m-0 m-0! text-15 text-17! font-bold">
            {{ dayText(selected) }}
          </h2>
          <p
            v-if="!dayEvents.length"
            class="m-0 text-12 text-ink-3"
          >
            {{ v('dayEmpty') }}
          </p>
          <LedgerRow
            v-for="(e, i) in dayEvents"
            :key="i"
            :name="e.name ?? e.title"
            :sub="subOf(e)"
            :amount="amountOf(e)"
            :tone="toneOf(calTone(e.kind))"
            :pick="canOpen(e)"
            :label="v('open', { name: e.name ?? e.title })"
            @pick="open(e)"
          />
          <Button
            sm
            icon="plus"
            class="mt-1.5! self-start!"
            @click="adding = true"
            >{{ v('dayAdd') }}</Button
          >
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:hidden! max-[760px]:p-3"
          data-testid="events-totals"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 class="m-0 text-15 font-bold">{{ v('totals', { month: monthName }) }}</h2>
            <span class="text-12 text-ink-3">{{ v('totalsHint') }}</span>
          </div>
          <dl
            class="m-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 rounded-[10px] p-0 text-13 [background:none]"
          >
            <template
              v-for="r in totals"
              :key="r.k"
              ><dt class="text-ink-3">{{ r.k }}</dt>
              <dd
                :class="r.c"
                class="m-0 text-right font-bold wrap-anywhere tabular-nums"
              >
                {{ r.v }}
              </dd></template
            >
          </dl>
        </section>
      </aside>
    </div>

    <section
      v-else-if="tab === 'timeline'"
      class="scard evday flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="events-timeline"
    >
      <div class="flex flex-wrap items-center gap-2.5">
        <Dropdown
          v-model="kindFilter"
          :options="kindOpts"
          :title="t('timeline.category')"
          data-testid="ev-filter"
        />
        <Switch
          v-model="hideDone"
          :label="t('timeline.hideDone')"
        />
        <span
          class="text-12 text-ink-3"
          aria-hidden="true"
          >{{ t('timeline.hideDone') }}</span
        >
        <span class="ml-auto text-12 text-ink-3 tabular-nums">{{
          t('timeline.count', { n: filtered.length })
        }}</span
        ><HelpButton :text="t('timeline.lede')" />
        <Button
          sm
          icon="plus"
          data-testid="event-add"
          @click="evEd = null"
          >{{ t('timeline.addEvent') }}</Button
        >
      </div>
      <template
        v-for="[y, list] in years"
        :key="y"
      >
        <h3 class="mx-0 mt-1.5 mb-0 px-0 pt-2 pb-0.5 text-13 font-bold text-ink-3 tabular-nums">
          {{ y }}
        </h3>
        <div
          data-testid="evrow"
          v-for="e in list"
          :key="e.id"
          class="evrow flex items-center gap-2.5 border-t border-t-line"
          :data-id="e.id"
        >
          <LedgerRow
            :lead="whenMonth(e.when)"
            :name="e.title"
            :chip="{ text: eventKindLabel(e.kind) }"
            pick
            :label="t('common.editLabel', { name: e.title })"
            @pick="evEd = e"
          />
          <button
            class="inline-flex min-h-8 flex-none cursor-pointer items-center rounded-full border border-line bg-card px-3 py-0 text-12 font-semibold text-ink-2 hover:border-line-2"
            type="button"
            :class="[e.state]"
            :aria-label="stateAria(e.state)"
            @click="cycle(e)"
          >
            {{ stateLabel(e.state) }}
          </button>
        </div>
      </template>
      <EmptyState
        v-if="!years.length"
        :title="isFiltered ? t('timeline.emptyFiltered') : t('timeline.empty')"
        :hint="isFiltered ? t('timeline.emptyFilteredHint') : undefined"
      />
    </section>

    <section
      v-else
      class="scard evday flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="events-debts"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">{{ t('timeline.tabDebt') }}</h2>
        <Button
          sm
          icon="plus"
          data-testid="debt-add"
          @click="debtEd = null"
          >{{ t('timeline.addDebt') }}</Button
        >
      </div>
      <LedgerRow
        v-for="d in store.debts"
        :key="d.id"
        :name="d.name"
        :sub="debtSub(d) || undefined"
        :amount="fmtMoney(d.principal)"
        tone="ink"
        pick
        :label="t('common.editLabel', { name: d.name })"
        @pick="debtEd = d"
      />
      <EmptyState
        v-if="!store.debts.length"
        :title="t('timeline.noDebts')"
      />
    </section>

    <AddDialog
      v-if="adding"
      :date-text="dayText(selected)"
      @close="adding = false"
      @pick="pick"
    />
    <EventEditor
      v-if="evEd !== undefined"
      :key="evEd?.id || 'new'"
      :initial="evEd"
      :month="selected.slice(0, 7)"
      @close="evEd = undefined"
    />
    <DebtEditor
      v-if="debtEd !== undefined"
      :key="debtEd?.id || 'new'"
      :initial="debtEd"
      @close="debtEd = undefined"
    />
    <ScheduleItemEditor
      v-if="siEd !== undefined"
      :key="siEd?.id || 'new'"
      :initial="siEd"
      :day="Number(selected.slice(8))"
      @close="siEd = undefined"
    />
    <IncomeEditor
      v-if="incEd !== undefined"
      :initial="incEd"
      :month="Number(selected.slice(5, 7))"
      @close="incEd = undefined"
    />
    <ExtraIncomeEditor
      v-if="exEd !== undefined"
      :initial="exEd"
      :date="selected"
      :today="today"
      @close="exEd = undefined"
    />
    <TransferEditor
      v-if="trEd !== undefined"
      :initial="trEd"
      @close="trEd = undefined"
    />
    <SalaryEditor
      v-if="salaryOpen"
      @close="salaryOpen = false"
    />
  </main>
</template>
