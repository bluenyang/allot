<script setup lang="ts">
// 뜻 알약 (board .kpill): a meaning's pale ground and ink, optional icon (13px) before the text. `tip` makes it a
// focusable image with the drawn tooltip (board "표시에도").
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import type { IconName } from './icons'
import { ink, soft, type Tone } from './tone'

const props = defineProps<{ tone?: Tone | 'brand' | 'none'; icon?: IconName; tip?: string }>()
const colours = computed(() =>
  props.tone === 'brand'
    ? { background: 'var(--brand-bg)', color: 'var(--brand)' }
    : props.tone && props.tone !== 'none'
      ? { background: soft(props.tone), color: ink(props.tone) }
      : { background: 'var(--pale)', color: 'var(--ink-2)' },
)
</script>

<template>
  <span
    v-tip="tip"
    class="kpill"
    :style="colours"
    :tabindex="tip ? 0 : undefined"
    :role="tip ? 'img' : undefined"
    :aria-label="tip"
    ><Icon
      v-if="icon"
      :name="icon" /><slot
  /></span>
</template>
