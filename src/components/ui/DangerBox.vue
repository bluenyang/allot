<script setup lang="ts">
// 위험 구역 (board .dangerbox): an action that cannot be undone — the name in red, what it does, the (bad) button.
defineProps<{ title: string; text: string }>()
</script>

<template>
  <div
    class="flex items-center gap-3 rounded-[8px] border border-warn-line bg-warn-box px-3.5 py-3"
  >
    <span class="flex min-w-0 flex-1 flex-col gap-0.5 text-13 text-label"
      ><b class="text-warn-ink">{{ title }}</b>{{ text }}</span
    ><slot />
  </div>
</template>
