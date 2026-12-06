<script setup lang="ts">
// 메모 (board .note2): grey (good to know) or `warn` (cannot be undone, or needs a check).
defineProps<{ warn?: boolean }>()
</script>

<template>
  <p
    :class="[
      'm-0 rounded-[8px] px-3 py-2.5 text-13 leading-normal',
      warn ? 'border border-warn-line bg-warn-box text-warn-ink' : 'bg-tile text-label',
    ]"
  >
    <slot />
  </p>
</template>
