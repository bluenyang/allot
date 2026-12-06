<script setup lang="ts">
// 본 데이터 (board .src): the data the answer read, as small links.
import { RouterLink, type RouteLocationRaw } from 'vue-router'

defineProps<{ label: string; items: readonly { label: string; to: RouteLocationRaw }[] }>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5 text-12 text-ink-3">
    <span>{{ label }}</span
    ><RouterLink
      v-for="x in items"
      :key="x.label"
      :to="x.to"
      class="inline-flex h-6 items-center rounded-[12px] border border-line bg-card px-2 py-0 font-semibold text-ink-2 no-underline hover:border-brand hover:text-brand"
      >{{ x.label }}</RouterLink
    >
  </div>
</template>
