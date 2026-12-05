<script setup lang="ts">
// 요약 줄 (board .sumline): what a dialog is about in one line — the name · its line, a small label and the amount.
defineProps<{ name: string; sub?: string; label?: string; value: string }>()
</script>

<template>
  <div class="sumline">
    <span style="flex-grow: 1; min-width: 0"
      ><b>{{ name }}</b> <span
        v-if="sub"
        class="hint"
        >· {{ sub }}</span
      ></span
    ><span
      v-if="label"
      class="hint"
      >{{ label }}</span
    ><b class="num">{{ value }}</b>
  </div>
</template>
