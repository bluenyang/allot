<script setup lang="ts">
// 목록 상자 (board 목록 · 상자 > .lbox): a card holding a list: the tool row (seg, dropdown, a count on the right), the
// rows (role list), and a note or a foot under them.
defineProps<{ label: string }>()
</script>

<template>
  <div
    data-card
    class="group/card flex flex-col overflow-hidden rounded-card border border-line bg-card"
  >
    <div
      v-if="$slots.tool"
      data-ltool
      class="group/ltool flex flex-wrap items-center gap-2 border-b border-pale bg-panel px-4 py-2.5 max-[760px]:px-3.5"
    >
      <slot name="tool" />
    </div>
    <div
      role="list"
      :aria-label="label"
    >
      <slot />
    </div>
    <p
      v-if="$slots.note"
      class="m-0 rounded-b-[6px] bg-hover px-4 py-2.5 text-12 text-ink-3"
    >
      <slot name="note" />
    </p>
    <div
      v-if="$slots.foot"
      class="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-b-[6px] bg-hover px-4 py-3 max-[760px]:px-3.5"
    >
      <slot name="foot" />
    </div>
  </div>
</template>
