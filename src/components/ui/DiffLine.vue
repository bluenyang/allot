<script setup lang="ts">
// 바뀐 값 줄 (spec 022 R-4, the design's from → to in 대기 중인 변경 and 변경 내역): the old value struck in the muted ink, an
// arrow, the new value bold. A value does not break inside; the line wraps between them. `box`: on the soft ground, a
// size up (the aside's "무엇이 바뀌나").
import Icon from './Icon.vue'

defineProps<{ from: string; to: string; box?: boolean }>()
</script>

<template>
  <span :class="['dline', { box }]"
    ><s class="dl-f num">{{ from }}</s><Icon name="chev-r" /><span class="vh">→</span
    ><b class="dl-t num">{{ to }}</b></span
  >
</template>
