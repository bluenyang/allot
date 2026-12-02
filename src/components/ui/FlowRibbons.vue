<script setup lang="ts">
// 흐름 띠 (board KPI · 차트 > 흐름 띠, _ribbons): cards placed on a map and ribbons between them. A ribbon is as thick as
// its amount, in the colour of where it goes; hovering one darkens it alone and shows its tooltip at the pointer.
// The first card (`big`) is a plain card; the others carry an icon tile in their meaning colours.
import { computed, ref } from 'vue'
import IconTile from './IconTile.vue'
import type { IconName } from './icons'
import type { Tone } from './tone'
import { hideTip, tip } from '../../lib/tooltip'

export interface FlowNode { key: string; x: number; y: number; w: number; h: number; name: string; amount: string; icon?: IconName; tone?: Tone; big?: boolean }
export interface FlowLink { key: string; from: string; to: string; value: number; color: string; tip: string }
const props = defineProps<{ nodes: readonly FlowNode[]; links: readonly FlowLink[]; scale: number; width: number; height: number; label: string }>()
const hov = ref<string | null>(null)
const curve = (x0: number, y0: number, x1: number, y1: number) => { const xm = (x0 + x1) / 2; return `M ${x0} ${y0.toFixed(1)} C ${xm} ${y0.toFixed(1)}, ${xm} ${y1.toFixed(1)}, ${x1} ${y1.toFixed(1)}` }
const paths = computed(() => {
  const by = Object.fromEntries(props.nodes.map((n) => [n.key, n]))
  const wOf = (v: number) => Math.max(2, v * props.scale)
  const outY: Record<string, number> = {}
  const inY: Record<string, number> = {}
  for (const n of props.nodes) {
    const so = props.links.filter((l) => l.from === n.key).reduce((t, l) => t + wOf(l.value), 0)
    const si = props.links.filter((l) => l.to === n.key).reduce((t, l) => t + wOf(l.value), 0)
    outY[n.key] = n.y + n.h / 2 - so / 2
    inY[n.key] = n.y + n.h / 2 - si / 2
  }
  return props.links.map((l) => {
    const w = wOf(l.value)
    const a = by[l.from]!
    const b = by[l.to]!
    const y0 = outY[l.from]! + w / 2
    const y1 = inY[l.to]! + w / 2
    outY[l.from]! += w
    inY[l.to]! += w
    return { ...l, d: curve(a.x + a.w, y0, b.x, y1), w: w.toFixed(1) }
  })
})
function enter(e: MouseEvent, k: string, text: string) {
  hov.value = k
  tip.target = null
  tip.text = text
  move(e)
}
function move(e: MouseEvent) { tip.x = e.clientX; tip.top = e.clientY - 12; tip.bottom = e.clientY + 20 }
function leave() { hov.value = null; hideTip() }
</script>

<template>
  <div class="dmap" style="overflow-x:auto;padding:4px 0 8px">
    <div class="flowbox" :style="{ position: 'relative', width: `${width}px`, height: `${height}px`, margin: '0 auto' }">
      <svg role="img" :aria-label="label" :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`"
        :style="{ position: 'absolute', left: 0, top: 0, width: `${width}px`, height: `${height}px`, overflow: 'visible', fill: 'none', strokeLinecap: 'butt', pointerEvents: 'none' }">
        <path v-for="p in paths" :key="p.key" :d="p.d" :stroke="p.color" :stroke-width="p.w" :stroke-opacity="hov ? (hov === p.key ? 0.92 : 0.1) : 0.4"
          style="pointer-events:visibleStroke" @mouseenter="enter($event, p.key, p.tip)" @mousemove="move" @mouseleave="leave" />
      </svg>
      <div v-for="n in nodes" :key="n.key" class="node" :style="{ left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px`, cursor: 'default', border: '1px solid var(--line-2)', background: 'var(--card)' }">
        <IconTile v-if="!n.big && n.icon" :icon="n.icon" :tone="n.tone" size="sm" />
        <span class="nt"><span class="nn">{{ n.name }}</span><b class="na" style="font-size:17px">{{ n.amount }}</b></span>
      </div>
    </div>
  </div>
</template>
