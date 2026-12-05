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
  <div class="cin">
    <label
      class="vh"
      :for="id"
      >{{ label }}</label
    ><textarea
      :id="id"
      v-model="model"
      rows="2"
      :placeholder="placeholder"
      @keydown="key"
    />
    <div class="cbar">
      <IconButton
        v-if="attachLabel"
        icon="clip"
        :label="attachLabel"
        @click="emit('attach')"
      /><span style="flex: 1" /><span
        v-if="hint"
        class="hint"
        >{{ hint }}</span
      >
      <IconButton
        class="send"
        icon="paper-plane"
        :label="sendLabel"
        @click="model.trim() && emit('send', model)"
      />
    </div>
  </div>
</template>
