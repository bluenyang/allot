<script setup lang="ts">
// 결과 상자 (board .box2): what changes with this value — a name, the value (coloured), a line.
defineProps<{ label: string; value: string; color?: string; hint?: string }>()
</script>

<template>
  <div
    class="box2 flex flex-col gap-1.5 rounded-[8px] border border-brand-line bg-sel px-3.5 py-3 text-14"
  >
    <div
      data-testid="sh"
      class="sh flex items-baseline justify-between gap-2.5"
    >
      <span class="text-label">{{ label }}</span
      ><b
        class="tabular-nums"
        :style="{ color: color ?? 'var(--ink)' }"
        >{{ value }}</b
      >
    </div>
    <small
      v-if="hint"
      class="text-12 text-ink-3 [.dlg_&]:text-13"
      >{{ hint }}</small
    >
  </div>
</template>
