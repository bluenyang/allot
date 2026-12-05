<script setup lang="ts">
// 머리 아래 줄 (spec 022 rule 1): the one row under a page head — the pills, the period and a hint on the left (default
// slot), the small buttons pushed to the right (`#actions`). It sits 8px closer to the head than the page gap.
</script>

<template>
  <div class="psub">
    <slot />
    <div
      v-if="$slots.actions"
      class="psa"
    >
      <slot name="actions" />
    </div>
  </div>
</template>
