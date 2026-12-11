// Pure parts of the drawn flow ribbons: the card and ribbon types, the ribbon paths and the look of a card.
import type { TagColor } from '@allot/core/data/types'

import type { IconName } from './icons'
import type { Tone } from './tone'

export interface FlowNode {
  key: string
  x: number
  y: number
  w: number
  h: number
  name: string
  amount: string
  icon?: IconName
  tone?: Tone
  big?: boolean
  sub?: string
  dashed?: boolean
  bad?: boolean
  aria?: string
  kind?: string
  warn?: string
  /** spec 027 R-3: the tag colour of its account or outgo card — its icon tile and a 3px top edge */
  color?: TagColor
  amountColor?: string
  /** a short state after the amount (an income: 예상 / 받음) */
  tag?: string
  /** what the card is (수입 · 통장 · 지출), small at its top right */
  type?: string
  /** an account card (mock 2026-12-06): what came in and what is left, each a row, in place of the one amount */
  rows?: readonly FlowRow[]
  /** with `rows`: the card's date under them, at the right (an income, a spending) */
  when?: string
}
/**
 * One row of a card (the user's mock, 2026-12-10): a dot in its meaning's mark before the label, the amount in ink (grey
 * at ₩0); `strong` a bigger row (남음, 잔액) with a line above it when `split`; `badge` a small word beside the label —
 * 주의 (the warning) for a month that takes more than it brings, 경고 (danger) for a balance below zero.
 */
export interface FlowRow {
  label: string
  value: string
  color?: string
  strong?: boolean
  dot?: string
  split?: boolean
  badge?: { text: string; tone: 'warn' | 'danger' }
}
export interface FlowLink {
  key: string
  from: string
  to: string
  value: number
  color: string
  tip: string
}
const curve = (x0: number, y0: number, x1: number, y1: number) => {
  const xm = (x0 + x1) / 2
  return `M ${x0} ${y0.toFixed(1)} C ${xm} ${y0.toFixed(1)}, ${xm} ${y1.toFixed(1)}, ${x1} ${y1.toFixed(1)}`
}
/** each ribbon's path and thickness; ribbons leave and enter a card stacked, centred on it */
export function ribbonPaths(nodes: readonly FlowNode[], links: readonly FlowLink[], scale: number) {
  const by = Object.fromEntries(nodes.map((n) => [n.key, n]))
  const wOf = (v: number) => Math.max(2, v * scale)
  const outY: Record<string, number> = {}
  const inY: Record<string, number> = {}
  for (const n of nodes) {
    const so = links.filter((l) => l.from === n.key).reduce((t, l) => t + wOf(l.value), 0)
    const si = links.filter((l) => l.to === n.key).reduce((t, l) => t + wOf(l.value), 0)
    outY[n.key] = n.y + n.h / 2 - so / 2
    inY[n.key] = n.y + n.h / 2 - si / 2
  }
  return links
    .filter((l) => by[l.from] && by[l.to])
    .map((l) => {
      const w = wOf(l.value)
      const a = by[l.from]!
      const b = by[l.to]!
      const y0 = outY[l.from]! + w / 2
      const y1 = inY[l.to]! + w / 2
      outY[l.from]! += w
      inY[l.to]! += w
      return { ...l, d: curve(a.x + a.w, y0, b.x, y1), w: w.toFixed(1) }
    })
}
/** an amount keeps its size while it fits the card and gets smaller when it would not (amounts are never cut) */
export const amountPx = (n: FlowNode) =>
  Math.max(
    11,
    Math.min(
      n.kind !== undefined ? 15 : 17,
      Math.floor(
        (n.w - 26 - (!n.big && n.icon && n.kind === undefined ? 40 : 0)) / (n.amount.length * 0.62),
      ),
    ),
  )
/** a card's border: picked (2px, the brand), dashed or short (the warning), a kind card (a hairline), the rest */
export const edge = (n: FlowNode, pick: boolean | undefined, selected: string | null | undefined) =>
  pick && selected === n.key
    ? 'border-2 border-brand px-2.75! py-2.25!'
    : n.dashed
      ? 'border border-dashed border-warn'
      : n.warn
        ? 'border border-warn'
        : n.kind !== undefined
          ? 'border border-line'
          : 'border border-line-2'
/** a card's ground: the warning's for a dashed or short card, else the card's */
export const ground = (n: FlowNode) => (n.dashed || n.warn ? 'bg-warn-soft' : 'bg-card')
