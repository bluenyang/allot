<script setup lang="ts">
// 말줄임 (spec 022 rule 9): a name or line cut with "…" when it runs out of room, the whole text in the drawn tooltip
// only when it is cut (`lines` 2: two lines, then "…"). In a table the name cell is the flexible one (`td[data-nmc]`).
import { ELL, ELL2, vEll } from '../../lib/ell'

defineProps<{ text: string; lines?: 1 | 2; tag?: string }>()
</script>

<template>
  <component
    :is="tag ?? 'span'"
    v-ell="lines ?? 1"
    :class="(lines ?? 1) > 1 ? ELL2 : ELL"
    >{{ text }}</component
  >
</template>
