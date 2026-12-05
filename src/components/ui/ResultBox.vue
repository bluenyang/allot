<script setup lang="ts">
// 결과 상자 (board .box2): what changes with this value — a name, the value (coloured), a line.
defineProps<{ label: string; value: string; color?: string; hint?: string }>()
</script>

<template>
  <div class="box2">
    <div class="sh">
      <span>{{ label }}</span
      ><b
        class="num"
        :style="{ color: color ?? 'var(--ink)' }"
        >{{ value }}</b
      >
    </div>
    <small
      v-if="hint"
      class="hint"
      >{{ hint }}</small
    >
  </div>
</template>
