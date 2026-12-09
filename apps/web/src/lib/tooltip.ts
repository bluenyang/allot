// The drawn tooltip (spec 019 S-3, kit `.ktip`): one bubble for the whole app, shown on hover and on
// keyboard focus, hidden on leave, blur, pointer down and Escape. Never the browser `title`.
// `v-tip="text"` on any element; the bubble is <Tooltip /> (src/components/ui/Tooltip.vue), mounted once.
// The target gets `aria-describedby` to the bubble while it shows, unless its own name already says the
// same (an icon button: aria-label = tooltip text). Escape only hides the bubble: it never takes the key
// from a dialog or editor underneath (W-7 lesson: a bubble must not eat the editor's first Escape).
import { reactive, type Directive } from 'vue'

export const TIP_ID = 'allot-tip'

export const tip = reactive({
  text: '',
  x: 0,
  top: 0,
  bottom: 0,
  target: null as HTMLElement | null,
})

const texts = new WeakMap<HTMLElement, string>()
const handlers = new WeakMap<HTMLElement, Record<string, (e: Event) => void>>()

export function showTip(el: HTMLElement, text = texts.get(el) ?? '') {
  if (!text) return
  const r = el.getBoundingClientRect()
  tip.text = text
  tip.x = Math.round(r.left + r.width / 2)
  tip.top = Math.round(r.top)
  tip.bottom = Math.round(r.bottom)
  if (tip.target && tip.target !== el) unlink(tip.target)
  tip.target = el
  if ((el.getAttribute('aria-label') ?? '').trim() !== text.trim()) {
    const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
    if (!ids.includes(TIP_ID)) el.setAttribute('aria-describedby', [...ids, TIP_ID].join(' '))
  }
}

function unlink(el: HTMLElement) {
  const ids = (el.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter((x) => x && x !== TIP_ID)
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '))
  else el.removeAttribute('aria-describedby')
}

export function hideTip(el?: HTMLElement) {
  if (el && tip.target !== el) return
  if (tip.target) unlink(tip.target)
  tip.text = ''
  tip.target = null
}

// Escape hides the bubble. When the bubble belongs to the topmost dialog (or no dialog is open) that is all the key does
// (spec 010 A-11: the editor stays); a bubble left open behind another dialog does not take its Escape (A-13).
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !tip.text) return
  const top = (globalThis as { __dlgStack?: HTMLElement[] }).__dlgStack?.at(-1)
  const mine = !top || (!!tip.target && top.contains(tip.target))
  hideTip()
  if (mine) e.preventDefault()
}
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', onKey, true)
  // a scroll moves the target away from the bubble: hide it rather than leave it floating. Only a scroll of the page or
  // of a box that holds the target moves it; a field's own text scroll (a field scrolls its text back when it loses the
  // focus) does not, and hid the bubble Tab had just opened on the next button (E2E A-11, PR #88)
  document.addEventListener(
    'scroll',
    (e) => {
      if (!tip.text) return
      const box = e.target
      if (box === document || (box instanceof Node && !!tip.target && box.contains(tip.target)))
        hideTip()
    },
    true,
  )
}

/** `v-tip="text"`: the drawn tooltip on this element. An empty text shows nothing. */
export const vTip: Directive<HTMLElement, string | undefined | null> = {
  mounted(el, b) {
    texts.set(el, b.value ?? '')
    const h = {
      mouseenter: () => showTip(el),
      mouseleave: () => hideTip(el),
      focus: () => {
        if (el.matches(':focus-visible')) showTip(el)
      },
      blur: () => hideTip(el),
      pointerdown: () => hideTip(el),
    }
    handlers.set(el, h)
    for (const [k, f] of Object.entries(h)) el.addEventListener(k, f)
  },
  updated(el, b) {
    texts.set(el, b.value ?? '')
    if (tip.target === el) {
      if (b.value) tip.text = b.value
      else hideTip(el)
    }
  },
  beforeUnmount(el) {
    hideTip(el)
    for (const [k, f] of Object.entries(handlers.get(el) ?? {})) el.removeEventListener(k, f)
  },
}
