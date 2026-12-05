<script setup lang="ts">
// 아이콘 버튼 (board .ib): an icon-only button. Its name is the aria-label and the drawn tooltip (never `title`).
// Round ground on hover, colour only: plain (ink 3), pri (brand), danger (red on hover), on (filled brand: a view that
// is on). `head`: the page head's 42×42 bordered button (PageHead's CSV). `pressed` / `expanded` set aria-pressed / aria-expanded (brand pale ground). sm = 32px.
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import type { IconName } from './icons'

const props = defineProps<{
  icon: IconName
  label: string
  kind?: 'pri' | 'danger' | 'on'
  sm?: boolean
  head?: boolean
  /** a toggle's state (aria-pressed); leave out for a plain button */
  pressed?: 'true' | 'false'
  /** what it opens (aria-expanded) */
  expanded?: 'true' | 'false'
  disabled?: boolean
  /** a tooltip other than the name (e.g. why it is off) */
  tip?: string
}>()
defineEmits<{ click: [e: MouseEvent] }>()
const cls = computed(() => ['ib', props.kind, { sm: props.sm, head: props.head }])
</script>

<template>
  <button
    v-tip="tip ?? label"
    type="button"
    :class="cls"
    :aria-label="label"
    :aria-pressed="pressed"
    :aria-expanded="expanded"
    :aria-disabled="disabled ? 'true' : undefined"
    @click="
      (e) => {
        if (!disabled) $emit('click', e)
      }
    "
  >
    <Icon :name="icon" />
  </button>
</template>
