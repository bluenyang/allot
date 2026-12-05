<script setup lang="ts">
// 입력칸 (board .in): 40px outside a dialog, 44px (15px text) inside one (kit.css). Several lines: TextArea.
defineProps<{
  id?: string
  placeholder?: string
  type?: string
  invalid?: boolean
  describedby?: string
  autocomplete?: string
  mono?: boolean
  maxlength?: number
}>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <input
    :id="id"
    v-model="model"
    :class="['in', { mono }]"
    :type="type ?? 'text'"
    :placeholder="placeholder"
    :aria-invalid="invalid ? 'true' : undefined"
    :aria-describedby="describedby"
    :autocomplete="autocomplete"
    :maxlength="maxlength"
  />
</template>
