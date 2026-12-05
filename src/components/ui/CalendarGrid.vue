<script setup lang="ts">
import { computed } from 'vue'

// 달력 칸 (spec 022 D-3, the design's 일정 board): a month as weeks of day buttons, Sunday first. A day shows its number
// (today: filled in the brand colour), a holiday's name, and its events as chips — the name, and the amount in the
// event's meaning colour (들어옴 · 보냄 · 빠짐 · 계획, the legend). Past `max` chips a "+n" line says how many more. On a
// phone each event is a dot under the number. Days of the months around are faint. Pressing a day chooses it (brand
// ground, 1.5px brand border): the page shows that day's list. The legend sits above the grid, under it on a phone.
// It only draws: the page hands the events by date (YYYY-MM-DD) and every text.
import { vEll } from '../../lib/ell'
import HelpButton from './HelpButton.vue'

export type CalChipTone = 'in' | 'send' | 'spend' | 'plan' | 'none'
export interface CalChip {
  key: string
  name: string
  amount?: string
  tone: CalChipTone
  dashed?: boolean
}

const props = defineProps<{
  /** the month shown, YYYY-MM */
  ym: string
  /** the events of each date, in order */
  events: Readonly<Record<string, readonly CalChip[]>>
  /** a holiday's name by date */
  holidays?: Readonly<Record<string, string>>
  today: string
  /** the seven day names, Sunday first */
  weekdays: readonly string[]
  /** the grid's name (aria) */
  label: string
  /** a day's name for its button (aria), e.g. "12월 25일" */
  dayLabel: (date: string) => string
  /** "+n" text */
  more: (n: number) => string
  /** "일정 n건" text added to a day's name when it has events */
  count: (n: number) => string
  legend?: readonly { tone: CalChipTone; label: string }[]
  /** the grid's explanation, the ? after the legend (spec 023 R-6) */
  help?: string
  /** chips shown in a day before "+n" (default 3) */
  max?: number
}>()
const selected = defineModel<string>('selected', { required: true })

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const weeks = computed(() => {
  const [y, m] = props.ym.split('-').map(Number) as [number, number]
  const first = new Date(y, m - 1, 1)
  const start = new Date(y, m - 1, 1 - first.getDay())
  const daysIn = new Date(y, m, 0).getDate()
  const n = Math.ceil((first.getDay() + daysIn) / 7)
  const max = props.max ?? 3
  return Array.from({ length: n }, (_, w) =>
    Array.from({ length: 7 }, (_d, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i)
      const date = iso(d)
      const evs = props.events[date] ?? []
      return {
        date,
        num: d.getDate(),
        other: date.slice(0, 7) !== props.ym,
        today: date === props.today,
        on: date === selected.value,
        holiday: props.holidays?.[date],
        chips: evs.slice(0, max),
        rest: Math.max(0, evs.length - max),
        dots: evs.slice(0, 4),
        aria:
          props.dayLabel(date) +
          (props.holidays?.[date] ? `, ${props.holidays[date]}` : '') +
          (evs.length ? `, ${props.count(evs.length)}` : ''),
      }
    }),
  )
})
</script>

<template>
  <div class="cgw">
    <div class="cgscroll">
      <div
        class="cg"
        role="group"
        :aria-label="label"
      >
        <div
          class="cgh"
          aria-hidden="true"
        >
          <span
            v-for="w in weekdays"
            :key="w"
            >{{ w }}</span
          >
        </div>
        <div
          v-for="(wk, i) in weeks"
          :key="i"
          class="cgr"
        >
          <button
            v-for="d in wk"
            :key="d.date"
            type="button"
            :class="['cgd', { other: d.other, on: d.on }]"
            :aria-pressed="d.on ? 'true' : 'false'"
            :aria-label="d.aria"
            :data-date="d.date"
            @click="selected = d.date"
          >
            <span :class="['cgn', 'num', { today: d.today }]">{{ d.num }}</span>
            <small
              v-if="d.holiday"
              class="cghol"
              >{{ d.holiday }}</small
            >
            <span
              v-for="c in d.chips"
              :key="c.key"
              :class="['cgc', `t-${c.tone}`, { dashed: c.dashed }]"
              ><b v-ell="2">{{ c.name }}</b
              ><span
                v-if="c.amount"
                class="cga num"
                >{{ c.amount }}</span
              ></span
            >
            <small
              v-if="d.rest"
              class="cgm"
              >{{ more(d.rest) }}</small
            >
            <span
              v-if="d.dots.length"
              class="cgdots"
              aria-hidden="true"
              ><i
                v-for="c in d.dots"
                :key="c.key"
                :class="`t-${c.tone}`"
            /></span>
          </button>
        </div>
      </div>
    </div>
    <div
      v-if="legend?.length"
      class="cgl"
    >
      <span
        v-for="l in legend"
        :key="l.tone"
        ><i
          :class="`t-${l.tone}`"
          aria-hidden="true"
        />{{ l.label }}</span
      >
      <HelpButton
        v-if="help"
        :text="help"
      />
    </div>
  </div>
</template>
