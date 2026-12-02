<script setup lang="ts">
// 상자 구획 (board .sec): a part of the info panel: a small title (h3) and something on its right (a count).
defineProps<{ title: string }>()
</script>

<template>
  <div class="sec"><div class="sh"><h3>{{ title }}</h3><slot name="right" /></div><slot /></div>
</template>
