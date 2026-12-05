<script setup lang="ts" generic="K extends string">
// 고르기 칸 (board 고르기 칸 > dropdown): a drawn select. Plain: the name and the value (a filter on a tool row);
// `full`: shaped as an input (40px, 44 in a dialog), named by its Field label; `sm`: a small field inside a line.
// The list floats over the page (it never pushes fields), the chosen item has a check.
// Keys: on the field Enter · Space · ↓ · ↑ open; in the list ↓ ↑ Home End move, Enter · Space pick, Esc · Tab close
// and return to the field. A click outside or a wheel closes it.
// `off`: keys shown in the list but not choosable (aria-disabled, faint); their label says why. The value may still be
// one of them (shown on the field as it is) until another is picked.
import { computed, nextTick, ref } from 'vue'

import { place } from './float'
import Icon from './Icon.vue'

const props = defineProps<{
  options: readonly (readonly [K, string])[]
  title: string
  full?: boolean
  sm?: boolean
  id?: string
  labelledby?: string
  /** the trigger's minimum width (--ddw) */
  width?: string
  /** keys listed but not choosable */
  off?: readonly K[]
}>()
const model = defineModel<K>({ required: true })
const open = ref(false)
const trig = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const cur = computed(() => props.options.find((o) => o[0] === model.value) ?? props.options[0]!)
const vid = computed(() => (props.id ? `${props.id}-v` : undefined))
const isOff = (k: K) => !!props.off?.includes(k)

async function show() {
  open.value = true
  await nextTick()
  if (!pop.value || !trig.value) return
  place(pop.value, trig.value, { minWidth: 0, maxHeight: [120, 320] })
  ;(
    pop.value.querySelector<HTMLElement>('[aria-selected="true"]') ??
    pop.value.querySelector<HTMLElement>('[role="option"]')
  )?.focus({ preventScroll: true })
}
function shut(back: boolean) {
  open.value = false
  if (back) void nextTick(() => trig.value?.focus())
}
function pick(v: K) {
  if (isOff(v)) return
  model.value = v
  shut(true)
}
function key(e: KeyboardEvent) {
  if (!open.value && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    void show()
  }
}
function lkey(e: KeyboardEvent) {
  const os = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="option"]')]
  const i = os.indexOf(document.activeElement as HTMLElement)
  const go = (k: number) => {
    e.preventDefault()
    os[Math.max(0, Math.min(os.length - 1, k))]?.focus()
  }
  if (e.key === 'ArrowDown') go(i + 1)
  else if (e.key === 'ArrowUp') go(i < 0 ? 0 : i - 1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(os.length - 1)
  else if (e.key === 'Escape' || e.key === 'Tab') {
    e.preventDefault()
    e.stopPropagation()
    shut(true)
  }
}
</script>

<template>
  <span
    :class="['dd', { full, sm }]"
    :style="width ? { '--ddw': width } : undefined"
  >
    <button
      :id="id"
      ref="trig"
      class="ddtrig"
      type="button"
      aria-haspopup="listbox"
      :data-value="cur[0]"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-label="labelledby ? undefined : `${title}: ${cur[1]}`"
      :aria-labelledby="labelledby ? `${labelledby} ${vid}` : undefined"
      @click="open ? shut(true) : show()"
      @keydown="key"
    >
      <span
        v-if="!full && !sm"
        class="ddl"
        >{{ title }}</span
      ><b :id="vid">{{ cur[1] }}</b><Icon name="chev-d" />
    </button>
    <template v-if="open">
      <span
        class="ddbg"
        @click="shut(false)"
        @wheel="shut(false)"
      />
      <span
        ref="pop"
        class="ddpop"
        role="listbox"
        :aria-label="title"
        @keydown="lkey"
      >
        <button
          v-for="o in options"
          :key="o[0]"
          :class="['ddo', { on: o[0] === cur[0], off: isOff(o[0]) }]"
          type="button"
          role="option"
          tabindex="-1"
          :data-value="o[0]"
          :aria-selected="o[0] === cur[0] ? 'true' : 'false'"
          :aria-disabled="isOff(o[0]) ? 'true' : undefined"
          @click="pick(o[0])"
        >
          <span>{{ o[1] }}</span
          ><Icon
            v-if="o[0] === cur[0]"
            name="check"
          />
        </button>
      </span>
    </template>
  </span>
</template>
