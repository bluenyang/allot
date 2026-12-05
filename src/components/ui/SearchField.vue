<script setup lang="ts">
// 찾기 칸 (spec 022 R-4, the design's "이름이나 금액으로 찾기"): a field with the search icon before the text, 40px, named
// by `label` (aria-label; the placeholder is only an example).
import Icon from './Icon.vue'

defineProps<{ label: string; placeholder?: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <label class="sfield"
    ><Icon name="search" /><input
      v-model="model"
      type="search"
      :aria-label="label"
      :placeholder="placeholder"
  /></label>
</template>
