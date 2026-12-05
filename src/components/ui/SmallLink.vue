<script setup lang="ts">
// 작은 링크 (board .slink, "돈의 흐름 →"): a link to another screen, 12px brand, no underline.
import { RouterLink, type RouteLocationRaw } from 'vue-router'

defineProps<{ to: RouteLocationRaw }>()
</script>

<template>
  <RouterLink
    class="slink"
    :to="to"
    ><slot /> →</RouterLink
  >
</template>
