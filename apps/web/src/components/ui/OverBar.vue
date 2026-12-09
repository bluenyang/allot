<script setup lang="ts">
// 넘침 막대 (spec 022 R-1, R-4: "들어온 돈이 어디로 가나"): what goes out (보냄 · 빠짐) and what is left (여유) as one bar
// whose whole is the larger of 들어옴 and what the parts add up to. A vertical line marks 들어옴; whatever goes past it is
// drawn in the warning hatch (넘친 만큼). Every part has its tooltip (amount and share
// of 들어옴), the legend below gives each amount and share; no text inside the bar. `rest`, when given, is the left-over
// part as the caller counts it (현황 and 자금 흐름: what is left in the accounts, `whereParts`); a part below zero draws
// nothing and reads with its sign, in the warning ink, in the legend (design review 2026-12-09).
import { computed } from 'vue'

import { shareText } from '../../lib/format'
import { vTip } from '../../lib/tooltip'
import { won } from './num'

const props = defineProps<{
  /** 들어옴 */
  income: number
  /** the parts that go out, in order */
  parts: readonly { label: string; value: number; color: string; tip?: string }[]
  /** the left-over part, when the caller counts it (else 들어옴 less the parts) */
  rest?: number
  /** a line under the left-over part's tooltip */
  restTip?: string
  /** names for the left-over part and the over part, and for the income line */
  restLabel: string
  overLabel: string
  incomeLabel: string
  restColor: string
  label: string
}>()
// A part of the bar: the first has the left corner, the last the right one, a lone part both (6px).
const OBSEG =
  'block h-full min-w-0.75 outline-none first:rounded-[6px_0_0_6px] last:rounded-[0_6px_6px_0] only:rounded-[6px] focus-visible:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--ink)]'
const out = computed(() => props.parts.reduce((a, p) => a + Math.max(0, p.value), 0))
const rest = computed(() => props.rest ?? props.income - out.value)
const whole = computed(() => Math.max(props.income, out.value + Math.max(rest.value, 0)) || 1)
const pctOfIn = (n: number) => (props.income > 0 ? shareText(n, props.income) : '—')
/** the parts in order, then 여유: what fits under 들어옴 is drawn in the part's colour, what goes past it is the over part
 *  (넘친 만큼), so the line always marks 들어옴 and the bar's whole is what the parts add up to (review #88 I-2, N-3) */
const drawn = computed(() => {
  const items = props.parts
    .filter((p) => p.value > 0)
    .map((p) => ({
      key: p.label,
      value: p.value,
      bg: p.color,
      tip: `${p.label} ${won(p.value)} · ${pctOfIn(p.value)}${p.tip ? `\n${p.tip}` : ''}`,
    }))
  if (rest.value > 0)
    items.push({
      key: 'rest',
      value: rest.value,
      bg: props.restColor,
      tip: `${props.restLabel} ${won(rest.value)} · ${pctOfIn(rest.value)}${props.restTip ? `\n${props.restTip}` : ''}`,
    })
  let room = props.income > 0 ? props.income : Infinity
  let over = 0
  const segs = []
  for (const g of items) {
    const fit = Math.min(g.value, room)
    room -= fit
    over += g.value - fit
    if (fit > 0) segs.push({ key: g.key, flex: fit, bg: g.bg, tip: g.tip })
  }
  return { segs, over }
})
const segs = computed(() => drawn.value.segs)
/** Where the income line sits, as a share of the whole (100% when nothing spills over). */
const mark = computed(() => `${Math.min(100, (props.income / whole.value) * 100).toFixed(2)}%`)
const over = computed(() => drawn.value.over)
/** a legend swatch in the part's full colour, though the bar is drawn lighter (`bg-spend/70` → `bg-spend`): the swatch is
 *  small and must still read against the card (design review 2026-12-09) */
const solid = (c: string) => c.replace(/\/\d+$/, '')
const legend = computed(() => [
  ...props.parts.map((p) => ({
    key: p.label,
    label: p.label,
    bg: p.color,
    amt: won(p.value),
    pct: p.value < 0 ? `−${pctOfIn(-p.value)}` : pctOfIn(p.value),
    warn: p.value < 0,
  })),
  {
    key: 'rest',
    label: props.restLabel,
    bg: props.restColor,
    amt: won(rest.value),
    pct:
      props.income > 0
        ? (rest.value < 0 ? '−' : '') + shareText(Math.abs(rest.value), props.income)
        : '—',
    warn: rest.value < 0,
  },
])
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <div class="relative pt-5.5">
      <template v-if="props.income > 0">
        <span
          class="absolute top-0 text-11 font-semibold whitespace-nowrap text-income-ink tabular-nums"
          :style="{ left: mark, transform: `translateX(-${mark})` }"
          >{{ incomeLabel }} {{ won(income) }}</span
        >
        <span
          class="pointer-events-none absolute top-4 -bottom-1.5 z-2 -ml-px w-0.5 bg-income"
          :style="{ left: mark }"
          aria-hidden="true"
        />
      </template>
      <div
        class="flex h-4.5 gap-1"
        role="group"
        :aria-label="label"
      >
        <span
          v-for="g in segs"
          :key="g.key"
          v-tip="g.tip"
          :class="[OBSEG, g.bg]"
          tabindex="0"
          role="img"
          :aria-label="g.tip"
          :style="{ flex: g.flex }"
        />
        <span
          v-if="over"
          v-tip="`${overLabel} ${won(over)}`"
          :class="[OBSEG, 'bg-[image:var(--over)]']"
          tabindex="0"
          role="img"
          :aria-label="`${overLabel} ${won(over)}`"
          :style="{ flex: over }"
        />
      </div>
    </div>
    <div
      class="flex flex-wrap gap-x-4 gap-y-1 text-13 text-ink-2"
      aria-hidden="true"
    >
      <span
        v-for="g in legend"
        :key="g.key"
        class="inline-flex items-center gap-1.5 whitespace-nowrap"
        ><i
          class="size-2.5 flex-none rounded-[3px]"
          :class="solid(g.bg)"
        />{{ g.label }}
        <b :class="['tabular-nums', g.warn ? 'text-warn-ink' : 'text-ink']">{{ g.amt }}</b>
        <span class="text-ink-3 tabular-nums">{{ g.pct }}</span></span
      >
      <span
        v-if="over"
        class="inline-flex items-center gap-1.5 whitespace-nowrap text-ink-3"
        ><i class="size-2.5 flex-none rounded-[3px] [background:var(--over-sm)]" />{{
          overLabel
        }}</span
      >
    </div>
  </div>
</template>
