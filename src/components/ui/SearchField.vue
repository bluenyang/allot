<script setup lang="ts">
// 찾기 칸 (spec 022 R-4, the design's "이름이나 금액으로 찾기"): a field with the search icon before the text, 40px, named
// by `label` (aria-label; the placeholder is only an example).
import Icon from './Icon.vue'

defineProps<{ label: string; placeholder?: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <label
    class="box-border flex h-10 w-70 max-w-full items-center gap-2 rounded-[10px] border border-line bg-field px-3 py-0 text-ink-3 focus-within:border-brand [&_.ic]:size-4 max-[760px]:[.hbar_&]:w-full"
    ><Icon name="search" /><input
      class="min-w-0 flex-1 border-0 bg-transparent text-14 text-ink outline-none [font:inherit]"
      v-model="model"
      type="search"
      :aria-label="label"
      :placeholder="placeholder"
  /></label>
</template>
