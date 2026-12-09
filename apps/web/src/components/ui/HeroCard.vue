<script setup lang="ts">
// 주인공 카드 (board KPI · 차트 > .hero): the card at the top of a screen. Its head line: the screen name (h1), the month
// picker, then the head buttons on the right (one main button). Below: the KPIs and the ratio bar.
defineProps<{ title: string; label?: string }>()
</script>

<template>
  <section
    data-card
    class="group/card flex flex-col gap-3.5 rounded-card border border-hero-line bg-card p-4 shadow-[0_1px_2px_var(--sh-05),0_4px_14px_var(--sh-05)] max-[760px]:p-3.5"
    :aria-label="label ?? title"
  >
    <div class="flex flex-wrap items-center gap-2.5">
      <h1 class="m-0 text-20 font-bold tracking-[-0.02em] max-[760px]:text-19">
        {{ title }}
      </h1>
      <slot name="picker" /><span class="grow" /><slot name="actions" />
    </div>
    <slot />
  </section>
</template>
