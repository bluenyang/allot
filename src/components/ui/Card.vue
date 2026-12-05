<script setup lang="ts">
// 카드 (board .card/.ch): a white box with a 6px corner and a line; its head has the title (15 · 600), an optional line
// under it and actions on the right. `settings`: the settings card (.scard) whose rows are SettingsRow.
defineProps<{ title?: string; desc?: string; settings?: boolean; label?: string }>()
</script>

<template>
  <section :class="['card', { scard: settings }]" :aria-label="label ?? title">
    <div v-if="title" class="ch"><div style="flex:1;min-width:0"><h2>{{ title }}</h2><p v-if="desc" style="margin:2px 0 0;font-size:12px;color:var(--ink-3);font-weight:400">{{ desc }}</p></div><slot name="actions" /></div>
    <slot />
  </section>
</template>
