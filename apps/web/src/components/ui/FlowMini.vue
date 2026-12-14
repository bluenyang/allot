<script setup lang="ts">
// 휴대폰 두 단계 흐름도 (spec 022 D-3, the design's MFlow 분배 / 여유와 지출): one stage of the money flow on a phone. The
// head card on top (a kind line, the name, the amount, a badge before it: 주의 or 경고), then a bar on the left as
// tall as the money that leaves it, and one ribbon per item to its card on the right, as thick as its amount (all in the
// stage's `color`). The cards are buttons that pick (`selected`: a 2px brand border, aria-pressed); the picked card's
// ribbon (or every ribbon while the head is picked) is drawn strong. A card stands at least 56px high, taller for a
// large amount; names wrap between words, never cut.
import type { TagColor } from '@allot/core/data/types'
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import { TAG_CLASS } from './tag-color'
import { asText } from './tone'

export interface MiniCard {
  key: string
  kind?: string
  name: string
  amount: string
  value: number
  warn?: string
  /** spec 027 R-3: the tag colour of its account or outgo card — a 3px top edge */
  color?: TagColor
  /** the head's badge before its amount (the user's mock, 2026-12-10): 주의 (the warning) or 경고 (danger) */
  badge?: { text: string; tone: 'warn' | 'danger' }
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
    class="flex flex-col gap-2.5 rounded-card border border-line bg-card px-3 py-3.5 max-[760px]:px-2.5 max-[760px]:py-3"
    :aria-label="label"
  >
    <button
      class="relative flex min-h-15 w-full cursor-pointer items-center justify-between gap-2.5 rounded-[12px] border border-line bg-card px-3 py-2 text-left text-ink focus-visible:[outline:2px_solid_var(--brand)] focus-visible:outline-offset-2"
      type="button"
      :class="[
        {
          'on border-2! border-brand! shadow-[0_0_0_4px_var(--brand-bg)]': selected === head.key,
          'overflow-hidden': !!head.color,
        },
      ]"
      :aria-pressed="selected === head.key ? 'true' : 'false'"
      :data-node="head.key"
      @click="emit('pick', head.key)"
    >
      <span
        v-if="head.color"
        class="pointer-events-none absolute inset-x-0 top-0 h-0.75"
        :class="TAG_CLASS[head.color].edge"
        data-tag-edge
        aria-hidden="true"
      />
      <span class="flex min-w-0 flex-col items-start gap-0.5"
        ><small
          class="text-12 text-ink-3"
          v-if="head.kind"
          >{{ head.kind }}</small
        ><b class="text-15 font-bold wrap-anywhere break-keep">{{ head.name }}</b></span
      >
      <span class="flex items-center gap-1.5">
        <small
          v-if="head.badge"
          data-badge
          class="inline-flex h-4.5 flex-none items-center rounded-[9px] px-1.5 text-11 font-bold whitespace-nowrap"
          :class="
            head.badge.tone === 'danger'
              ? 'bg-danger-soft text-danger'
              : 'bg-warn-soft text-warn-ink'
          "
          >{{ head.badge.text }}</small
        >
        <b
          class="text-17 font-bold whitespace-nowrap tabular-nums"
          :class="head.amountColor ?? 'text-ink'"
          >{{ head.amount }}</b
        >
      </span>
    </button>
    <div
      v-if="rows.cards.length"
      class="relative"
      :style="{ height: `${rows.height}px` }"
    >
      <svg
        width="70"
        :height="rows.height"
        :viewBox="`0 0 70 ${rows.height}`"
        aria-hidden="true"
        class="absolute top-0 left-0"
      >
        <rect
          x="0"
          :y="barTop"
          width="22"
          :height="Math.max(3, rows.bar)"
          rx="5"
          class="fill-current"
          :class="asText(color)"
          :style="{ fillOpacity: head.warn || head.badge ? 0.35 : 1 }"
        />
        <path
          v-for="r in rows.cards"
          :key="r.key"
          :d="ribbon(r)"
          class="fill-current"
          :class="asText(color)"
          :style="{ fillOpacity: hot(r.key) ? 0.6 : 0.28 }"
        />
      </svg>
      <button
        class="absolute right-0 left-17.5 box-border flex cursor-pointer items-center justify-between gap-2 rounded-[12px] border border-line bg-card px-3 py-0 text-left text-ink focus-visible:[outline:2px_solid_var(--brand)] focus-visible:outline-offset-2"
        v-for="r in rows.cards"
        :key="r.key"
        v-tip="r.tip ?? null"
        type="button"
        :class="[
          {
            'on border-2! border-brand! shadow-[0_0_0_4px_var(--brand-bg)]': selected === r.key,
            'border! border-dashed! border-warn! bg-warn-soft!': r.dashed,
            'overflow-hidden': !!r.color,
          },
        ]"
        :data-node="r.key"
        :aria-pressed="selected === r.key ? 'true' : 'false'"
        :style="{ top: `${r.y}px`, minHeight: `${r.h}px` }"
        @click="emit('pick', r.key)"
      >
        <span
          v-if="r.color"
          class="pointer-events-none absolute inset-x-0 top-0 h-0.75"
          :class="TAG_CLASS[r.color].edge"
          data-tag-edge
          aria-hidden="true"
        />
        <span class="flex min-w-0 flex-col items-start gap-0.5"
          ><b class="text-14 font-bold wrap-anywhere break-keep">{{ r.name }}</b
          ><small
            class="text-12 text-ink-3"
            v-if="r.kind"
            >{{ r.kind }}</small
          ></span
        >
        <b
          class="text-14 font-bold whitespace-nowrap tabular-nums"
          :class="r.warn ? 'text-warn-ink' : (r.amountColor ?? asText(color))"
          >{{ r.amount }}</b
        >
      </button>
    </div>
  </section>
</template>
