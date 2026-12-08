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
// One class per meaning: the kind picks the colours (plain ink 3, pri brand, danger red on hover, on filled brand), `sm`
// 32px, `head` the page head's bordered square. In a dialog (`group-data-dlg/dlg`) the button is 40px.
const BASE =
  'inline-grid flex-none cursor-pointer place-items-center rounded-full border-0 p-0 [transition:background-color_0.12s_ease,color_0.12s_ease] group-data-dlg/dlg:size-10 group-data-racts/racts:aria-disabled:cursor-default group-data-racts/racts:aria-disabled:opacity-38 group-data-racts/racts:aria-disabled:hover:bg-transparent group-data-racts/racts:aria-disabled:hover:text-ink-3 group-data-toast/toast:text-line-2 group-data-toast/toast:hover:bg-label group-data-toast/toast:hover:text-on-label'
const KIND = {
  plain:
    'bg-transparent text-ink-3 hover:bg-ibh hover:text-ink active:bg-iba aria-pressed:bg-brand-soft aria-pressed:text-brand aria-pressed:hover:bg-brand-soft aria-pressed:hover:text-brand aria-expanded:bg-brand-soft aria-expanded:text-brand aria-expanded:hover:bg-brand-soft aria-expanded:hover:text-brand',
  pri: 'bg-transparent text-brand hover:bg-brand-soft hover:text-brand-h active:bg-iba group-data-racts/racts:text-ink-3 group-data-racts/racts:hover:text-ink aria-pressed:bg-brand-soft aria-pressed:text-brand aria-pressed:hover:bg-brand-soft aria-pressed:hover:text-brand aria-expanded:bg-brand-soft aria-expanded:text-brand aria-expanded:hover:bg-brand-soft aria-expanded:hover:text-brand',
  danger:
    'bg-transparent text-ink-3 hover:bg-danger-soft hover:text-danger active:bg-iba group-data-racts/racts:hover:text-ink aria-pressed:bg-brand-soft aria-pressed:text-brand aria-pressed:hover:bg-brand-soft aria-pressed:hover:text-brand aria-expanded:bg-brand-soft aria-expanded:text-brand aria-expanded:hover:bg-brand-soft aria-expanded:hover:text-brand',
  on: 'bg-brand text-on-brand hover:bg-brand-h group-data-racts/racts:text-ink-3 group-data-racts/racts:hover:text-ink',
}
const cls = computed(() =>
  props.head
    ? 'inline-grid size-10.5 flex-none cursor-pointer place-items-center rounded-[10px] border border-line bg-card p-0 text-ink-2 [transition:background-color_0.12s_ease,color_0.12s_ease] hover:bg-hover hover:text-ink **:data-ic:size-4.5 **:data-ic:stroke-[1.8]'
    : [BASE, KIND[props.kind ?? 'plain'], props.sm ? 'size-8 **:data-ic:size-[17px]' : 'size-9'],
)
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
