<script setup lang="ts">
import { ymd, ymOf } from '@allot/core/calc'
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
// month basis with the same name. The tabs share their data through features/events (provideEventsPage).
import { computed, ref } from 'vue'

import MonthPicker from '../components/ui/MonthPicker.vue'
import PageHead from '../components/ui/PageHead.vue'
import Tabs from '../components/ui/Tabs.vue'
import CalendarTab from '../features/events/components/CalendarTab.vue'
import DebtsTab from '../features/events/components/DebtsTab.vue'
import EventEditors from '../features/events/components/EventEditors.vue'
import TimelineTab from '../features/events/components/TimelineTab.vue'
import { provideEventsPage } from '../features/events/context'
import { exportEventsCsv } from '../features/events/exportCsv'
import { v } from '../features/events/labels'
import { useCalendarModel } from '../features/events/useCalendarModel'
import { useEventEditors } from '../features/events/useEventEditors'
import { useTimelineModel } from '../features/events/useTimelineModel'
import { t } from '../i18n'
import { localToday } from '../lib/now'
import { store } from '../lib/store'

const today = ymd(localToday())
// The grid is always the calendar month, whatever the month basis is (spec 018 S-3: 일정's calendar runs from the 1st to
// the last day): its cells are dates, and so are the month list and the totals beside it. It opens on the calendar month
// that holds today and moves on its own, apart from the month the other screens look at.
const nowYm = ymOf(localToday())
const ym = ref(nowYm)
const cal = useCalendarModel(ym, today, nowYm)
const page = { ym, today, cal, tl: useTimelineModel(), ed: useEventEditors(ym) }
provideEventsPage(page)
const { adding } = page.ed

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
const exportCsv = () => exportEventsCsv(ym.value, cal.monthEvents.value, cal.plans.value)
</script>

<template>
  <main
    class="mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="events"
  >
    <PageHead
      :title="t('timeline.title')"
      :desc="v('desc', { month: cal.monthName.value })"
      :csv="{ label: v('csv', { month: cal.monthName.value }), testid: 'events-csv' }"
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

    <CalendarTab v-if="tab === 'cal'" />
    <TimelineTab v-else-if="tab === 'timeline'" />
    <DebtsTab v-else />

    <EventEditors />
  </main>
</template>
