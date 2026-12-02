<script setup lang="ts">
// 화면 머리 (board K-page .phead): the screen name (20 · 700), what sits beside it (a pill, a picker), a line under it.
defineProps<{ title: string; desc?: string }>()
</script>

<template>
  <div class="phead"><h1>{{ title }}</h1><slot /><p v-if="desc">{{ desc }}</p></div>
</template>
