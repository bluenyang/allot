<script setup lang="ts" generic="K extends string">
// 밑줄 탭 (spec 022: the design's tabs): 44px, 14px, a 2px brand underline on the chosen one, no ground and no count
// (the `count` prop is accepted and not shown). ←/→ move between tabs (roving tabindex). One shape (rule 4, user 2026-12-04):
// always outside a card, a hairline under the whole row, left-aligned and scrolling sideways on a phone; a slot on the right
// (a hint, a button). Switching what is shown is tabs; narrowing the same list is Seg. `sub`: the second row of tabs of a
// view that already sits under page tabs (36px, 13px, the same underline).
import { nextTick, ref } from 'vue'

const props = defineProps<{
  items: readonly { id: K; label: string; count?: number | string }[]
  label: string
  sub?: boolean
}>()
const model = defineModel<K>({ required: true })
const box = ref<HTMLElement | null>(null)
async function key(e: KeyboardEvent, i: number) {
  const n = props.items.length
  const j =
    e.key === 'ArrowRight'
      ? (i + 1) % n
      : e.key === 'ArrowLeft'
        ? (i - 1 + n) % n
        : e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? n - 1
            : -1
  if (j < 0) return
  e.preventDefault()
  model.value = props.items[j]!.id
  await nextTick()
  box.value?.querySelectorAll<HTMLElement>('[role="tab"]')[j]?.focus()
}
</script>

<template>
  <!-- `ptabs` and `tabs` stay as hooks: the kit rule of what a page puts beside the tabs (.ptabs > :not(.tabs)) -->
  <div
    :class="[
      'ptabs flex min-w-0 flex-none items-end gap-2 border-b border-line',
      sub && 'group-data-card/card:px-5',
    ]"
  >
    <div
      ref="box"
      class="flex [scrollbar-width:none] flex-nowrap gap-0.5 overflow-x-auto max-[760px]:max-w-full"
      role="tablist"
      :aria-label="label"
    >
      <button
        v-for="(x, i) in items"
        :key="x.id"
        :class="[
          '-mb-px inline-flex items-center gap-2 rounded-none border-0 border-b-2 bg-transparent py-0 whitespace-nowrap focus-visible:outline-offset-[-3px]',
          sub ? 'h-9 px-3 text-13' : 'h-11 px-3.5 text-14',
          x.id === model
            ? 'border-b-brand font-bold text-brand'
            : 'border-b-transparent font-medium text-ink-3 hover:text-ink',
        ]"
        type="button"
        role="tab"
        :aria-selected="x.id === model ? 'true' : 'false'"
        :tabindex="x.id === model ? 0 : -1"
        @click="model = x.id"
        @keydown="key($event, i)"
      >
        {{ x.label }}
      </button>
    </div>
    <template v-if="$slots.default"><span class="mb-1.5 min-w-0 grow" /><slot /></template>
  </div>
</template>
