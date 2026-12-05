<script setup lang="ts">
// 요약 칸 (board .kv): two small tiles side by side, a name, a value (17 · 800) and a line.
defineProps<{ items: readonly { k: string; v: string; x?: string }[] }>()
</script>

<template>
  <div class="kv">
    <div
      v-for="x in items"
      :key="x.k"
    >
      <span class="k">{{ x.k }}</span><span class="v">{{ x.v }}</span
      ><small v-if="x.x">{{ x.x }}</small>
    </div>
  </div>
</template>
