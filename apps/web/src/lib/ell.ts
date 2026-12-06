// 말줄임 (spec 022, user 2026-12-04 rule 9): `v-ell` cuts a name or a line that runs out of room with "…" (`v-ell="2"`:
// two lines, then "…"), and shows the whole text in the drawn tooltip only when it is actually cut. The text stays in the
// DOM whole, so a screen reader reads all of it.
import type { Directive } from 'vue'

import { hideTip, showTip } from './tooltip'

/** What a `v-ell` element wears: one line cut with …, or (`v-ell="2"`) two lines. The elements carry these classes themselves. */
export const ELL = 'block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap'
export const ELL2 =
  '[display:-webkit-box] min-w-0 overflow-hidden whitespace-normal break-keep wrap-anywhere [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [line-clamp:2]'

interface St {
  lines: number
  h: Record<string, () => void>
}
const st = new WeakMap<HTMLElement, St>()

function isCut(el: HTMLElement, lines: number) {
  return lines > 1 ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1
}

export const vEll: Directive<HTMLElement, number | undefined> = {
  mounted(el, b) {
    const s: St = { lines: b.value ?? 1, h: {} }
    s.h = {
      mouseenter: () => {
        if (isCut(el, s.lines)) showTip(el, (el.textContent ?? '').trim())
      },
      mouseleave: () => hideTip(el),
      pointerdown: () => hideTip(el),
    }
    for (const [k, f] of Object.entries(s.h)) el.addEventListener(k, f)
    st.set(el, s)
  },
  beforeUnmount(el) {
    hideTip(el)
    for (const [k, f] of Object.entries(st.get(el)?.h ?? {})) el.removeEventListener(k, f)
  },
}
