<script setup lang="ts" generic="K extends string">
// 밑줄 탭 (board .tabs/.tab): outside cards, 42px, 2px brand underline, a count after the name (min 2ch so the tabs
// never move). ←/→ move between tabs (roving tabindex). In `.ptabs` with a slot on the right (a hint, a button);
// `plain`: the tab list alone (inside a list's head, .lhead.pagetabs).
import { nextTick, ref } from 'vue'

const props = defineProps<{ items: readonly { id: K; label: string; count?: number | string }[]; label: string; plain?: boolean }>()
const model = defineModel<K>({ required: true })
const box = ref<HTMLElement | null>(null)
async function key(e: KeyboardEvent, i: number) {
  const n = props.items.length
  const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (j < 0) return
  e.preventDefault()
  model.value = props.items[j]!.id
  await nextTick()
  box.value?.querySelectorAll<HTMLElement>('[role="tab"]')[j]?.focus()
}
</script>

<template>
  <div v-if="plain" ref="box" class="tabs" role="tablist" :aria-label="label">
    <button v-for="(x, i) in items" :key="x.id" :class="['tab', { on: x.id === model }]" type="button" role="tab"
      :aria-selected="x.id === model ? 'true' : 'false'" :tabindex="x.id === model ? 0 : -1"
      @click="model = x.id" @keydown="key($event, i)">{{ x.label }}<span v-if="x.count !== undefined" class="cnt num">{{ x.count }}</span></button>
  </div>
  <div v-else class="ptabs">
    <div ref="box" class="tabs" role="tablist" :aria-label="label">
      <button v-for="(x, i) in items" :key="x.id" :class="['tab', { on: x.id === model }]" type="button" role="tab"
        :aria-selected="x.id === model ? 'true' : 'false'" :tabindex="x.id === model ? 0 : -1"
        @click="model = x.id" @keydown="key($event, i)">{{ x.label }}<span v-if="x.count !== undefined" class="cnt num">{{ x.count }}</span></button>
    </div>
    <template v-if="$slots.default"><span style="flex-grow:1" /><slot /></template>
  </div>
</template>
