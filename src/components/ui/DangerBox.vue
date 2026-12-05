<script setup lang="ts">
// 위험 구역 (board .dangerbox): an action that cannot be undone — the name in red, what it does, the (bad) button.
defineProps<{ title: string; text: string }>()
</script>

<template>
  <div class="dangerbox">
    <span><b>{{ title }}</b>{{ text }}</span><slot />
  </div>
</template>
