<script setup lang="ts">
// 흐름 띠 (board KPI · 차트 > 흐름 띠, _ribbons): cards placed on a map and ribbons between them. A ribbon is as thick as
// its amount, in the colour of where it goes; hovering one darkens it alone and shows its tooltip at the pointer.
// The first card (`big`) is a plain card; the others carry an icon tile in their meaning colours.
// `pick` (자금 흐름, spec 021): every card is a button that picks it (`selected`: a 2px brand border, aria-pressed);
// `hi` holds the ribbons drawn strong while a card is picked (the others go faint). A card's name takes two lines at
// most, broken between words, and has the drawn tooltip with the whole name; `sub` is a small second line (a kind, a
// date); `dashed` a card that needs something (the warning border); `bad` an amount below zero (warning ink).
// The design's card (spec 022 R-4, 자금 흐름): a node with a `kind` line (통장 · 생활, 지출 · 구독) shows no icon tile — the
// kind small on top, the name, the amount in `amountColor`; `warn` (모자람) gives it the warning ground and border and a
// badge with the alert icon. `cols` puts column titles (수입 · 통장 · 지출) above the map at their x.
import { computed, ref } from 'vue'

import { hideTip, tip, vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import type { IconName } from './icons'
import IconTile from './IconTile.vue'
import type { Tone } from './tone'

export interface FlowNode {
  key: string
  x: number
  y: number
  w: number
  h: number
  name: string
  amount: string
  icon?: IconName
  tone?: Tone
  big?: boolean
  sub?: string
  dashed?: boolean
  bad?: boolean
  aria?: string
  kind?: string
  warn?: string
  amountColor?: string
  /** a short state after the amount (an income: 예상 / 받음) */
  tag?: string
  /** what the card is (수입 · 통장 · 지출), small at its top right */
  type?: string
  /** an account card (mock 2026-12-06): what came in and what is left, each a row, in place of the one amount */
  rows?: readonly { label: string; value: string; color?: string; strong?: boolean }[]
}
export interface FlowLink {
  key: string
  from: string
  to: string
  value: number
  color: string
  tip: string
}
const props = defineProps<{
  nodes: readonly FlowNode[]
  links: readonly FlowLink[]
  scale: number
  width: number
  height: number
  label: string
  pick?: boolean
  selected?: string | null
  hi?: ReadonlySet<string> | null
  cols?: readonly { x: number; w: number; label: string }[]
}>()
const emit = defineEmits<{ pick: [key: string] }>()
const hov = ref<string | null>(null)
const curve = (x0: number, y0: number, x1: number, y1: number) => {
  const xm = (x0 + x1) / 2
  return `M ${x0} ${y0.toFixed(1)} C ${xm} ${y0.toFixed(1)}, ${xm} ${y1.toFixed(1)}, ${x1} ${y1.toFixed(1)}`
}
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
  return props.links
    .filter((l) => by[l.from] && by[l.to])
    .map((l) => {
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
const opacity = (k: string) =>
  hov.value ? (hov.value === k ? 0.92 : 0.1) : props.hi ? (props.hi.has(k) ? 0.92 : 0.12) : 0.6
function enter(e: MouseEvent, k: string, text: string) {
  hov.value = k
  tip.target = null
  tip.text = text
  move(e)
}
function move(e: MouseEvent) {
  tip.x = e.clientX
  tip.top = e.clientY - 12
  tip.bottom = e.clientY + 20
}
function leave() {
  hov.value = null
  hideTip()
}
/** an amount keeps its size while it fits the card and gets smaller when it would not (amounts are never cut) */
const amountPx = (n: FlowNode) =>
  Math.max(
    11,
    Math.min(
      n.kind !== undefined ? 15 : 17,
      Math.floor(
        (n.w - 26 - (!n.big && n.icon && n.kind === undefined ? 40 : 0)) / (n.amount.length * 0.62),
      ),
    ),
  )
const border = (n: FlowNode) =>
  props.pick && props.selected === n.key
    ? '2px solid var(--brand)'
    : n.dashed
      ? '1px dashed var(--warn)'
      : n.warn
        ? '1px solid var(--warn)'
        : n.kind !== undefined
          ? '1px solid var(--line)'
          : '1px solid var(--line-2)'
const ground = (n: FlowNode) => (n.dashed || n.warn ? 'var(--warn-bg)' : 'var(--card)')
</script>

<template>
  <div
    class="dmap max-[760px]:hidden!"
    style="overflow-x: auto; padding: 4px 0 8px"
  >
    <div
      v-if="cols?.length"
      class="fcols relative mx-auto mt-0 mb-1.5 h-5.5 text-12 font-semibold text-ink-3"
      :style="{ width: `${width}px` }"
      aria-hidden="true"
    >
      <span
        class="absolute top-0"
        v-for="c in cols"
        :key="c.label + c.x"
        :style="{ left: `${c.x}px`, width: `${c.w}px` }"
        >{{ c.label }}</span
      >
    </div>
    <div
      class="flowbox"
      :style="{
        position: 'relative',
        width: `${width}px`,
        height: `${height}px`,
        margin: '0 auto',
      }"
    >
      <svg
        role="img"
        :aria-label="label"
        :width="width"
        :height="height"
        :viewBox="`0 0 ${width} ${height}`"
        :style="{
          position: 'absolute',
          left: 0,
          top: 0,
          width: `${width}px`,
          height: `${height}px`,
          overflow: 'visible',
          fill: 'none',
          strokeLinecap: 'butt',
          pointerEvents: 'none',
        }"
      >
        <path
          class="[transition:stroke-opacity_0.12s_ease]"
          v-for="p in paths"
          :key="p.key"
          :d="p.d"
          :stroke="p.color"
          :stroke-width="p.w"
          :stroke-opacity="opacity(p.key)"
          :data-link="p.key"
          style="pointer-events: visibleStroke"
          @mouseenter="enter($event, p.key, p.tip)"
          @mousemove="move"
          @mouseleave="leave"
        />
      </svg>
      <component
        :is="pick ? 'button' : 'div'"
        v-for="n in nodes"
        :key="n.key"
        class="absolute flex cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-14 leading-[1.3] text-ink hover:border-brand!"
        :class="{
          'focus-visible:[outline:2px_solid_var(--brand)] focus-visible:outline-offset-2': pick,
          'items-start! rounded-[12px]!': n.kind !== undefined,
        }"
        :type="pick ? 'button' : undefined"
        :data-node="n.key"
        :aria-pressed="pick ? (selected === n.key ? 'true' : 'false') : undefined"
        :aria-label="pick ? (n.aria ?? `${n.name} ${n.amount}`) : undefined"
        :style="{
          left: `${n.x}px`,
          top: `${n.y}px`,
          width: `${n.w}px`,
          height: `${n.h}px`,
          cursor: pick ? 'pointer' : 'default',
          border: border(n),
          padding: pick && selected === n.key ? '9px 11px' : undefined,
          background: ground(n),
        }"
        @click="pick && emit('pick', n.key)"
      >
        <IconTile
          v-if="!n.big && n.icon && n.kind === undefined"
          :icon="n.icon"
          :tone="n.tone"
          size="sm"
        />
        <span
          v-if="n.kind !== undefined"
          class="flex min-w-0 flex-1 flex-col gap-0.75"
        >
          <span
            v-if="n.warn"
            class="flex items-center justify-between gap-1.5"
            ><span
              class="inline-flex items-center gap-0.75 text-12 font-bold whitespace-nowrap text-warn-ink"
              ><Icon
                name="alert"
                :size="12"
              />{{ n.warn }}</span
            ></span
          >
          <span class="fknr flex min-w-0 items-start gap-1.5"
            ><span
              v-tip="n.name"
              class="min-w-0 [flex:1_1_auto] overflow-hidden text-14 font-bold tracking-[-0.01em] text-ellipsis whitespace-nowrap text-ink"
              >{{ n.name }}</span
            ><small
              v-if="n.type"
              class="ml-auto flex-none text-11 leading-4.5 font-semibold text-ink-3"
              >{{ n.type }}</small
            ></span
          >
          <span
            v-if="n.rows"
            class="frows mt-0.5 flex flex-col gap-0.25"
            ><span
              class="flex min-w-0 items-baseline justify-between gap-1.5"
              v-for="r in n.rows"
              :key="r.label"
              :class="{ st: r.strong }"
              ><small class="text-11 font-semibold whitespace-nowrap text-ink-3">{{
                r.label
              }}</small
              ><b
                class="text-13 font-bold whitespace-nowrap tabular-nums [.frows_.st_&]:text-15 [.frows_.st_&]:font-extrabold"
                :style="r.color ? { color: r.color } : undefined"
                >{{ r.value }}</b
              ></span
            ></span
          >
          <span
            v-else
            class="fknr flex min-w-0 items-start gap-1.5"
            style="align-items: center"
            ><b
              class="text-20 leading-[1.2] font-extrabold tracking-[-0.02em] text-ink tabular-nums"
              :style="{
                fontSize: `${amountPx(n)}px`,
                whiteSpace: 'nowrap',
                color: n.bad || n.warn ? 'var(--warn-ink)' : (n.amountColor ?? 'var(--ink)'),
              }"
              >{{ n.amount }}</b
            ><small
              v-if="n.tag"
              class="mt-0.25 flex-none rounded-[8px] border border-dashed border-line-2 px-1.5 py-0 text-11 leading-4 font-semibold text-ink-3"
              >{{ n.tag }}</small
            ></span
          >
          <small
            v-if="!n.rows && n.sub"
            class="overflow-hidden text-12 font-semibold text-ellipsis whitespace-nowrap text-ink-3"
            >{{ n.sub }}</small
          >
        </span>
        <span
          v-else
          class="flex min-w-0 flex-1 flex-col gap-0.75"
        >
          <span
            v-tip="pick ? n.name : null"
            class="overflow-hidden text-14 font-semibold tracking-[-0.01em] text-ellipsis whitespace-nowrap text-ink-2"
            :class="{
              '[display:-webkit-box] leading-[1.25] wrap-anywhere break-keep whitespace-normal! [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [line-clamp:2]':
                pick,
            }"
            >{{ n.name }}</span
          >
          <small
            v-if="n.sub"
            class="overflow-hidden text-12 font-semibold text-ellipsis whitespace-nowrap text-ink-3"
            >{{ n.sub }}</small
          >
          <b
            class="text-20 leading-[1.2] font-extrabold tracking-[-0.02em] text-ink tabular-nums"
            :style="{
              fontSize: `${amountPx(n)}px`,
              whiteSpace: 'nowrap',
              ...(n.bad ? { color: 'var(--warn-ink)' } : {}),
            }"
            >{{ n.amount }}</b
          >
        </span>
      </component>
    </div>
  </div>
</template>
