<script setup lang="ts">
// 카드 그리드 (spec 023 R-5): the body of a screen with no fixed right-side box — cards in 3 columns on a wide screen
// (`cols` 2 for two), 2 under 1200px, 1 on a phone. A child with class `wide` takes the whole row.
defineProps<{ cols?: 2 | 3; label?: string }>()
</script>

<template>
  <div :class="['cgrid', `c${cols ?? 3}`]" :role="label ? 'group' : undefined" :aria-label="label"><slot /></div>
</template>
