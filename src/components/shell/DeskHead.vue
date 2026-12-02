<script setup lang="ts">
// 데스크톱 머리 (board .dhead): where you are (the group / the screen). Hidden on a phone.
defineProps<{ group: string; page: string; label: string }>()
</script>

<template>
  <header class="dhead" style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px max(32px, calc((100% - 1240px) / 2 + 32px));background:var(--card);border-bottom:1px solid var(--line)">
    <nav :aria-label="label" style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink-3)"><span>{{ group }}</span><span aria-hidden="true">/</span><b style="color:var(--ink)">{{ page }}</b></nav>
    <slot />
  </header>
</template>
