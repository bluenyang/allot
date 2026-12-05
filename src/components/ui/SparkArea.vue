<script setup lang="ts">
// 작은 추이 (KPI mock 2026-12-06, after Tremor's KPI card: the spark area runs the card's full width under the number,
// h-10 w-full): the months as one line with a pale area under it, in the tile's colour; the last month a dot. The
// months after today are dashed (expected). The whole chart has one drawn tooltip listing the months.
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'

const props = defineProps<{
  values: readonly number[]
  color: string
  label: string
  tip: string
  /** index from which the points are expected */ from?: number
}>()
const W = 100
const H = 40
const pts = computed(() => {
  const v = props.values
  const max = Math.max(...v, 0)
  const min = Math.min(...v, 0)
  const span = max - min || 1
  const step = v.length > 1 ? W / (v.length - 1) : 0
  return v.map((x, i) => ({ x: i * step, y: 4 + (H - 8) * (1 - (x - min) / span) }))
})
const line = (ps: { x: number; y: number }[]) =>
  ps.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')
const cut = computed(() => Math.min(props.from ?? pts.value.length, pts.value.length))
const solid = computed(() => line(pts.value.slice(0, cut.value)))
const dashed = computed(() =>
  cut.value < pts.value.length ? line(pts.value.slice(Math.max(0, cut.value - 1))) : '',
)
const area = computed(() => `${line(pts.value)} L${W},${H} L0,${H} Z`)
const last = computed(() => pts.value.at(-1)!)
</script>

<template>
  <div
    v-tip="tip"
    class="spark"
    tabindex="0"
    role="img"
    :aria-label="label"
  >
    <svg
      :viewBox="`0 0 ${W} ${H}`"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        :d="area"
        :fill="color"
        opacity=".12"
      />
      <path
        :d="solid"
        :stroke="color"
        fill="none"
        stroke-width="2"
        vector-effect="non-scaling-stroke"
        stroke-linejoin="round"
      />
      <path
        v-if="dashed"
        :d="dashed"
        :stroke="color"
        fill="none"
        stroke-width="2"
        stroke-dasharray="4 3"
        vector-effect="non-scaling-stroke"
      />
    </svg>
    <i
      class="sparkdot"
      :style="{ left: `${last.x}%`, top: `${(last.y / H) * 100}%`, background: color }"
    />
  </div>
</template>
