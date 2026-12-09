// Where a popover goes (board _dd / _dp / _cpick `pref`): just under its trigger, above it when there is more room
// there, kept 8px inside the screen. It floats (position: fixed), so it never pushes the fields around it. `end`: its
// right edge on the trigger's (a menu at the right end of a bar).
export function place(
  pop: HTMLElement,
  trigger: HTMLElement,
  o: { minWidth?: number; maxHeight?: [number, number]; gap?: number; end?: boolean } = {},
) {
  const r = trigger.getBoundingClientRect()
  const vw = document.documentElement.clientWidth
  const vh = window.innerHeight
  const gap = o.gap ?? 4
  const below = vh - r.bottom - 12
  const above = r.top - 12
  if (o.minWidth !== undefined)
    pop.style.minWidth = `${Math.max(o.minWidth, Math.round(r.width))}px`
  if (o.maxHeight)
    pop.style.maxHeight = `${Math.max(o.maxHeight[0], Math.min(o.maxHeight[1], Math.floor(Math.max(below, above))))}px`
  const h = pop.offsetHeight
  const w = pop.offsetWidth
  const top = h > below && above > below ? Math.max(8, r.top - gap - h) : r.bottom + gap
  const left = o.end ? r.right - w : r.left
  pop.style.left = `${Math.round(Math.max(8, Math.min(left, vw - 8 - w)))}px`
  pop.style.top = `${Math.round(top)}px`
}

let n = 0
/** A page-unique id for aria links. */
export const uid = (p: string) => `${p}-${++n}`
