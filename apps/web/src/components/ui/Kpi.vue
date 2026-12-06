<script setup lang="ts">
// KPI 칸 (board KPI · 차트 > .kp): a round icon in its meaning colours, the name small, the amount large (never cut),
// then either two small part lines (여유: 보내고 남음 · 이 달 지출) or the lines of a 4-up tile, a link at the top right
// (조정 →) or an edit icon button. On a phone the tile is one line (kit.css). A line is short (12 · 600, the same in
// every tile); one with a `tip` keeps its longer sentence in the drawn tooltip (dotted underline, hover or Tab).
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import IconButton from './IconButton.vue'
import type { IconName } from './icons'
import { ink, soft, type Tone } from './tone'

const props = defineProps<{
  icon: IconName
  tone: Tone
  label: string
  value: string
  /** the amount's colour (default: the tone's ink) */
  valueTone?: Tone | 'ink'
  parts?: readonly [string, string]
  lines?: readonly (string | { text: string; tip: string })[]
  link?: { label: string; to: RouteLocationRaw }
  edit?: string
}>()
defineEmits<{ edit: [] }>()
const line = (l: string | { text: string; tip: string }) =>
  typeof l === 'string' ? { text: l, tip: '' } : l
const vfg = computed(() =>
  props.valueTone === 'ink' ? 'text-ink' : ink(props.valueTone ?? props.tone),
)
</script>

<template>
  <div
    class="kp relative flex flex-wrap items-center gap-2.5 gap-y-1.5 rounded-[10px] bg-tile px-3 py-2.5 group-data-wk/wk:min-w-0 max-[760px]:px-2.5 max-[760px]:py-1.5 [.dsys_.is-phone_.wk.n4_&]:px-2.5 [.dsys_.is-phone_.wk.n4_&]:py-1.5 [.wk.n4_&]:block [.wk.n4_&]:px-3 [.wk.n4_&]:py-2.5 max-[760px]:[.wk.n4_&]:flex"
  >
    <span
      :class="[soft(tone), ink(tone)]"
      class="ki grid h-9 w-9 flex-none place-items-center rounded-full max-[760px]:h-7.5 max-[760px]:w-7.5 [.dsys_.is-phone_.wk.n4_&]:static [.dsys_.is-phone_.wk.n4_&]:h-7.5 [.dsys_.is-phone_.wk.n4_&]:w-7.5 [.wk.n4_&]:absolute [.wk.n4_&]:top-2 [.wk.n4_&]:left-2.5 [.wk.n4_&]:h-6 [.wk.n4_&]:w-6 max-[760px]:[.wk.n4_&]:static"
      ><Icon
        class="[.wk.n4_.ki_&]:h-3.5 [.wk.n4_.ki_&]:w-3.5"
        :name="icon"
    /></span>
    <span
      class="kt flex min-w-min [flex:1_1_0] flex-col group-data-wk/wk:min-w-0 group-data-wk/wk:flex-1 max-[760px]:flex-1 max-[760px]:flex-row max-[760px]:items-center max-[760px]:justify-between max-[760px]:gap-2 max-[760px]:group-data-wk/wk:flex-wrap max-[760px]:group-data-wk/wk:gap-x-2 [.dsys_.is-phone_&]:gap-2 [.dsys_.is-phone_.kp:has(.kparts)_&]:flex-wrap [.dsys_.is-phone_.kp:has(.kparts)_&]:gap-y-0 [.dsys_.is-phone_.wk_&]:flex-row [.dsys_.is-phone_.wk_&]:flex-wrap [.dsys_.is-phone_.wk_&]:items-center [.dsys_.is-phone_.wk_&]:justify-between [.dsys_.is-phone_.wk_&]:gap-x-2 max-[760px]:[.kp:has(.kparts)_&]:flex-wrap max-[760px]:[.kp:has(.kparts)_&]:gap-y-0"
    >
      <small
        class="overflow-visible! text-12 font-semibold wrap-anywhere [text-overflow:clip]! whitespace-normal! text-ink-3 max-[760px]:first:[flex:0_0_auto] max-[760px]:first:break-keep [.dsys_.is-phone_.kp:has(.kl)_.kt_&]:pr-0 [.dsys_.is-phone_.kp:has(>_.kbtn)_.kt_&]:first:pr-0 [.dsys_.is-phone_.wk.n4_.kt_&]:min-h-0 [.dsys_.is-phone_.wk.n4_.kt_&]:pl-0 [.dsys_.is-phone_.wk.n4_.kt_&]:leading-[1.5] [.kp:has(.kl)_.kt_&]:pr-11.5 max-[760px]:[.kp:has(.kl)_.kt_&]:pr-0 [.kp:has(>_.kbtn)_.kt_&]:first:pr-7.5 max-[760px]:[.kp:has(>_.kbtn)_.kt_&]:first:pr-0 [.wk.n4_.kt_&]:block [.wk.n4_.kt_&]:min-h-6 [.wk.n4_.kt_&]:pl-7.5 [.wk.n4_.kt_&]:leading-6 max-[760px]:[.wk.n4_.kt_&]:min-h-0 max-[760px]:[.wk.n4_.kt_&]:pl-0 max-[760px]:[.wk.n4_.kt_&]:leading-[1.5]"
        >{{ label }}</small
      ><b
        :class="vfg"
        class="overflow-visible! text-20 leading-[1.25] font-extrabold tracking-[-0.02em] [text-overflow:clip]! whitespace-nowrap! tabular-nums max-[760px]:group-data-kpis/kpis:text-16! [.dsys_.is-phone_.kpis_&]:text-16! [.dsys_.is-phone_.wk_.kt_&]:text-16 max-[760px]:[.wk_.kt_&]:text-16 [.wk.n4_.kt_&]:text-19"
        >{{ value }}</b
      >
      <small
        v-if="parts"
        class="kparts flex! flex-col overflow-visible! text-11! leading-[1.35] font-semibold wrap-anywhere [text-overflow:clip]! whitespace-nowrap! text-ink-3 tabular-nums max-[760px]:[flex:1_1_100%] max-[760px]:flex-row! max-[760px]:gap-2.5 max-[760px]:first:[flex:0_0_auto] max-[760px]:first:break-keep [.dsys_.is-phone_&]:[flex:1_1_100%] [.dsys_.is-phone_&]:flex-row! [.dsys_.is-phone_&]:gap-2.5 [.dsys_.is-phone_.kp:has(.kl)_.kt_&]:pr-0 [.dsys_.is-phone_.kp:has(>_.kbtn)_.kt_&]:first:pr-0 [.dsys_.is-phone_.wk.n4_.kt_&]:min-h-0 [.dsys_.is-phone_.wk.n4_.kt_&]:pl-0 [.dsys_.is-phone_.wk.n4_.kt_&]:leading-[1.5] [.kp:has(.kl)_.kt_&]:pr-0 max-[760px]:[.kp:has(.kl)_.kt_&]:pr-0 [.kp:has(>_.kbtn)_.kt_&]:first:pr-7.5 max-[760px]:[.kp:has(>_.kbtn)_.kt_&]:first:pr-0 [.wk.n4_.kt_&]:min-h-6 [.wk.n4_.kt_&]:pl-7.5 [.wk.n4_.kt_&]:leading-6 max-[760px]:[.wk.n4_.kt_&]:min-h-0 max-[760px]:[.wk.n4_.kt_&]:pl-0 max-[760px]:[.wk.n4_.kt_&]:leading-[1.5]"
        ><span class="overflow-visible! wrap-anywhere [text-overflow:clip]! whitespace-normal!">{{
          parts[0]
        }}</span
        ><span class="overflow-visible! wrap-anywhere [text-overflow:clip]! whitespace-normal!">{{
          parts[1]
        }}</span></small
      >
      <template
        v-for="(l, i) in (lines ?? []).map(line)"
        :key="i"
      >
        <span
          v-if="l.tip"
          v-tip="l.tip"
          class="[cursor:help] self-start overflow-visible! rounded-[2px] text-12 leading-[1.5] font-semibold wrap-anywhere [text-overflow:clip]! whitespace-normal! text-ink-3 underline-offset-3 outline-none [text-decoration:underline_dotted] group-data-wk/wk:block group-data-wk/wk:min-h-4.5 focus-visible:shadow-[0_0_0_2px_var(--ink)] max-[760px]:group-data-wk/wk:[flex:1_1_100%]"
          tabindex="0"
          >{{ l.text }}</span
        >
        <span
          v-else
          class="overflow-visible! text-12 leading-[1.5] font-semibold wrap-anywhere [text-overflow:clip]! whitespace-normal! text-ink-3 group-data-wk/wk:block group-data-wk/wk:min-h-4.5 max-[760px]:group-data-wk/wk:[flex:1_1_100%]"
          >{{ l.text }}</span
        >
      </template>
    </span>
    <IconButton
      v-if="edit"
      class="kbtn absolute top-1.5 right-1.5 m-0 ml-auto max-[760px]:static [.dsys_.is-phone_.kp>&]:static"
      icon="pencil"
      kind="pri"
      sm
      :label="edit"
      @click="$emit('edit')"
    />
    <RouterLink
      v-if="link"
      class="kl absolute top-2.25 right-3 text-12 font-semibold whitespace-nowrap no-underline max-[760px]:static max-[760px]:ml-1 [.dsys_.is-phone_.kp_&]:static [.dsys_.is-phone_.kp_&]:ml-1"
      :to="link.to"
      >{{ link.label }}</RouterLink
    >
  </div>
</template>
