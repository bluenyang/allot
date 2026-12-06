<script setup lang="ts">
// 개수 (board .cnt): a small count after a name; `warn` = the warning pale ground (대기 중인 변경 in the sidebar).
defineProps<{ n: number | string; warn?: boolean }>()
</script>

<template>
  <span
    data-testid="count"
    :class="[
      'rounded-full px-1.75 py-0 text-11 font-semibold tabular-nums',
      warn ? 'bg-warn-soft text-warn-ink' : 'bg-pale text-ink-2',
    ]"
    >{{ n }}</span
  >
</template>
