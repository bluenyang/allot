<script setup lang="ts">
// 작은 막대 (board .kcol, 잔액 예상): one bar per month, this month in the brand colour (or `current`, the colour a page
// gives it), the months ahead neutral; the month under each bar; each bar's tooltip on hover or Tab.
// spec 022 (the design's 잔액 예상, 저축 · 투자): a bar may be `projected` — a pale ground (`soft`) with a dashed edge in
// the `current` colour; `top` puts a short value above a bar; `goal` draws a dashed line at its value with its name on
// the right (in 여유's ink), and the bars scale to the goal too; `height` is the tallest bar (px, default 52); `legend`
// names the three looks under the chart (solid · projected · goal). Without them it draws as before.
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'

export interface MiniBar {
  label: string
  value: number
  tip: string
  current?: boolean
  projected?: boolean
  top?: string
}
const props = defineProps<{
  bars: readonly MiniBar[]
  label: string
  width?: string
  current?: string
  /** the pale ground of a projected bar (default the brand's) */
  soft?: string
  goal?: { value: number; label: string }
  height?: number
  legend?: { solid?: string; projected?: string; goal?: string }
}>()
const H = computed(() => props.height ?? 52)
const max = computed(() => Math.max(1, ...props.bars.map((b) => b.value), props.goal?.value ?? 0))
const tops = computed(() => props.bars.some((b) => b.top))
/** the column's height: the tallest bar, the value above it, the month under it */
const colH = computed(() => H.value + 22 + (tops.value ? 18 : 0))
const ink = computed(() => props.current ?? 'var(--brand)')
const look = (b: MiniBar) => {
  const h = `${Math.max(4, Math.round((H.value * Math.max(0, b.value)) / max.value))}px`
  if (b.projected)
    return {
      height: h,
      background: props.soft ?? 'var(--brand-bg)',
      border: `1.5px dashed ${ink.value}`,
      borderBottom: '0',
      boxSizing: 'border-box' as const,
    }
  return { height: h, background: b.current ? ink.value : 'var(--c-none)' }
}
/** the goal line from the columns' bottom edge (the month labels take the last 18px) */
const goalBottom = computed(() =>
  props.goal ? 18 + Math.round((H.value * props.goal.value) / max.value) : 0,
)
</script>

<template>
  <div
    :style="{ width: width ?? '300px' }"
    class="mbars"
  >
    <div style="position: relative">
      <div
        role="group"
        :aria-label="label"
        :style="{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: `${colH}px` }"
      >
        <span
          v-for="b in bars"
          :key="b.label"
          v-tip="b.tip"
          class="kcol"
          tabindex="0"
          role="img"
          :aria-label="b.tip"
        >
          <small
            v-if="tops"
            class="num mbtop"
            >{{ b.top ?? '' }}</small
          >
          <i :style="look(b)" />
          <small
            :style="{
              fontSize: '11px',
              lineHeight: '14px',
              color: b.current ? ink : 'var(--ink-3)',
              fontWeight: b.current ? 800 : 600,
            }"
            >{{ b.label }}</small
          >
        </span>
      </div>
      <div
        v-if="goal"
        class="mbgoal"
        aria-hidden="true"
        :style="{ bottom: `${goalBottom}px` }"
      >
        <span>{{ goal.label }}</span>
      </div>
    </div>
    <div
      v-if="legend"
      class="klegend"
      aria-hidden="true"
    >
      <span v-if="legend.solid"
        ><i
          class="sw"
          :style="{ background: ink }"
        />{{ legend.solid }}</span
      >
      <span v-if="legend.projected"
        ><i
          class="sw"
          :style="{
            background: soft ?? 'var(--brand-bg)',
            border: `1.5px dashed ${ink}`,
            boxSizing: 'border-box',
          }"
        />{{ legend.projected }}</span
      >
      <span v-if="legend.goal && goal"><i class="mbgl" />{{ legend.goal }}</span>
    </div>
  </div>
</template>
