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
    data-kp
    class="group/kp relative flex flex-wrap items-center gap-2.5 gap-y-1.5 rounded-[10px] bg-tile px-3 py-2.5 group-data-wk/wk:block group-data-wk/wk:min-w-0 group-data-wk/wk:px-3 group-data-wk/wk:py-2.5 group-data-wk/wk:group-data-phone/phone:px-2.5 group-data-wk/wk:group-data-phone/phone:py-1.5 max-[760px]:px-2.5 max-[760px]:py-1.5 max-[760px]:group-data-wk/wk:flex"
  >
    <span
      :class="[soft(tone), ink(tone)]"
      class="grid h-9 w-9 flex-none place-items-center rounded-full group-data-wk/wk:absolute group-data-wk/wk:top-2 group-data-wk/wk:left-2.5 group-data-wk/wk:h-6 group-data-wk/wk:w-6 group-data-wk/wk:group-data-phone/phone:static group-data-wk/wk:group-data-phone/phone:h-7.5 group-data-wk/wk:group-data-phone/phone:w-7.5 max-[760px]:h-7.5 max-[760px]:w-7.5 max-[760px]:group-data-wk/wk:static"
      ><Icon
        class="group-data-wk/wk:h-3.5 group-data-wk/wk:w-3.5"
        :name="icon"
    /></span>
    <span
      class="flex min-w-min [flex:1_1_0] flex-col group-data-phone/phone:gap-2 group-has-[[data-kparts]]/kp:group-data-phone/phone:flex-wrap group-has-[[data-kparts]]/kp:group-data-phone/phone:gap-y-0 group-data-wk/wk:min-w-0 group-data-wk/wk:flex-1 group-data-wk/wk:group-data-phone/phone:flex-row group-data-wk/wk:group-data-phone/phone:flex-wrap group-data-wk/wk:group-data-phone/phone:items-center group-data-wk/wk:group-data-phone/phone:justify-between group-data-wk/wk:group-data-phone/phone:gap-x-2 max-[760px]:flex-1 max-[760px]:flex-row max-[760px]:items-center max-[760px]:justify-between max-[760px]:gap-2 max-[760px]:group-has-[[data-kparts]]/kp:flex-wrap max-[760px]:group-has-[[data-kparts]]/kp:gap-y-0 max-[760px]:group-data-wk/wk:flex-wrap max-[760px]:group-data-wk/wk:gap-x-2"
    >
      <small
        class="overflow-visible! text-12 font-semibold wrap-anywhere [text-overflow:clip]! whitespace-normal! text-ink-3 group-has-[[data-kl]]/kp:pr-11.5 group-has-[[data-kl]]/kp:group-data-phone/phone:pr-0 group-data-wk/wk:block group-data-wk/wk:min-h-6 group-data-wk/wk:pl-7.5 group-data-wk/wk:leading-6 group-data-wk/wk:group-data-phone/phone:min-h-0 group-data-wk/wk:group-data-phone/phone:pl-0 group-data-wk/wk:group-data-phone/phone:leading-[1.5] group-has-[>[data-kbtn]]/kp:first:pr-7.5 group-has-[>[data-kbtn]]/kp:group-data-phone/phone:first:pr-0 max-[760px]:group-has-[[data-kl]]/kp:pr-0 max-[760px]:group-data-wk/wk:min-h-0 max-[760px]:group-data-wk/wk:pl-0 max-[760px]:group-data-wk/wk:leading-[1.5] max-[760px]:first:[flex:0_0_auto] max-[760px]:first:break-keep max-[760px]:group-has-[>[data-kbtn]]/kp:first:pr-0"
        >{{ label }}</small
      ><b
        :class="vfg"
        class="overflow-visible! text-20 leading-[1.25] font-extrabold tracking-[-0.02em] [text-overflow:clip]! whitespace-nowrap! tabular-nums group-data-kpis/kpis:group-data-phone/phone:text-16! group-data-wk/wk:text-19 group-data-wk/wk:group-data-phone/phone:text-16 max-[760px]:group-data-kpis/kpis:text-16!"
        >{{ value }}</b
      >
      <small
        v-if="parts"
        data-kparts
        class="flex! flex-col overflow-visible! text-11! leading-[1.35] font-semibold wrap-anywhere [text-overflow:clip]! whitespace-nowrap! text-ink-3 tabular-nums group-has-[[data-kl]]/kp:pr-0 group-data-phone/phone:[flex:1_1_100%] group-data-phone/phone:flex-row! group-data-phone/phone:gap-2.5 group-has-[[data-kl]]/kp:group-data-phone/phone:pr-0 group-data-wk/wk:min-h-6 group-data-wk/wk:pl-7.5 group-data-wk/wk:leading-6 group-data-wk/wk:group-data-phone/phone:min-h-0 group-data-wk/wk:group-data-phone/phone:pl-0 group-data-wk/wk:group-data-phone/phone:leading-[1.5] group-has-[>[data-kbtn]]/kp:first:pr-7.5 group-has-[>[data-kbtn]]/kp:group-data-phone/phone:first:pr-0 max-[760px]:[flex:1_1_100%] max-[760px]:flex-row! max-[760px]:gap-2.5 max-[760px]:group-has-[[data-kl]]/kp:pr-0 max-[760px]:group-data-wk/wk:min-h-0 max-[760px]:group-data-wk/wk:pl-0 max-[760px]:group-data-wk/wk:leading-[1.5] max-[760px]:first:[flex:0_0_auto] max-[760px]:first:break-keep max-[760px]:group-has-[>[data-kbtn]]/kp:first:pr-0"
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
      data-kbtn
      class="absolute top-1.5 right-1.5 m-0 ml-auto max-[760px]:static [[data-kp]>&]:group-data-phone/phone:static"
      icon="pencil"
      kind="pri"
      sm
      :label="edit"
      @click="$emit('edit')"
    />
    <RouterLink
      v-if="link"
      data-kl
      class="absolute top-2.25 right-3 text-12 font-semibold whitespace-nowrap no-underline group-data-kp/kp:group-data-phone/phone:static group-data-kp/kp:group-data-phone/phone:ml-1 max-[760px]:static max-[760px]:ml-1"
      :to="link.to"
      >{{ link.label }}</RouterLink
    >
  </div>
</template>
