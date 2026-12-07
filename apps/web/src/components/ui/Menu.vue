<script setup lang="ts">
// 메뉴 (spec 025 D-1): a button that opens a short list of links (role="menu", each link a menuitem), floating under it
// as the Dropdown's list does (float.ts; `end` puts its right edge on the button's). The `head` slot is a heading over
// the list (not focusable, outside the menu role). Keys: on the button Enter · Space · ↓ open and focus the first link;
// in the list ↓ ↑ Home End move, Enter follows the link, Esc · Tab close and return to the button. A click outside, a
// wheel or a new address closes it. `shown`: the list drawn open under the button, in place (the kit gallery).
import { nextTick, ref, watch } from 'vue'
import { RouterLink, useRoute, type RouteLocationRaw } from 'vue-router'

import { place, uid } from './float'
import Icon from './Icon.vue'
import type { IconName } from './icons'

export interface MenuItem {
  label: string
  to: RouteLocationRaw
  icon?: IconName
}
const props = defineProps<{
  /** the button's name (it names the list too) */
  label: string
  items: readonly MenuItem[]
  /** the list's right edge on the button's */
  end?: boolean
  /** drawn open in place (the kit gallery) */
  shown?: boolean
  /** the button's classes */
  btn?: string
}>()
const open = ref(false)
const trig = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const id = uid('menu')

const links = () => [...(pop.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
async function show() {
  open.value = true
  await nextTick()
  if (!pop.value || !trig.value) return
  if (!props.shown) place(pop.value, trig.value, { end: props.end, gap: 6 })
  links()[0]?.focus({ preventScroll: true })
}
function shut(back: boolean) {
  open.value = false
  if (back) void nextTick(() => trig.value?.focus())
}
function key(e: KeyboardEvent) {
  if (!open.value && e.key === 'ArrowDown') {
    e.preventDefault()
    void show()
  }
}
function lkey(e: KeyboardEvent) {
  const ls = links()
  const i = ls.indexOf(document.activeElement as HTMLElement)
  const go = (k: number) => {
    e.preventDefault()
    ls[Math.max(0, Math.min(ls.length - 1, k))]?.focus()
  }
  if (e.key === 'ArrowDown') go(i + 1)
  else if (e.key === 'ArrowUp') go(i < 0 ? 0 : i - 1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(ls.length - 1)
  else if (e.key === 'Escape' || e.key === 'Tab') {
    e.preventDefault()
    e.stopPropagation()
    shut(true)
  }
}
const route = useRoute()
watch(
  () => route.fullPath,
  () => shut(false),
)
</script>

<template>
  <span class="relative inline-flex min-w-0">
    <button
      :id="id"
      ref="trig"
      type="button"
      :class="btn"
      aria-haspopup="menu"
      :aria-label="label"
      :aria-expanded="open || shown ? 'true' : 'false'"
      @click="open ? shut(true) : show()"
      @keydown="key"
    >
      <slot />
    </button>
    <span
      v-if="open && !shown"
      class="fixed inset-0 z-40"
      @click="shut(false)"
      @wheel="shut(false)"
    />
    <div
      v-if="open || shown"
      ref="pop"
      class="z-41 flex min-w-60 flex-col rounded-[10px] border border-line bg-card p-1.5 shadow-[0_12px_32px_var(--sh-16)]"
      :class="shown ? ['absolute top-[calc(100%+6px)]', end ? 'right-0' : 'left-0'] : 'fixed'"
      @keydown="lkey"
    >
      <div
        v-if="$slots.head"
        class="mb-1 border-b border-line px-2.5 pt-1.5 pb-2.5"
      >
        <slot name="head" />
      </div>
      <div
        class="flex flex-col gap-0.5"
        role="menu"
        :aria-labelledby="id"
      >
        <RouterLink
          v-for="it in items"
          :key="it.label"
          class="flex min-h-9.5 items-center gap-2.5 rounded-[9px] px-2.5 py-0 text-14 whitespace-nowrap text-ink no-underline hover:bg-hover-2 focus:bg-hover-2 focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--brand)]"
          role="menuitem"
          tabindex="-1"
          :to="it.to"
          @click="shut(false)"
          ><Icon
            v-if="it.icon"
            class="text-ink-3"
            :name="it.icon"
            :size="17"
          /><span>{{ it.label }}</span></RouterLink
        >
      </div>
    </div>
  </span>
</template>
