<script setup lang="ts" generic="K extends string">
// seg (board .seg): one choice among a few, pressed buttons in a pale track. A count after a label (.c, min 2ch);
// an item may be off (disabled). `labelledby` names the group by a visible label, else `label`.
defineProps<{
  items: readonly { id: K; label: string; count?: number | string; off?: boolean }[]
  label?: string
  labelledby?: string
}>()
const model = defineModel<K>({ required: true })
</script>

<template>
  <div
    class="seg"
    role="group"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
  >
    <button
      v-for="x in items"
      :key="x.id"
      type="button"
      :class="{ on: x.id === model }"
      :aria-pressed="x.id === model ? 'true' : 'false'"
      :disabled="x.off"
      @click="model = x.id"
    >
      {{ x.label
      }}<span
        v-if="x.count !== undefined"
        class="c num"
        >{{ x.count }}</span
      >
    </button>
  </div>
</template>
