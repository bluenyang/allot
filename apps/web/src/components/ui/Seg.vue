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
    data-testid="seg"
    class="inline-flex [scrollbar-width:none] gap-0.5 rounded-[10px] bg-soft p-0.75 group-data-dlg/dlg:flex group-data-dlg/dlg:w-full"
    role="group"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
  >
    <button
      v-for="x in items"
      :key="x.id"
      type="button"
      :class="[
        'inline-flex h-8.5 items-center gap-1.5 rounded-[7px] border-0 px-3 py-0 text-14 group-data-dlg/dlg:h-10 group-data-dlg/dlg:min-w-0 group-data-dlg/dlg:flex-[1_1_0] group-data-dlg/dlg:justify-center group-data-dlg/dlg:px-2 group-data-ltool/ltool:flex-none group-data-ltool/ltool:whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45',
        x.id === model
          ? 'bg-card font-bold text-ink shadow-[0_1px_3px_var(--sh-12)]'
          : 'bg-transparent font-medium text-ink-3 hover:text-ink',
      ]"
      :aria-pressed="x.id === model ? 'true' : 'false'"
      :disabled="x.off"
      @click="model = x.id"
    >
      {{ x.label
      }}<span
        v-if="x.count !== undefined"
        data-testid="seg-count"
        class="ml-0.5 inline-block min-w-[2ch] text-left text-11 font-bold text-ink-3 tabular-nums"
        >{{ x.count }}</span
      >
    </button>
  </div>
</template>
