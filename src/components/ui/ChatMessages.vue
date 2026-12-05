<script setup lang="ts">
// AI 대화 (board 틀 · 화면 부품 > AI 대화 부품): the conversation in a card; new messages are announced (aria-live).
</script>

<template>
  <div
    class="msgs"
    aria-live="polite"
  >
    <slot />
  </div>
</template>
