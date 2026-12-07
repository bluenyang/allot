<script setup lang="ts" generic="K extends string">
// 칩 (board .chips/.chip): one choice as round chips (radiogroup); a colour dot (.csw) before the label when `sw` is given.
// `clearable` (spec 022, the budget editors' kind chips): pressing the chosen chip again emits `clear` (the page then
// chooses none) instead of choosing it again.
const props = defineProps<{
  items: readonly { id: K; label: string; sw?: string }[]
  label?: string
  labelledby?: string
  clearable?: boolean
}>()
const emit = defineEmits<{ clear: [] }>()
const model = defineModel<K>({ required: true })
function press(id: K) {
  if (props.clearable && id === model.value) emit('clear')
  else model.value = id
}
</script>

<template>
  <div
    class="flex flex-wrap gap-1.5 max-[760px]:data-hchips:-mx-4 max-[760px]:data-hchips:scroll-px-4 max-[760px]:data-hchips:flex-nowrap max-[760px]:data-hchips:overflow-x-auto max-[760px]:data-hchips:px-4 max-[760px]:data-hchips:pt-0 max-[760px]:data-hchips:pb-0.5"
    role="radiogroup"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
  >
    <button
      v-for="x in items"
      :key="x.id"
      type="button"
      role="radio"
      :class="[
        'inline-flex h-8 items-center gap-1.5 rounded-[16px] border px-3 py-0 text-13 group-data-dlg/dlg:h-9.5 group-data-dlg/dlg:px-3.5 group-data-dlg/dlg:text-14 max-[760px]:group-data-hchips/hchips:flex-none',
        x.id === model
          ? 'border-brand bg-brand-soft font-semibold text-brand'
          : 'border-line-2 bg-card font-medium text-label hover:border-brand hover:text-brand',
      ]"
      :aria-checked="x.id === model ? 'true' : 'false'"
      @click="press(x.id)"
    >
      <i
        v-if="x.sw"
        class="inline-block size-3 flex-none rounded-full shadow-[inset_0_0_0_1px_var(--sh-12)]"
        :style="{ background: x.sw }"
      />{{ x.label }}
    </button>
  </div>
</template>
