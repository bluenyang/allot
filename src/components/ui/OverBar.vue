<script setup lang="ts">
// 넘침 막대 (spec 022 R-1, R-4: "들어온 돈이 어디로 가나"): what goes out (보냄 · 빠짐) and what is left (여유) as one bar
// whose whole is the larger of 들어옴 and what goes out. A vertical line marks 들어옴; when more goes out than came in, the
// part past the line is drawn in the warning hatch (넘친 만큼) instead of 여유. Every part has its tooltip (amount and share
// of 들어옴), the legend below gives each share; no text inside the bar.
import { computed } from 'vue'

import { shareText } from '../../lib/format'
import { vTip } from '../../lib/tooltip'
import { won } from './num'

const props = defineProps<{
  /** 들어옴 */
  income: number
  /** the parts that go out, in order */
  parts: readonly { label: string; value: number; color: string; tip?: string }[]
  /** names for the left-over part and the over part, and for the income line */
  restLabel: string
  overLabel: string
  incomeLabel: string
  restColor: string
  label: string
}>()
const out = computed(() => props.parts.reduce((a, p) => a + Math.max(0, p.value), 0))
const rest = computed(() => props.income - out.value)
const whole = computed(() => Math.max(props.income, out.value) || 1)
const pctOfIn = (n: number) => (props.income > 0 ? shareText(n, props.income) : '—')
const segs = computed(() => {
  const s = props.parts
    .filter((p) => p.value > 0)
    .map((p) => ({
      key: p.label,
      flex: p.value,
      bg: p.color,
      tip: `${p.label} ${won(p.value)} · ${pctOfIn(p.value)}${p.tip ? `\n${p.tip}` : ''}`,
    }))
  if (rest.value > 0)
    s.push({
      key: 'rest',
      flex: rest.value,
      bg: props.restColor,
      tip: `${props.restLabel} ${won(rest.value)} · ${pctOfIn(rest.value)}`,
    })
  return s
})
/** Where the income line sits, as a share of the whole (100% when nothing spills over). */
const mark = computed(() => `${Math.min(100, (props.income / whole.value) * 100).toFixed(2)}%`)
const over = computed(() => (rest.value < 0 ? -rest.value : 0))
const legend = computed(() => [
  ...props.parts.map((p) => ({
    key: p.label,
    label: p.label,
    bg: p.color,
    pct: pctOfIn(p.value),
    warn: false,
  })),
  {
    key: 'rest',
    label: props.restLabel,
    bg: props.restColor,
    pct:
      props.income > 0
        ? (rest.value < 0 ? '−' : '') + shareText(Math.abs(rest.value), props.income)
        : '—',
    warn: rest.value < 0,
  },
])
</script>

<template>
  <div class="obar">
    <div class="obwrap">
      <template v-if="props.income > 0">
        <span
          class="obin num"
          :style="{ left: mark, transform: `translateX(-${mark})` }"
          >{{ incomeLabel }} {{ won(income) }}</span
        >
        <span
          class="obline"
          :style="{ left: mark }"
          aria-hidden="true"
        />
      </template>
      <div
        class="obtrack"
        role="group"
        :aria-label="label"
      >
        <span
          v-for="g in segs"
          :key="g.key"
          v-tip="g.tip"
          class="obseg"
          tabindex="0"
          role="img"
          :aria-label="g.tip"
          :style="{ flex: g.flex, background: g.bg }"
        />
        <span
          v-if="over"
          v-tip="`${overLabel} ${won(over)}`"
          class="obseg obover"
          tabindex="0"
          role="img"
          :aria-label="`${overLabel} ${won(over)}`"
          :style="{ flex: over }"
        />
      </div>
    </div>
    <div
      class="klegend"
      aria-hidden="true"
    >
      <span
        v-for="g in legend"
        :key="g.key"
        ><i
          class="sw"
          :style="{ background: g.bg }"
        />{{ g.label }}
        <b
          class="num"
          :style="{ color: g.warn ? 'var(--warn-ink)' : 'var(--ink)' }"
          >{{ g.pct }}</b
        ></span
      >
      <span
        v-if="over"
        style="color: var(--ink-3)"
        ><i
          class="sw"
          style="background: var(--over-sm)"
        />{{ overLabel }}</span
      >
    </div>
  </div>
</template>
