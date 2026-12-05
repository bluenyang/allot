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
    class="mgrid"
    role="group"
    :aria-label="label"
  >
    <div class="mgh">
      <b class="num">{{ monthName(ym) }}</b><span style="flex-grow: 1" />
      <IconButton
        icon="chev-l"
        sm
        :label="t('kit.prevMonth')"
        @click="shift(-1)"
      />
      <button
        type="button"
        class="btn sm ghost"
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
      class="mgw"
      aria-hidden="true"
    >
      <span
        v-for="(w, i) in WD"
        :key="i"
        :class="{ sun: i === 0, sat: i === 6 }"
        >{{ w }}</span
      >
    </div>
    <div
      class="mgc"
      aria-hidden="true"
    >
      <span
        v-for="c in cells"
        :key="c.date"
        :class="[
          'mgd',
          {
            other: c.other,
            today: c.today,
            sun: c.dow === 0 || c.ev.length,
            sat: c.dow === 6 && !c.ev.length,
          },
        ]"
      >
        <i class="num">{{ c.day }}</i
        ><em
          v-for="e in c.ev"
          :key="e.title"
          :style="e.color ? { background: e.color } : undefined"
          >{{ e.title }}</em
        >
      </span>
    </div>
    <ul class="mgl">
      <li
        v-for="e in list"
        :key="e.date + e.title"
      >
        <span class="num">{{ md(e.date) }}</span>{{ e.title }}
      </li>
      <li
        v-if="!list.length"
        class="hint"
      >
        <slot name="empty" />
      </li>
    </ul>
  </div>
</template>
