<script setup lang="ts">
// 말풍선 (board .ktip): one drawn bubble for the whole app, shown on hover and keyboard focus (v-tip, src/lib/tooltip.ts),
// hidden on leave, blur, pointer down and Esc. Above the element; below it when there is no room above; moved inside
// the screen; hidden when the element is covered (a dialog over it). Mounted once, in Root.vue.
import { nextTick, ref, watch } from 'vue'

import { TIP_ID, tip } from '../../lib/tooltip'

const el = ref<HTMLElement | null>(null)
const below = ref(false)
const gone = ref(false)
const dx = ref(0)

watch(
  () => [tip.text, tip.x, tip.top, tip.bottom],
  async () => {
    below.value = false
    gone.value = false
    dx.value = 0
    if (!tip.text) return
    await nextTick()
    const b = el.value
    const c = tip.target
    if (!b) return
    if (c) {
      if (!c.isConnected) {
        gone.value = true
        return
      }
      const cr = c.getBoundingClientRect()
      const top = document.elementFromPoint(
        cr.left + cr.width / 2,
        cr.top + Math.min(cr.height / 2, 10),
      )
      if (top && !c.contains(top) && !top.contains(c)) {
        gone.value = true
        return
      }
    }
    if (b.getBoundingClientRect().top < 4) below.value = true
    await nextTick()
    const r = b.getBoundingClientRect()
    const vw = document.documentElement.clientWidth
    if (r.left < 8) dx.value = 8 - r.left
    else if (r.right > vw - 8) dx.value = -(r.right - (vw - 8))
  },
)
</script>

<template>
  <div
    v-if="tip.text"
    :id="TIP_ID"
    ref="el"
    :class="[
      'pointer-events-none fixed z-300 max-w-60 [animation:ktipin_0.12s_ease-out_0.08s_both] rounded-[7px] bg-tip px-2.25 py-1.5 text-left text-12 leading-[1.4] font-semibold tracking-[0] whitespace-pre-line text-tip-ink shadow-[0_4px_14px_var(--sh-22)] after:absolute after:left-[calc(50%-var(--dx,0px))] after:ml-[-4px] after:size-2 after:[transform:rotate(45deg)] after:bg-tip',
      below
        ? '[transform:translate(calc(-50%+var(--dx,0px)),8px)] after:top-[-4px]'
        : '[transform:translate(calc(-50%+var(--dx,0px)),calc(-100%-8px))] after:bottom-[-4px]',
      gone && 'hidden',
    ]"
    role="tooltip"
    :style="{
      left: `${tip.x}px`,
      top: `${below ? tip.bottom : tip.top}px`,
      '--dx': `${Math.round(dx)}px`,
    }"
  >
    {{ tip.text }}
  </div>
</template>
