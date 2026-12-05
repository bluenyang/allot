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
  <div class="flex flex-col gap-2">
    <div
      class="flex h-4.5 gap-0.5"
      role="group"
      :aria-label="label"
    >
      <span
        v-for="g in segs"
        :key="g.label"
        v-tip="g.tip"
        :class="[
          'block h-full min-w-1 cursor-default rounded-[2px] outline-none [transition:filter_0.12s_ease] first:rounded-[6px_0_0_6px] last:rounded-[2px_6px_6px_2px] only:rounded-[9px] hover:[filter:brightness(1.1)_saturate(1.05)] focus-visible:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--ink)]',
          g.dashed && 'box-border border-[1.5px] border-dashed',
        ]"
        tabindex="0"
        role="img"
        :aria-label="g.tip"
        :style="segStyle(g)"
      />
    </div>
    <div
      class="flex flex-wrap gap-x-4 gap-y-1 text-13 text-ink-2"
      aria-hidden="true"
    >
      <span
        v-for="g in segs"
        :key="g.label"
        class="inline-flex items-center gap-1.5 whitespace-nowrap"
        ><i
          :class="[
            'size-2.5 flex-none rounded-[3px]',
            g.dashed && 'box-border border-[1.5px] border-dashed border-ink-3 bg-transparent',
          ]"
          :style="segStyle(g, true)"
        />{{ g.label }} <b class="text-ink tabular-nums">{{ g.amt }}</b
        ><span class="text-ink-3 tabular-nums">{{ g.pct }}</span></span
      >
    </div>
  </div>
</template>
