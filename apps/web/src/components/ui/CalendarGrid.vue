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
/** A chip's ground and ink by what it is, and its dot (the meaning colours of tokens.css). */
const CHIP: Record<CalChipTone, string> = {
  in: 'bg-income-soft text-income-ink',
  send: 'bg-send-soft text-send-ink',
  spend: 'bg-spend-soft text-spend-ink',
  plan: 'bg-pale text-ink-2',
  none: 'bg-neutral-soft text-neutral-ink',
}
const DOT: Record<CalChipTone, string> = {
  in: 'bg-income',
  send: 'bg-send',
  spend: 'bg-spend',
  plan: 'bg-ink-3',
  none: 'bg-neutral',
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2.5">
    <div class="overflow-x-auto">
      <div
        class="flex min-w-175 flex-col gap-1.5 max-[760px]:min-w-0 max-[760px]:gap-0.5"
        role="group"
        :aria-label="label"
      >
        <div
          class="grid grid-cols-[repeat(7,_minmax(0,_1fr))] gap-1.5 text-center text-12 font-semibold text-ink-3 max-[760px]:gap-0.5 max-[760px]:pb-1 max-[760px]:text-11"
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
          class="grid grid-cols-[repeat(7,_minmax(0,_1fr))] gap-1.5 max-[760px]:gap-0.5"
        >
          <button
            class="box-border flex min-h-26 cursor-pointer flex-col items-stretch gap-1 rounded-[10px] border border-line bg-card p-1.5 text-left text-ink hover:border-line-2 focus-visible:[outline:2px_solid_var(--ink)] focus-visible:outline-offset-[-2px] max-[760px]:min-h-13 max-[760px]:items-center max-[760px]:gap-1 max-[760px]:border-transparent max-[760px]:bg-transparent max-[760px]:px-0 max-[760px]:py-1"
            v-for="d in wk"
            :key="d.date"
            type="button"
            :class="[
              {
                'other opacity-55': d.other,
                'on border-[1.5px]! border-brand! bg-brand-soft! max-[760px]:bg-brand-soft!': d.on,
              },
            ]"
            :aria-pressed="d.on ? 'true' : 'false'"
            :aria-label="d.aria"
            :data-date="d.date"
            @click="selected = d.date"
          >
            <span
              class="inline-flex h-6 items-center self-start px-1 py-0 text-13 font-semibold tabular-nums max-[760px]:self-center"
              :class="[
                {
                  'today w-6 justify-center rounded-full bg-brand p-0! font-extrabold! text-on-brand':
                    d.today,
                },
              ]"
              >{{ d.num }}</span
            >
            <small
              v-if="d.holiday"
              class="text-11 wrap-anywhere text-ink-3 max-[760px]:hidden"
              >{{ d.holiday }}</small
            >
            <span
              class="flex flex-col gap-0.25 rounded-[6px] px-1.5 py-0.75 text-11 leading-[1.3] max-[760px]:hidden"
              v-for="c in d.chips"
              :key="c.key"
              :class="[CHIP[c.tone], { 'border border-dashed border-current': c.dashed }]"
              ><b
                class="[display:-webkit-box] min-w-0 overflow-hidden font-semibold wrap-anywhere break-keep whitespace-normal text-ink [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [line-clamp:2]"
                v-ell="2"
                >{{ c.name }}</b
              ><span
                v-if="c.amount"
                class="font-semibold whitespace-nowrap tabular-nums"
                >{{ c.amount }}</span
              ></span
            >
            <small
              v-if="d.rest"
              class="text-11 text-ink-3 max-[760px]:hidden"
              >{{ more(d.rest) }}</small
            >
            <span
              v-if="d.dots.length"
              class="hidden h-1.5 justify-center gap-0.75 max-[760px]:flex"
              aria-hidden="true"
              ><i
                class="h-1.5 w-1.5 rounded-[3px]"
                v-for="c in d.dots"
                :key="c.key"
                :class="DOT[c.tone]"
            /></span>
          </button>
        </div>
      </div>
    </div>
    <div
      v-if="legend?.length"
      class="-order-1 flex flex-wrap gap-x-4 gap-y-1 px-1 py-0 text-12 max-[760px]:order-1 max-[760px]:justify-center max-[760px]:gap-x-3 max-[760px]:gap-y-1 max-[760px]:text-11"
    >
      <span
        class="inline-flex items-center gap-1.25"
        v-for="l in legend"
        :key="l.tone"
        ><i
          class="h-2.25 w-2.25 rounded-[3px] max-[760px]:h-1.75 max-[760px]:w-1.75 max-[760px]:rounded-[4px]"
          :class="DOT[l.tone]"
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
