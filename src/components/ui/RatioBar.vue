<script setup lang="ts">
// 비율 막대 (board .kbar/.klegend): parts of a whole as one bar, no text inside the bar; the legend below (name, 만 amount,
// share); each part's tooltip on hover or Tab (name, amount, share, then the part's own `tip` lines when given).
// A `dashed` part (수입's 아직 예상: money not in yet) is drawn as a dashed outline in its colour on its pale `bg`, its legend
// swatch the same.
import { computed } from 'vue'

import { manLegend, shareText } from '../../lib/format'
import { vTip } from '../../lib/tooltip'
import { won } from './num'

const props = defineProps<{
  parts: readonly {
    label: string
    value: number
    color: string
    tip?: string
    dashed?: boolean
    bg?: string
  }[]
  label: string
}>()
const total = computed(() => props.parts.reduce((a, p) => a + Math.max(0, p.value), 0))
const segs = computed(() =>
  props.parts.map((p) => {
    const pct = shareText(p.value, total.value)
    return {
      ...p,
      w: total.value ? `${((p.value / total.value) * 100).toFixed(1)}%` : '0%',
      amt: manLegend(p.value),
      pct,
      tip: `${p.label} ${won(p.value)} · ${pct}${p.tip ? `\n${p.tip}` : ''}`,
    }
  }),
)
/** a part's fill: its colour, or (dashed) its pale ground with a dashed outline in its colour */
const segStyle = (g: { w: string; color: string; dashed?: boolean; bg?: string }, sw = false) => ({
  ...(sw ? {} : { width: g.w }),
  ...(g.dashed
    ? { background: g.bg ?? 'transparent', borderColor: g.color }
    : { background: g.color }),
})
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 8px">
    <div
      class="kbar"
      role="group"
      :aria-label="label"
    >
      <span
        v-for="g in segs"
        :key="g.label"
        v-tip="g.tip"
        class="kseg"
        tabindex="0"
        role="img"
        :aria-label="g.tip"
        :class="{ dash: g.dashed }"
        :style="segStyle(g)"
      />
    </div>
    <div
      class="klegend"
      aria-hidden="true"
    >
      <span
        v-for="g in segs"
        :key="g.label"
        ><i
          class="sw"
          :class="{ swdash: g.dashed }"
          :style="segStyle(g, true)"
        />{{ g.label }}
        <b
          class="num"
          style="color: var(--ink)"
          >{{ g.amt }}</b
        ><span
          class="num"
          style="color: var(--ink-3)"
          >{{ g.pct }}</span
        ></span
      >
    </div>
  </div>
</template>
