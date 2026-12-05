<script setup lang="ts">
// 여러 줄 입력칸 (the kit's input, .in, as a textarea): the memo of every editor dialog. The input's border, ground and
// focus; at least two lines (64px; 84px with 15px text inside a dialog), taller by dragging its corner (kit.css).
// No length of its own: the API decides what is valid, as for the one-line input.
defineProps<{
  id?: string
  placeholder?: string
  rows?: number
  invalid?: boolean
  describedby?: string
  disabled?: boolean
}>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <textarea
    :id="id"
    v-model="model"
    class="in ta"
    :rows="rows ?? 2"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-invalid="invalid ? 'true' : undefined"
    :aria-describedby="describedby"
  />
</template>
