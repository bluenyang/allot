<script setup lang="ts">
// 아이콘 칸 (board .tile): a meaning's pale ground with the icon in its ink. 36px (icon 20) · sm 30 (16) · lg 44 (24,
// the icon picker's tile). Without a tone: the brand pale ground (the AI tile).
import { computed } from 'vue'

import Icon from './Icon.vue'
import type { IconName } from './icons'
import { BRAND_CLASS, NONE_CLASS, TONE_CLASS, type Tone } from './tone'

const props = defineProps<{
  icon: IconName
  tone?: Tone | 'brand' | 'none'
  size?: 'sm' | 'lg'
}>()
const colours = computed(() =>
  props.tone === 'brand' || !props.tone
    ? BRAND_CLASS.chip
    : props.tone === 'none'
      ? NONE_CLASS.chip
      : TONE_CLASS[props.tone].chip,
)
// lg: the board's own 44px tile (.dsys .tile.lg / .ipf .tile), icon 24
const sizes = computed(() =>
  props.size === 'lg'
    ? 'size-11 rounded-[12px]'
    : props.size === 'sm'
      ? 'size-7.5 rounded-[8px] **:data-ic:size-4'
      : 'size-9 rounded-[10px] **:data-ic:size-5',
)
</script>

<template>
  <span
    :class="[
      'grid flex-none place-items-center group-data-ph/ph:mt-0.5',
      sizes,
      colours,
      'group-data-trow/trow:size-7.5 group-data-trow/trow:rounded-[8px] group-data-trow/trow:**:data-ic:size-4.25',
      'group-data-ipf/ipf:size-11 group-data-ipf/ipf:rounded-[12px] group-data-ipf/ipf:**:data-ic:size-6',
      'group-data-empty2/empty2:size-12 group-data-empty2/empty2:rounded-full',
      'group-data-ma/ma:size-8 group-data-ma/ma:rounded-full group-data-ma/ma:**:data-ic:size-4.25 max-[760px]:group-data-ma/ma:size-6.5',
    ]"
    ><Icon
      :name="icon"
      :size="size === 'lg' ? 24 : undefined"
  /></span>
</template>
