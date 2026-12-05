<script setup lang="ts">
// 바뀐 값 줄 (spec 022 R-4, the design's from → to in 대기 중인 변경 and 변경 내역): the old value struck in the muted ink, an
// arrow, the new value bold. A value does not break inside; the line wraps between them. `box`: on the soft ground, a
// size up (the aside's "무엇이 바뀌나").
import Icon from './Icon.vue'

defineProps<{ from: string; to: string; box?: boolean }>()
</script>

<template>
  <span
    :class="[
      'min-w-0 flex-wrap items-center gap-x-2 gap-y-1',
      box ? 'flex rounded-[10px] bg-soft px-3.5 py-3 text-15' : 'inline-flex text-14',
    ]"
    ><s class="whitespace-nowrap text-ink-3 tabular-nums">{{ from }}</s
    ><Icon
      name="chev-r"
      class="size-4 text-ink-3"
    /><span class="absolute size-px overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]">→</span
    ><b class="font-bold whitespace-nowrap text-ink tabular-nums">{{ to }}</b></span
  >
</template>
