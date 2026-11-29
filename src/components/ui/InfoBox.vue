<script setup lang="ts">
// Info box (spec 019 S-6, kit `.fpanel`): the right column of a page. It only shows — never a form; a change
// opens a big dialog. A head (title, optional hint and `head` slot), sections (<InfoSection>) and an optional foot.
defineProps<{ title: string; hint?: string; label?: string }>()
</script>

<template>
  <aside class="fpanel card" :aria-label="label ?? title">
    <div class="ph"><div class="pht"><h2>{{ title }}</h2><p v-if="hint" class="hint">{{ hint }}</p></div><slot name="head" /></div>
    <slot />
    <div v-if="$slots.foot" class="foot"><slot name="foot" /></div>
  </aside>
</template>

<style>
.fpanel{flex:0 1 360px;min-width:0;display:flex;flex-direction:column;font-size:14px;background:var(--panel);border:1px solid var(--border);border-radius:var(--r-card)}
.fpanel .ph{display:flex;align-items:flex-start;gap:10px;padding:14px 12px 12px 16px;border-bottom:1px solid var(--border)}
.fpanel .pht{flex:1;min-width:0}
.fpanel .ph h2{margin:0;font-size:16px;font-weight:700}
.fpanel .ph .hint{margin:2px 0 0}
.fpanel .foot{display:flex;align-items:center;gap:8px;padding:12px 16px;background:var(--surface-2);border-radius:0 0 var(--r-card) var(--r-card)}
@media (max-width:760px){.fpanel{flex:1 1 100%}}
</style>
