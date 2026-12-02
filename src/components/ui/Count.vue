<script setup lang="ts">
// 개수 (board .cnt): a small count after a name; `warn` = the warning pale ground (대기 중인 변경 in the sidebar).
defineProps<{ n: number | string; warn?: boolean }>()
</script>

<template>
  <span :class="['cnt', 'num', { acc: warn }]">{{ n }}</span>
</template>
