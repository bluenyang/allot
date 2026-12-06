<script setup lang="ts">
import CalendarGrid from '../../../components/ui/CalendarGrid.vue'
import LedgerRow from '../../../components/ui/LedgerRow.vue'
import { t } from '../../../i18n'
import { calTone } from '../calendar'
import { useEventsPage } from '../context'
import { v } from '../labels'
import { amountOf, dayText, subOf, toneOf } from '../useCalendarModel'
import CalendarAgenda from './CalendarAgenda.vue'
import CalendarAside from './CalendarAside.vue'

const { ym, today, cal, ed } = useEventsPage()
const { chips, holidays, weekdays, legend, selected, dayEvents, monthName } = cal
const { open, canOpen } = ed
</script>

<template>
  <div
    class="flex flex-wrap items-start gap-5 has-[>[data-fpanel]]:grid has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] has-[>[data-paside]]:grid has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)] max-[1180px]:has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)] max-[760px]:gap-4"
  >
    <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
      <section
        data-scard
        class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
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
        data-evday
        data-scard
        class="scard group/evday group/scard hidden min-w-0 flex-col flex-col! gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:flex! max-[760px]:p-3"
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

      <CalendarAgenda />
    </div>

    <CalendarAside />
  </div>
</template>
