<script setup lang="ts">
import { uid } from './float'
// 입력 (board .cin): the question box, a file button and send. Enter sends, Shift+Enter makes a new line.
import IconButton from './IconButton.vue'

defineProps<{
  label: string
  placeholder?: string
  hint?: string
  attachLabel?: string
  sendLabel: string
}>()
const emit = defineEmits<{ send: [text: string]; attach: [] }>()
const model = defineModel<string>({ required: true })
const id = uid('cin')
function key(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    if (model.value.trim()) emit('send', model.value)
  }
}
</script>

<template>
  <div
    class="cin flex flex-col gap-2 rounded-[0_0_6px_6px] border-t border-t-line bg-panel px-3.5 py-3"
  >
    <label
      class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]"
      :for="id"
      >{{ label }}</label
    ><textarea
      class="max-h-40 min-h-13 w-full resize-y rounded-[10px] border border-line-2 bg-card px-3.5 py-3 text-15 leading-[1.5] text-ink"
      :id="id"
      v-model="model"
      rows="2"
      :placeholder="placeholder"
      @keydown="key"
    />
    <div class="flex flex-col items-center gap-2">
      <IconButton
        v-if="attachLabel"
        icon="clip"
        :label="attachLabel"
        @click="emit('attach')"
      /><span style="flex: 1" /><span
        v-if="hint"
        class="text-12 text-ink-3"
        >{{ hint }}</span
      >
      <IconButton
        class="h-10 w-10 rounded-full bg-brand text-on-brand hover:bg-brand-h hover:text-on-brand"
        icon="paper-plane"
        :label="sendLabel"
        @click="model.trim() && emit('send', model)"
      />
    </div>
  </div>
</template>
