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
  <dl
    :class="[
      'm-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 rounded-[10px] px-3.5 py-3',
      box ? 'text-14' : 'text-13 [.scard>&]:bg-transparent [.scard>&]:p-0',
      warn ? 'bg-warn-soft' : 'bg-soft',
    ]"
  >
    <template
      v-for="x in items"
      :key="x.k"
    >
      <dt class="text-ink-3">{{ x.k }}</dt>
      <dd
        class="m-0 text-right wrap-anywhere tabular-nums"
        :data-testid="x.testid"
        :style="{ color: x.color, fontWeight: x.strong ? 700 : undefined }"
      >
        {{ x.v }}
      </dd>
    </template>
  </dl>
</template>
