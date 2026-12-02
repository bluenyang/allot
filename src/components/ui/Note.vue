<script setup lang="ts">
// 메모 (board .note2): grey (good to know) or `warn` (cannot be undone, or needs a check).
defineProps<{ warn?: boolean }>()
</script>

<template>
  <p :class="['note2', { warn }]"><slot /></p>
</template>
