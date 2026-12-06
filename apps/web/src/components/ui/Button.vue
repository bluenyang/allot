<script setup lang="ts">
// 버튼 (board 버튼 · 입력 > 버튼): height 36 · small 32 · in a dialog 40 · on the login card 44 (by place, kit.css).
// Kinds: plain, pri (the one main button of a screen head), ghost (취소), bad (지우기: red outline), danger (only what
// cannot be undone: filled red). `brand` is the ghost button in brand green the board uses for 이번 달로 / 오늘.
// An icon goes before the text (16px, gap 6). `head`: a page head's button (PageHead only): one fixed width (120px), the
// label cut with … (the whole label in the tooltip) if it ever runs out of room. With `to` it is a router link, with `href` a link.
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { ELL, vEll } from '../../lib/ell'
import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import type { IconName } from './icons'

const props = defineProps<{
  kind?: 'pri' | 'ghost' | 'bad' | 'danger'
  sm?: boolean
  brand?: boolean
  icon?: IconName
  iconEnd?: IconName
  type?: 'button' | 'submit'
  disabled?: boolean
  to?: RouteLocationRaw
  href?: string
  tip?: string
  head?: boolean
}>()
// One class per meaning: the kind picks the colours, `sm` / `head` the size; the `group-data-*` classes are the places the
// button sits in (a dialog, the login card, a toast, …), which set their own height or width.
const BASE =
  'inline-flex items-center justify-center gap-1.5 py-0 border whitespace-nowrap no-underline disabled:cursor-not-allowed disabled:opacity-50 **:data-ic:size-4 group-data-dlg/dlg:h-10 group-data-toast/toast:h-8 group-data-toast/toast:border-ink-2 group-data-toast/toast:bg-transparent group-data-toast/toast:text-tip-ink group-data-toast/toast:hover:bg-transparent group-data-lbody/lbody:h-11 group-data-lbody/lbody:w-full group-data-lbody/lbody:text-15 max-[760px]:group-data-rcb/rcb:min-h-11 max-[760px]:group-data-pc2-f/pc2-f:min-h-11 [[data-setrule]>&]:self-start group-data-lacts/lacts:flex-1'
const KIND = {
  plain: 'border-line bg-card font-medium text-ink hover:bg-hover',
  pri: 'border-brand bg-brand font-semibold text-on-brand',
  ghost: 'border-transparent bg-transparent font-medium text-ink-2',
  brand: 'border-transparent bg-transparent font-bold text-brand',
  bad: 'border-warn-line bg-card font-medium text-warn-ink hover:bg-warn-box',
  danger: 'border-warn-ink bg-warn-ink font-semibold text-on-danger',
}
const cls = computed(() => [
  BASE,
  KIND[props.kind ?? (props.brand ? 'brand' : 'plain')],
  props.sm
    ? 'h-8.5 rounded-[8px] px-3 text-13 group-data-dlg/dlg:px-4 group-data-dlg/dlg:text-14'
    : props.head
      ? 'h-10.5 rounded-ctl px-3'
      : 'h-10.5 rounded-ctl px-4',
  props.head && 'w-30 flex-none overflow-hidden',
])
</script>

<template>
  <RouterLink
    v-if="to"
    v-tip="tip"
    :to="to"
    :class="cls"
    :data-kind="kind"
    ><Icon
      v-if="icon"
      :name="icon" /><span
      v-if="head"
      v-ell
      :class="[
        ELL,
        'min-w-0 group-data-bsrc2/bsrc2:text-12 group-data-bsrc2/bsrc2:font-semibold group-data-bsrc2/bsrc2:text-ink-3',
      ]"
      ><slot /></span
    ><slot v-else /><Icon
      v-if="iconEnd"
      :name="iconEnd"
  /></RouterLink>
  <a
    v-else-if="href"
    v-tip="tip"
    :href="href"
    :class="cls"
    :data-kind="kind"
    ><Icon
      v-if="icon"
      :name="icon" /><span
      v-if="head"
      v-ell
      :class="[
        ELL,
        'min-w-0 group-data-bsrc2/bsrc2:text-12 group-data-bsrc2/bsrc2:font-semibold group-data-bsrc2/bsrc2:text-ink-3',
      ]"
      ><slot /></span
    ><slot v-else /><Icon
      v-if="iconEnd"
      :name="iconEnd"
  /></a>
  <button
    v-else
    v-tip="tip"
    :type="type ?? 'button'"
    :class="cls"
    :data-kind="kind"
    :disabled="disabled"
  >
    <Icon
      v-if="icon"
      :name="icon"
    /><span
      v-if="head"
      v-ell
      :class="[
        ELL,
        'min-w-0 group-data-bsrc2/bsrc2:text-12 group-data-bsrc2/bsrc2:font-semibold group-data-bsrc2/bsrc2:text-ink-3',
      ]"
      ><slot /></span
    ><slot v-else /><Icon
      v-if="iconEnd"
      :name="iconEnd"
    />
  </button>
</template>
