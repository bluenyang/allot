<script setup lang="ts">
// 비율 막대 (board .kbar/.klegend): parts of a whole as one bar, no text inside the bar; the legend below (name, 만 amount,
// share); each part's tooltip on hover or Tab (name, amount, share, then the part's own `tip` lines when given).
import { computed } from 'vue'
import { won } from './num'
import { manLegend, shareText } from '../../lib/format'
import { vTip } from '../../lib/tooltip'

const props = defineProps<{ parts: readonly { label: string; value: number; color: string; tip?: string }[]; label: string }>()
const total = computed(() => props.parts.reduce((a, p) => a + Math.max(0, p.value), 0))
const segs = computed(() => props.parts.map((p) => {
  const pct = shareText(p.value, total.value)
  return { ...p, w: total.value ? `${((p.value / total.value) * 100).toFixed(1)}%` : '0%', amt: manLegend(p.value), pct, tip: `${p.label} ${won(p.value)} · ${pct}${p.tip ? `\n${p.tip}` : ''}` }
}))
</script>

<template>
  <div style="display:flex;flex-direction:column;gap:8px">
    <div class="kbar" role="group" :aria-label="label">
      <span v-for="g in segs" :key="g.label" v-tip="g.tip" class="kseg" tabindex="0" role="img" :aria-label="g.tip" :style="{ width: g.w, background: g.color }" />
    </div>
    <div class="klegend" aria-hidden="true">
      <span v-for="g in segs" :key="g.label"><i class="sw" :style="{ background: g.color }" />{{ g.label }} <b class="num" style="color:var(--ink)">{{ g.amt }}</b><span class="num" style="color:var(--ink-3)">{{ g.pct }}</span></span>
    </div>
  </div>
</template>
