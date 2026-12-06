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
      ? 'size-7.5 rounded-[8px] [&_.ic]:size-4'
      : 'size-9 rounded-[10px] [&_.ic]:size-5',
)
</script>

<template>
  <span
    :class="[
      'grid flex-none place-items-center [.ph_&]:mt-0.5',
      sizes,
      colours,
      '[.trow_&]:size-7.5 [.trow_&]:rounded-[8px] [.trow_&]:[&_.ic]:size-4.25',
      '[.ipf_&]:size-11 [.ipf_&]:rounded-[12px] [.ipf_&]:[&_.ic]:size-6',
      '[.empty2_&]:size-12 [.empty2_&]:rounded-full',
      '[.ma_&]:size-8 [.ma_&]:rounded-full max-[760px]:[.ma_&]:size-6.5 [.ma_&]:[&_.ic]:size-4.25',
    ]"
    ><Icon
      :name="icon"
      :size="size === 'lg' ? 24 : undefined"
  /></span>
</template>
