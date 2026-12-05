<script setup lang="ts">
// 설정 줄 (board .srow): the name and its explanation on the left, the control on the right; it applies at once.
defineProps<{ title: string; desc?: string; titleId?: string }>()
</script>

<template>
  <div class="srow">
    <div class="sl"><b :id="titleId">{{ title }}</b><small v-if="desc">{{ desc }}</small></div>
    <div class="sc"><slot /></div>
  </div>
</template>
