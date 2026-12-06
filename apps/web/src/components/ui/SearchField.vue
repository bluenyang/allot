<script setup lang="ts">
// 찾기 칸 (spec 022 R-4, the design's "이름이나 금액으로 찾기"): a field with the search icon before the text, 40px, named
// by `label` (aria-label; the placeholder is only an example). Other attributes (a role, aria-*, key handlers) go to
// the input; `class` and `style` stay on the box.
import { computed, useAttrs } from 'vue'

import Icon from './Icon.vue'

defineOptions({ inheritAttrs: false })
defineProps<{ label: string; placeholder?: string }>()
const model = defineModel<string>({ required: true })
const attrs = useAttrs()
const inner = computed(() =>
  Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'class' && k !== 'style')),
)
</script>

<template>
  <label
    :class="[
      'box-border flex h-10 w-70 max-w-full items-center gap-2 rounded-[10px] border border-line bg-field px-3 py-0 text-ink-3 focus-within:border-brand **:data-ic:size-4 max-[760px]:group-data-hbar/hbar:w-full',
      attrs.class,
    ]"
    :style="attrs.style as never"
    ><Icon name="search" /><input
      v-bind="inner"
      class="min-w-0 flex-1 border-0 bg-transparent text-14 text-ink outline-none [font:inherit]"
      v-model="model"
      type="search"
      :aria-label="label"
      :placeholder="placeholder"
  /></label>
</template>
