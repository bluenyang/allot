<script setup lang="ts">
// Ratio bar + legend (spec 019 S-6, kit `.kbar` / `.klegend`): one segment per part, its width the share; no
// text inside any segment. Each segment is focusable and shows the drawn tooltip on hover and focus; the legend
// under it names every part with its amount (bold, `amount`) and its share (pale), kit `.klegend`. `label` names the
// bar as a whole (role group). A segment's tooltip is its `tip` (else its name and amount), its share and the lines of
// `more`; a share above 0 and under 1% reads '1% 미만' (`shareText`).
import { computed } from 'vue'
import { vTip } from '../../lib/tooltip'
import { mark, type Tone } from './tone'
import { shareText } from '../../lib/format'

export type RatioPart = { label: string; value: number; tone: Tone; tip?: string; amount?: string; more?: string; color?: string }
const props = defineProps<{ parts: RatioPart[]; label: string; height?: number }>()

const total = computed(() => props.parts.reduce((a, p) => a + Math.max(0, p.value), 0))
const shown = computed(() => props.parts.filter((p) => p.value > 0).map((p) => {
  const pct = total.value ? (p.value / total.value) * 100 : 0
  const pctText = shareText(p.value, total.value)
  return { ...p, pct, pctText, tipText: `${p.tip ?? [p.label, p.amount].filter(Boolean).join(' ')} · ${pctText}${p.more ? `\n${p.more}` : ''}` }
}))
</script>

<template>
  <div class="rbar" role="group" :aria-label="label">
    <div class="kbar" :style="{ height: `${height ?? 28}px` }">
      <span v-for="(p, i) in shown" :key="i" v-tip="p.tipText" class="kseg" tabindex="0" role="img" :aria-label="p.tipText" :style="{ flexGrow: p.pct, flexBasis: 0, background: p.color ?? mark(p.tone) }"></span>
    </div>
    <div class="klegend">
      <span v-for="(p, i) in shown" :key="i"><i class="sw" :style="{ background: p.color ?? mark(p.tone) }" aria-hidden="true"></i>{{ p.label }}<b v-if="p.amount" class="num">{{ p.amount }}</b><span class="num pct">{{ p.pctText }}</span></span>
    </div>
  </div>
</template>

<style>
.rbar{display:flex;flex-direction:column;gap:10px;min-width:0}
.kbar{display:flex;gap:2px;height:28px}
.kseg{display:block;min-width:4px;height:100%;border-radius:2px;cursor:default;outline:none;transition:filter .12s ease}
.kseg:first-child{border-radius:6px 2px 2px 6px}
.kseg:last-child{border-radius:2px 6px 6px 2px}
.kseg:only-child{border-radius:6px}
.kseg:hover{filter:brightness(1.1) saturate(1.05)}
.kseg:focus-visible{box-shadow:0 0 0 2px var(--surface),0 0 0 4px var(--text)}
.klegend{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;color:var(--muted)}
.klegend > span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.klegend b{font-weight:700;color:var(--text)}
.klegend .pct{color:var(--subtle)}
.klegend .sw{width:10px;height:10px;border-radius:3px;flex:none}
</style>
