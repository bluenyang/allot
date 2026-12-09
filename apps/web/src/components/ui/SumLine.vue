<script setup lang="ts">
// 요약 줄 (board .sumline): what a dialog is about in one line — the name · its line, a small label and the amount.
defineProps<{ name: string; sub?: string; label?: string; value: string }>()
</script>

<template>
  <div
    class="flex items-center gap-2.5 rounded-[8px] border border-line bg-hover px-3.5 py-3 text-14"
  >
    <span class="min-w-0 grow"
      ><b>{{ name }}</b> <span
        v-if="sub"
        class="text-12 text-ink-3 group-data-dlg/dlg:text-13"
        >· {{ sub }}</span
      ></span
    ><span
      v-if="label"
      class="text-12 text-ink-3 group-data-dlg/dlg:text-13"
      >{{ label }}</span
    ><b class="tabular-nums">{{ value }}</b>
  </div>
</template>
