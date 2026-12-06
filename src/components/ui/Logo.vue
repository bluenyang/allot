<script setup lang="ts">
// 로고 (spec 022 R-3): three bars in the meaning colours 들어옴 · 보냄 · 여유, decorative; `word` adds "Allot".
defineProps<{ size?: number; word?: boolean }>()
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <svg
      :width="size ?? 26"
      :height="size ?? 26"
      viewBox="0 0 26 26"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="2"
        y="3"
        width="22"
        height="5"
        rx="2.5"
        class="fill-income"
      />
      <rect
        x="2"
        y="10.5"
        width="15"
        height="5"
        rx="2.5"
        class="fill-send"
      />
      <rect
        x="2"
        y="18"
        width="9"
        height="5"
        rx="2.5"
        class="fill-rest"
      />
    </svg>
    <b
      v-if="word"
      class="text-19 font-extrabold tracking-[-0.02em] text-ink"
      >Allot</b
    >
  </span>
</template>
