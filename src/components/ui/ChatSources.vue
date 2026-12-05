<script setup lang="ts">
// 본 데이터 (board .src): the data the answer read, as small links.
import { RouterLink, type RouteLocationRaw } from 'vue-router'

defineProps<{ label: string; items: readonly { label: string; to: RouteLocationRaw }[] }>()
</script>

<template>
  <div class="src">
    <span>{{ label }}</span
    ><RouterLink
      v-for="x in items"
      :key="x.label"
      :to="x.to"
      >{{ x.label }}</RouterLink
    >
  </div>
</template>
