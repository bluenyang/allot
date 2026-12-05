<script setup lang="ts">
// 스위치 (board .swb): on/off, role switch; its name is the aria-label (the text beside it is for the eye).
defineProps<{ label: string; disabled?: boolean }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <button
    class="swb"
    type="button"
    role="switch"
    :aria-checked="model ? 'true' : 'false'"
    :aria-label="label"
    :disabled="disabled"
    @click="model = !model"
  >
    <i aria-hidden="true" />
  </button>
</template>
