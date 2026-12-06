<script setup lang="ts">
// 요약 칸 (board .kv): two small tiles side by side, a name, a value (17 · 800) and a line.
defineProps<{ items: readonly { k: string; v: string; x?: string }[] }>()
</script>

<template>
  <div
    data-testid="kv-tiles"
    class="grid grid-cols-2 gap-2.5"
  >
    <div
      v-for="x in items"
      :key="x.k"
      class="flex flex-col gap-0.5 rounded-[8px] bg-soft px-3 py-2.5"
    >
      <span
        data-testid="kv-k"
        class="text-12 font-semibold text-ink-3"
        >{{ x.k }}</span
      ><span
        data-testid="kv-v"
        class="m-0 text-17 font-extrabold tracking-[-0.01em] tabular-nums"
        >{{ x.v }}</span
      ><small
        v-if="x.x"
        class="text-11 text-ink-3"
        >{{ x.x }}</small
      >
    </div>
  </div>
</template>
