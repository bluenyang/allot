<script setup lang="ts">
// 키·값 줄 (spec 022 R-4, the design's aside "월급" box and the flow box's foot): a name on the left in the muted ink, its
// value on the right; a value may take a meaning colour and be bold. `box`: on the soft ground (the flow card's foot),
// `warn` on the warning ground.
defineProps<{
  items: readonly { k: string; v: string; color?: string; strong?: boolean; testid?: string }[]
  box?: boolean
  warn?: boolean
}>()
</script>

<template>
  <dl :class="['kvl', { box, warn }]">
    <template
      v-for="x in items"
      :key="x.k"
    >
      <dt>{{ x.k }}</dt>
      <dd
        class="num"
        :data-testid="x.testid"
        :style="{ color: x.color, fontWeight: x.strong ? 700 : undefined }"
      >
        {{ x.v }}
      </dd>
    </template>
  </dl>
</template>
