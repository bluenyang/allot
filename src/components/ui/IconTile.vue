<script setup lang="ts">
// 아이콘 칸 (board .tile): a meaning's pale ground with the icon in its ink. 36px (icon 20) · sm 30 (16) · lg 44 (24,
// the icon picker's tile). Without a tone: the brand pale ground (the AI tile).
import { computed } from 'vue'

import Icon from './Icon.vue'
import type { IconName } from './icons'
import { ink, soft, type Tone } from './tone'

const props = defineProps<{
  icon: IconName
  tone?: Tone | 'brand' | 'none'
  size?: 'sm' | 'lg'
}>()
const colours = computed(() =>
  props.tone === 'brand' || !props.tone
    ? { background: 'var(--brand-bg)', color: 'var(--brand)' }
    : props.tone === 'none'
      ? { background: 'var(--c-none-bg)', color: 'var(--c-none-ink)' }
      : { background: soft(props.tone), color: ink(props.tone) },
)
// lg: the board's own 44px tile rule (.dsys .tile.lg / .ipf .tile)
const lg = { width: '44px', height: '44px', borderRadius: '12px' }
</script>

<template>
  <span
    :class="['tile', { sm: size === 'sm' }]"
    :style="{ ...colours, ...(size === 'lg' ? lg : {}) }"
    ><Icon
      :name="icon"
      :size="size === 'lg' ? 24 : undefined"
  /></span>
</template>
