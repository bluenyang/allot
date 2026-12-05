<script setup lang="ts">
// 스위치 (board .swb): on/off, role switch; its name is the aria-label (the text beside it is for the eye).
defineProps<{ label: string; disabled?: boolean }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <button
    class="group relative h-6 w-10 flex-none cursor-pointer rounded-[12px] border-0 bg-line-2 p-0 [transition:background-color_0.12s_ease] disabled:cursor-not-allowed disabled:opacity-45 aria-checked:bg-brand"
    type="button"
    role="switch"
    :aria-checked="model ? 'true' : 'false'"
    :aria-label="label"
    :disabled="disabled"
    @click="model = !model"
  >
    <i
      aria-hidden="true"
      class="absolute top-0.75 left-0.75 size-4.5 rounded-full bg-card shadow-[0_1px_2px_var(--sh-20)] [transition:left_0.12s_ease] group-aria-checked:left-4.75"
    />
  </button>
</template>
