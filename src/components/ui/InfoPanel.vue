<script setup lang="ts">
// 정보 상자 (board 목록 · 상자 > .fpanel, 360px): on the right of a screen, it only shows the details of the chosen row
// (no forms: editing is the row's pencil → a big dialog). Title, sections, and a foot line with a link.
// The design's "고른 카드 내역" head (spec 022 R-4, 자금 흐름): with `amount`, the head shows a small `kind` line, the
// title larger, the amount in `amountColor` and a `sub` line; the actions (고치기) stay on its right.
defineProps<{
  title: string
  label?: string
  kind?: string
  amount?: string
  amountColor?: string
  sub?: string
}>()
</script>

<template>
  <aside
    class="card fpanel"
    :aria-label="label ?? title"
  >
    <div
      v-if="amount !== undefined"
      class="ph fselh"
    >
      <div class="fsel">
        <small v-if="kind">{{ kind }}</small>
        <h2>{{ title }}</h2>
        <b
          class="num big"
          :style="{ color: amountColor ?? 'var(--ink)' }"
          >{{ amount }}</b
        >
        <small v-if="sub">{{ sub }}</small>
      </div>
      <slot name="actions" />
    </div>
    <div
      v-else
      class="ph"
    >
      <h2 style="margin: 0; font-size: 16px; flex-grow: 1; padding: 4px 0">{{ title }}</h2>
      <slot name="actions" />
    </div>
    <slot />
    <div
      v-if="$slots.foot"
      class="foot"
      style="flex-wrap: wrap"
    >
      <slot name="foot" />
    </div>
  </aside>
</template>
