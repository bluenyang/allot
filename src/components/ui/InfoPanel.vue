<script setup lang="ts">
// 정보 상자 (board 목록 · 상자 > .fpanel, 360px): on the right of a screen, it only shows the details of the chosen row
// (no forms: editing is the row's pencil → a big dialog). Title, sections, and a foot line with a link.
defineProps<{ title: string; label?: string }>()
</script>

<template>
  <aside class="card fpanel" :aria-label="label ?? title">
    <div class="ph"><h2 style="margin:0;font-size:16px;flex-grow:1;padding:4px 0">{{ title }}</h2><slot name="actions" /></div>
    <slot />
    <div v-if="$slots.foot" class="foot" style="flex-wrap:wrap"><slot name="foot" /></div>
  </aside>
</template>
