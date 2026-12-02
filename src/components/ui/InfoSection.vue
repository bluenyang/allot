<script setup lang="ts">
// A section of an info box (spec 019 S-6, kit `.sec`): a small title with an optional right part, then rows.
defineProps<{ title?: string }>()
</script>

<template>
  <section class="sec">
    <div v-if="title || $slots.right" class="sh"><h3>{{ title }}</h3><slot name="right" /></div>
    <slot />
  </section>
</template>

<style>
.fpanel .sec,.sec{display:flex;flex-direction:column;gap:8px;padding:14px 16px;border-bottom:1px solid var(--divider)}
.sec .sh{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.sec h3{margin:0;font-size:13px;font-weight:600;color:var(--text-2)}
</style>
