<script setup lang="ts">
// Empty state (spec 019 S-6, kit `.empty2`): a round icon, a sentence, and an optional action in the slot.
import Icon from '../Icon.vue'

defineProps<{ icon?: string; text: string }>()
</script>

<template>
  <div class="empty2" role="status">
    <span v-if="icon" class="tile" aria-hidden="true"><Icon :name="icon" :size="22" /></span>
    <p>{{ text }}</p>
    <slot />
  </div>
</template>

<style>
.empty2{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:28px 16px;text-align:center;color:var(--muted)}
.empty2 p{margin:0}
.empty2 .tile{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;background:var(--fill);color:var(--subtle)}
</style>
