<script setup lang="ts">
// 뜻 알약 (board .kpill): a meaning's pale ground and ink, optional icon (13px) before the text. `tip` makes it a
// focusable image with the drawn tooltip (board "표시에도").
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import type { IconName } from './icons'
import { BRAND_CLASS, TONE_CLASS, type Tone } from './tone'

const props = defineProps<{ tone?: Tone | 'brand' | 'none'; icon?: IconName; tip?: string }>()
const colours = computed(() =>
  props.tone === 'brand'
    ? BRAND_CLASS.chip
    : props.tone && props.tone !== 'none'
      ? TONE_CLASS[props.tone].chip
      : 'bg-pale text-ink-2',
)
</script>

<template>
  <span
    v-tip="tip"
    data-testid="pill"
    :class="[
      'inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap **:data-ic:size-3.25',
      colours,
    ]"
    :tabindex="tip ? 0 : undefined"
    :role="tip ? 'img' : undefined"
    :aria-label="tip"
    ><Icon
      v-if="icon"
      :name="icon" /><slot
  /></span>
</template>
