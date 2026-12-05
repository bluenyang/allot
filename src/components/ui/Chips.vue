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
    class="chips"
    role="radiogroup"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
  >
    <button
      v-for="x in items"
      :key="x.id"
      type="button"
      role="radio"
      :class="['chip', { on: x.id === model }]"
      :aria-checked="x.id === model ? 'true' : 'false'"
      @click="press(x.id)"
    >
      <i
        v-if="x.sw"
        class="csw"
        :style="{ background: x.sw }"
      />{{ x.label }}
    </button>
  </div>
</template>
