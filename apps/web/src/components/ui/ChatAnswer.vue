<script setup lang="ts">
// 답 (board .ma): the assistant's answer — the AI tile, the text, then what goes with it (a proposal card, the data it
// read). `typing`: the three dots while it writes.
import IconTile from './IconTile.vue'

defineProps<{ typing?: boolean; typingLabel?: string }>()
</script>

<template>
  <div
    data-ma
    class="group/ma flex max-w-[92%] items-start gap-2.5 max-[760px]:max-w-full max-[760px]:gap-2"
  >
    <IconTile
      icon="sparkles"
      tone="brand"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-2.5">
      <span
        v-if="typing"
        class="inline-flex gap-1 rounded-[14px] bg-hover-2 px-3.5 py-3"
        role="status"
        :aria-label="typingLabel"
        ><i
          v-for="n in 3"
          :key="n"
          :class="[
            'size-1.75 [animation:dotb_1s_infinite_ease-in-out] rounded-full bg-neutral',
            n === 2 && '[animation-delay:0.15s]',
            n === 3 && '[animation-delay:0.3s]',
          ]"
      /></span>
      <template v-else
        ><div class="text-15 leading-[1.65] text-ink"><slot /></div>
        <slot name="extra"
      /></template>
    </div>
  </div>
</template>
