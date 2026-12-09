<script setup lang="ts">
// 흐름 띠 (board KPI · 차트 > 흐름 띠, _ribbons): cards placed on a map and ribbons between them. A ribbon is as thick as
// its amount, in the colour of where it goes; hovering one darkens it alone and shows its tooltip at the pointer.
// The first card (`big`) is a plain card; the others carry an icon tile in their meaning colours.
// `pick` (자금 흐름, spec 021): every card is a button that picks it (`selected`: a 2px brand border, aria-pressed);
// `hi` holds the ribbons drawn strong while a card is picked (the others go faint). A card's name takes two lines at
// most, broken between words, and has the drawn tooltip with the whole name; `sub` is a small second line (a kind, a
// date); `dashed` a card that needs something (the warning border); `bad` an amount below zero (warning ink).
// The design's card (spec 022 R-4, 자금 흐름): a node with a `kind` line (통장 · 생활, 지출 · 구독) shows no icon tile — the
// kind small on top, the name, the amount in `amountColor`; `warn` (모자람) gives it the warning ground and border, the
// word only for a screen reader. `cols` puts column titles (수입 · 통장 · 지출) above the map at their x.
// A map wider than its box scrolls sideways; the hidden side fades, and a button counts the columns past the right
// edge and brings them in (user, 2026-12-08: the columns of a transfer chain were out of sight with no sign of them).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import { t } from '../../i18n'
import { hideTip, tip } from '../../lib/tooltip'
import { type FlowLink as Link, type FlowNode as Node, ribbonPaths } from './flow-ribbons'
import FlowCard from './FlowCard.vue'
import Icon from './Icon.vue'
import { asStroke } from './tone'

export type FlowNode = Node
export type FlowLink = Link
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
const paths = computed(() => ribbonPaths(props.nodes, props.links, props.scale))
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
// ---------- the sideways scroll: what is past each edge ----------
const box = ref<HTMLElement | null>(null)
const left = ref(0)
const seen = ref(0)
const full = ref(0)
function measure() {
  const el = box.value
  if (!el) return
  left.value = el.scrollLeft
  seen.value = el.clientWidth
  full.value = el.scrollWidth
}
let ro: ResizeObserver | null = null
onMounted(() => {
  measure()
  ro = new ResizeObserver(measure)
  if (box.value) ro.observe(box.value)
})
onBeforeUnmount(() => ro?.disconnect())
/** Where the map starts inside the scroll box (it is centred when it fits). */
const offset = computed(() => Math.max((full.value - props.width) / 2, 0))
const atLeft = computed(() => left.value > 1)
const atRight = computed(() => left.value + seen.value < full.value - 1)
/** The columns whose right edge is past the box's right edge. */
const hidden = computed(() =>
  atRight.value
    ? (props.cols ?? []).filter((c) => offset.value + c.x + c.w > left.value + seen.value + 1)
    : [],
)
function more() {
  const c = hidden.value[0]
  const el = box.value
  if (!el) return
  const to = c ? offset.value + c.x + c.w - el.clientWidth + 16 : el.scrollWidth
  el.scrollTo({ left: Math.max(to, el.scrollLeft + 1), behavior: 'smooth' })
}
</script>

<template>
  <div class="relative max-[760px]:hidden!">
    <div
      ref="box"
      class="overflow-x-auto px-0 pt-1 pb-2"
      data-flow-scroll
      @scroll.passive="measure"
    >
      <div
        v-if="cols?.length"
        class="relative mx-auto mt-0 mb-1.5 h-5.5 text-12 font-semibold text-ink-3"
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
        class="group-data-dsys/dsys:relative group-data-dsys/dsys:mx-auto group-data-dsys/dsys:my-0 group-data-dsys/dsys:h-97 group-data-dsys/dsys:w-172.5"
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
            class="[pointer-events:visibleStroke] [transition:stroke-opacity_0.12s_ease]"
            v-for="p in paths"
            :key="p.key"
            :d="p.d"
            :class="asStroke(p.color)"
            :stroke-width="p.w"
            :stroke-opacity="opacity(p.key)"
            :data-link="p.key"
            @mouseenter="enter($event, p.key, p.tip)"
            @mousemove="move"
            @mouseleave="leave"
          />
        </svg>
        <FlowCard
          v-for="n in nodes"
          :key="n.key"
          :n="n"
          :pick="pick"
          :selected="selected"
          @pick="emit('pick', n.key)"
        />
      </div>
    </div>
    <div
      v-if="atLeft"
      class="pointer-events-none absolute inset-y-0 left-0 w-10 bg-linear-to-r from-card to-transparent"
      aria-hidden="true"
    />
    <div
      v-if="atRight"
      class="pointer-events-none absolute inset-y-0 right-0 w-16 bg-linear-to-l from-card to-transparent"
      aria-hidden="true"
    />
    <button
      v-if="atRight"
      type="button"
      class="absolute top-0 right-0 inline-flex h-7 items-center gap-1 rounded-full border border-line bg-card px-2.5 text-12 font-semibold text-ink-2 shadow-sm hover:bg-hover"
      data-flow-more
      @click="more"
    >
      {{ hidden.length ? t('kit.moreCols', { n: hidden.length }) : t('kit.moreRight') }}
      <Icon
        name="chev-r"
        :size="14"
      />
    </button>
  </div>
</template>
