<script setup lang="ts">
// KPI 줄 (board): 3-up (들어옴 · 보냄 · 여유, `.kpis`) or 4-up (the 현황 equation 들어옴 − 보냄 − 빠짐 = 여유, `.wk.n4`:
// the icon goes up beside the name). One tile per line on a phone.
defineProps<{ n: 3 | 4 }>()
</script>

<template>
  <div
    v-if="n === 4"
    class="wk n4 grid grid-cols-[repeat(var(--n,_3),_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]! max-[760px]:gap-1.5"
    style="--n: 4"
  >
    <slot />
  </div>
  <div
    v-else
    class="kpis max-[760px]:grid-cols-[1fr]! max-[760px]:gap-1.5!"
    style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px"
  >
    <slot />
  </div>
</template>
