<script setup lang="ts">
import { addYm, ymd } from '@allot/core/calc'

import { lang, t } from '../../i18n'
import { holidayEvents } from '../../lib/calendar-events'
import { localToday } from '../../lib/now'
import { store } from '../../lib/store'
// 공휴일 달력 (설정 › 일반 › 공휴일 세트 › 달력으로 보기): this month's holidays of the sets that are on, in the kit's month
// grid; 앞 달 · 뒤 달 move it. Loaded only when opened (it reads the holiday rules).
import MonthGrid, { type GridEvent } from '../ui/MonthGrid.vue'

const today = ymd(localToday())
const events = (ym: string): GridEvent[] =>
  holidayEvents(store.holidaySets, `${ym}-01`, `${addYm(ym, 1)}-01`).map((e) => ({
    date: e.date,
    title: e.title,
  }))
const monthName = (ym: string) =>
  new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleString(
    lang.value === 'en' ? 'en-US' : 'ko-KR',
    { year: 'numeric', month: 'long' },
  )
</script>

<template>
  <MonthGrid
    :events="events"
    :initial="today.slice(0, 7)"
    :today="today"
    :label="t('settings.general.calendarLabel')"
    :month-name="monthName"
  >
    <template #empty>{{ t('settings.d22.noHolidays') }}</template>
  </MonthGrid>
</template>
