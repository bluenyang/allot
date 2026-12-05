<script setup lang="ts">
// 목록 상자 (board 목록 · 상자 > .lbox): a card holding a list: the tool row (seg, dropdown, a count on the right), the
// rows (role list), and a note or a foot under them.
defineProps<{ label: string }>()
</script>

<template>
  <div class="lbox card">
    <div
      v-if="$slots.tool"
      class="ltool"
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
      class="lnote"
    >
      <slot name="note" />
    </p>
    <div
      v-if="$slots.foot"
      class="lfoot"
    >
      <slot name="foot" />
    </div>
  </div>
</template>
