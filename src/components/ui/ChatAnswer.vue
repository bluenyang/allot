<script setup lang="ts">
// 답 (board .ma): the assistant's answer — the AI tile, the text, then what goes with it (a proposal card, the data it
// read). `typing`: the three dots while it writes.
import IconTile from './IconTile.vue'

defineProps<{ typing?: boolean; typingLabel?: string }>()
</script>

<template>
  <div class="ma">
    <IconTile
      icon="sparkles"
      tone="brand"
    />
    <div class="mb">
      <span
        v-if="typing"
        class="dots"
        role="status"
        :aria-label="typingLabel"
        ><i /><i /><i
      /></span>
      <template v-else
        ><div class="mt"><slot /></div>
        <slot name="extra"
      /></template>
    </div>
  </div>
</template>
