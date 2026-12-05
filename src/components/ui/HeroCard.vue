<script setup lang="ts">
// 주인공 카드 (board KPI · 차트 > .hero): the card at the top of a screen. Its head line: the screen name (h1), the month
// picker, then the head buttons on the right (one main button). Below: the KPIs and the ratio bar.
defineProps<{ title: string; label?: string }>()
</script>

<template>
  <section
    class="card hero"
    :aria-label="label ?? title"
    style="padding: 16px; display: flex; flex-direction: column; gap: 14px"
  >
    <div class="hrow">
      <h1 style="margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.02em">
        {{ title }}
      </h1>
      <slot name="picker" /><span style="flex-grow: 1" /><slot name="actions" />
    </div>
    <slot />
  </section>
</template>
