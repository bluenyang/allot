<script setup lang="ts">
// 달력 (spec 022 D-3, a month in a grid): the month's name with 앞 달 · 오늘 · 뒤 달, the weekday row (Sunday red,
// Saturday blue-ish ink), one cell per day (other months' days faint, today ringed) and each day's events as small chips
// in the event's own colour. Under the grid the month's events are listed with their dates (the phone reads that list;
// the chips may be cut there). The caller gives the events of any month it is asked for (`events(ym)`).
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import IconButton from './IconButton.vue'

export interface GridEvent {
  date: string
  title: string
  color?: string
}
const props = defineProps<{
  events: (ym: string) => readonly GridEvent[]
  initial: string
  today: string
  label: string
  monthName: (ym: string) => string
  dateName?: (date: string) => string
}>()
const ym = ref(props.initial)
const pad = (n: number) => String(n).padStart(2, '0')
function shift(n: number) {
  const [y, m] = ym.value.split('-').map(Number) as [number, number]
  const d = new Date(y, m - 1 + n, 1)
  ym.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const list = computed(() =>
  [...props.events(ym.value)].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
)
const cells = computed(() => {
  const [y, m] = ym.value.split('-').map(Number) as [number, number]
  const first = new Date(y, m - 1, 1)
  const start = new Date(y, m - 1, 1 - first.getDay())
  const last = new Date(y, m, 0)
  const n = Math.ceil((first.getDay() + last.getDate()) / 7) * 7
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    return {
      date,
      day: d.getDate(),
      dow: d.getDay(),
      other: d.getMonth() !== m - 1,
      today: date === props.today,
      ev: list.value.filter((e) => e.date === date),
    }
  })
})
const WD = computed(() => [...t('kit.weekdays')])
const md = (d: string) =>
  props.dateName ? props.dateName(d) : `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
</script>

<template>
  <div
    class="flex flex-col gap-2"
    role="group"
    :aria-label="label"
  >
    <div class="flex items-center gap-1.5">
      <b class="text-15 tabular-nums">{{ monthName(ym) }}</b><span class="grow" />
      <IconButton
        icon="chev-l"
        sm
        :label="t('kit.prevMonth')"
        @click="shift(-1)"
      />
      <button
        type="button"
        class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-3 py-0 text-13 font-medium whitespace-nowrap text-ink-2 no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
        @click="ym = initial"
      >
        {{ t('kit.today') }}
      </button>
      <IconButton
        icon="chev-r"
        sm
        :label="t('kit.nextMonth')"
        @click="shift(1)"
      />
    </div>
    <div
      class="grid grid-cols-[repeat(7,_minmax(0,_1fr))]"
      aria-hidden="true"
    >
      <span
        class="px-1.5 py-1 text-center text-12 font-semibold text-ink-3"
        v-for="(w, i) in WD"
        :key="i"
        :class="{ 'text-warn-ink!': i === 0, 'text-send-ink!': i === 6 }"
        >{{ w }}</span
      >
    </div>
    <div
      class="grid grid-cols-[repeat(7,_minmax(0,_1fr))] border-t border-l border-t-line border-l-line"
      aria-hidden="true"
    >
      <span
        class="group/mgd flex min-h-17 min-w-0 flex-col gap-0.5 border-r border-b border-r-line border-b-line p-1 max-[760px]:min-h-12 max-[760px]:p-0.5"
        v-for="c in cells"
        :key="c.date"
        :class="{ 'bg-soft': c.other }"
        :data-other="c.other || undefined"
        :data-today="c.today || undefined"
        :data-sun="c.dow === 0 || c.ev.length > 0 || undefined"
        :data-sat="(c.dow === 6 && !c.ev.length) || undefined"
      >
        <i
          class="grid h-5.5 min-w-5.5 place-items-center self-start rounded-[11px] text-12 font-semibold text-ink-2 not-italic tabular-nums group-data-other/mgd:opacity-55 group-data-sat/mgd:text-send-ink! group-data-sun/mgd:text-warn-ink group-data-today/mgd:bg-brand group-data-today/mgd:text-on-brand! max-[760px]:group-[:not([data-other])]/mgd:group-data-sun/mgd:shadow-[inset_0_0_0_1px_var(--warn-line)]"
          >{{ c.day }}</i
        ><em
          class="rounded-[4px] bg-warn-soft px-1 py-0.25 text-11 leading-[1.35] wrap-anywhere text-warn-ink not-italic max-[760px]:hidden"
          v-for="e in c.ev"
          :key="e.title"
          :style="e.color ? { background: e.color } : undefined"
          >{{ e.title }}</em
        >
      </span>
    </div>
    <ul class="m-0 flex list-none flex-col gap-1 p-0 text-13">
      <li
        class="flex gap-2.5"
        v-for="e in list"
        :key="e.date + e.title"
      >
        <span class="min-w-12 text-ink-3 tabular-nums">{{ md(e.date) }}</span>{{ e.title }}
      </li>
      <li
        v-if="!list.length"
        class="flex gap-2.5 text-12 text-ink-3"
      >
        <slot name="empty" />
      </li>
    </ul>
  </div>
</template>
