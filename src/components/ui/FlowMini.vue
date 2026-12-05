<script setup lang="ts">
// 휴대폰 두 단계 흐름도 (spec 022 D-3, the design's MFlow 분배 / 여유와 지출): one stage of the money flow on a phone. The
// head card on top (a kind line, the name, the amount; `warn`: the warning ground and a badge), then a bar on the left as
// tall as the money that leaves it, and one ribbon per item to its card on the right, as thick as its amount (all in the
// stage's `color`). The cards are buttons that pick (`selected`: a 2px brand border, aria-pressed); the picked card's
// ribbon (or every ribbon while the head is picked) is drawn strong. A card stands at least 56px high, taller for a
// large amount; names wrap between words, never cut.
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'

export interface MiniCard {
  key: string
  kind?: string
  name: string
  amount: string
  value: number
  warn?: string
  amountColor?: string
  dashed?: boolean
  tip?: string
}
const props = defineProps<{
  head: MiniCard
  items: readonly MiniCard[]
  color: string
  label: string
  selected?: string | null
}>()
const emit = defineEmits<{ pick: [key: string] }>()

const GAP = 12
const MIN = 56
/** px per won: the bar is at most 360px, and no ribbon thicker than 150px */
const k = computed(() => {
  const total = props.items.reduce((a, x) => a + Math.max(0, x.value), 0)
  const max = Math.max(0, ...props.items.map((x) => x.value))
  return total > 0 ? Math.min(360 / total, 150 / max) : 0
})
const rows = computed(() => {
  let y = 0
  let barY = 0
  const out = props.items.map((x) => {
    const w = Math.max(3, Math.max(0, x.value) * k.value)
    const h = Math.max(MIN, Math.round(w + 16))
    const r = { ...x, y, h, w, from: barY, to: y + (h - w) / 2 }
    y += h + GAP
    barY += w
    return r
  })
  return { cards: out, height: Math.max(0, y - GAP), bar: barY }
})
/** the bar starts so that it sits in the middle of the cards' height */
const barTop = computed(() => Math.max(0, (rows.value.height - rows.value.bar) / 2))
const ribbon = (r: { from: number; to: number; w: number }) => {
  const x1 = 22
  const x2 = 70
  const m = (x1 + x2) / 2
  const t1 = barTop.value + r.from
  return `M${x1} ${t1} C${m} ${t1} ${m} ${r.to} ${x2} ${r.to} L${x2} ${r.to + r.w} C${m} ${r.to + r.w} ${m} ${t1 + r.w} ${x1} ${t1 + r.w} Z`
}
const hot = (key: string) => props.selected === key || props.selected === props.head.key
</script>

<template>
  <section
    class="fmini"
    :aria-label="label"
  >
    <button
      type="button"
      :class="['fmh', { on: selected === head.key, warn: !!head.warn }]"
      :aria-pressed="selected === head.key ? 'true' : 'false'"
      :data-node="head.key"
      @click="emit('pick', head.key)"
    >
      <span class="fmt"><small v-if="head.kind">{{ head.kind }}</small><b>{{ head.name }}</b></span>
      <span class="fmv">
        <span
          v-if="head.warn"
          class="fwarn"
          ><Icon
            name="alert"
            :size="13"
          />{{ head.warn }}</span
        >
        <b
          class="num"
          :style="{ color: head.warn ? 'var(--warn-ink)' : (head.amountColor ?? 'var(--ink)') }"
          >{{ head.amount }}</b
        >
      </span>
    </button>
    <div
      v-if="rows.cards.length"
      class="fmmap"
      :style="{ height: `${rows.height}px` }"
    >
      <svg
        width="70"
        :height="rows.height"
        :viewBox="`0 0 70 ${rows.height}`"
        aria-hidden="true"
        class="fmsvg"
      >
        <rect
          x="0"
          :y="barTop"
          width="22"
          :height="Math.max(3, rows.bar)"
          rx="5"
          :style="{ fill: color, fillOpacity: head.warn ? 0.35 : 1 }"
        />
        <path
          v-for="r in rows.cards"
          :key="r.key"
          :d="ribbon(r)"
          :style="{ fill: color, fillOpacity: hot(r.key) ? 0.6 : 0.28 }"
        />
      </svg>
      <button
        v-for="r in rows.cards"
        :key="r.key"
        v-tip="r.tip ?? null"
        type="button"
        :class="['fmc', { on: selected === r.key, dashed: r.dashed }]"
        :data-node="r.key"
        :aria-pressed="selected === r.key ? 'true' : 'false'"
        :style="{ top: `${r.y}px`, minHeight: `${r.h}px` }"
        @click="emit('pick', r.key)"
      >
        <span class="fmt"><b>{{ r.name }}</b><small v-if="r.kind">{{ r.kind }}</small></span>
        <b
          class="num"
          :style="{ color: r.warn ? 'var(--warn-ink)' : (r.amountColor ?? color) }"
          >{{ r.amount }}</b
        >
      </button>
    </div>
  </section>
</template>
