<script setup lang="ts">
// 휴대폰 머리 (board .mbar): the logo, the screen name, and the screen's one main button (slot). Phone only.
defineProps<{ title: string }>()
</script>

<template>
  <div class="mbar" style="align-items:center;gap:8px;padding:10px 12px 10px 16px;background:var(--card);border-bottom:1px solid var(--line)">
    <span aria-hidden="true" style="width:28px;height:28px;border-radius:4px;background:var(--brand);color:var(--on-brand);display:grid;place-items:center;font-weight:700;font-size:14px">A</span>
    <b style="flex-grow:1">{{ title }}</b><slot />
  </div>
</template>
