<script setup lang="ts">
// 머리 아래 줄 (spec 022 rule 1): the one row under a page head — the pills, the period and a hint on the left (default
// slot), the small buttons pushed to the right (`#actions`). It sits 8px closer to the head than the page gap.
</script>

<template>
  <div class="-mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-2">
    <slot />
    <div
      v-if="$slots.actions"
      class="ml-auto flex flex-wrap items-center gap-2"
    >
      <slot name="actions" />
    </div>
  </div>
</template>
