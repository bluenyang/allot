import type { Account, Phase } from '../data/types.ts'

export type Tone = 'muted' | 'ok' | 'warn' | 'bad'
/** One cell of the "들어오는 돈" strip; `action` is a button beside the value (총액 수정). */
export interface BudgetCell {
  label: string
  value: string
  sub?: string
  action?: { label: string; aria: string }
}
export interface BudgetProg {
  label: string
  value: string
  w: number
  tone?: Tone
}
/** A KPI card; `later` = a balance, a total so far, a projection or a goal: drawn in the second row (spec 014 S-8). */
export interface BudgetKpi {
  label: string
  value: string
  sub: string
  tone?: Tone
  progs?: BudgetProg[]
  later?: boolean
}
export interface BudgetRow {
  id: string
  name: string
  /** the kind tag; '' for none */
  tag: string
  /** small tags after the kind: "2027-01부터", "2026-12부터 멈춤" */
  flags: string[]
  /** the line under the name: the pay method, or "bank …1234" */
  line: string
  main: string
  sub: string
  meta: string
  /** progress: a bar of `w` percent (null = no bar) and its text */
  prog: { w: number | null; text: string; tone?: Tone }
  color: string
  amount: number
}
/** The colours of the items in their order (the canvas list: primary, secondary green, info, signal, greys). */
export const ITEM_COLORS = [
  'var(--primary)',
  'var(--primary-mid)',
  'var(--info)',
  'var(--accent)',
  'var(--c5)',
  'var(--c3)',
  'var(--c7)',
] as const
export const itemColor = (i: number) => ITEM_COLORS[i % ITEM_COLORS.length]!

/** The account line of an item: "bank …1234", the bank or the digits alone, '' for neither. */
export const accountLine = (a: Pick<Account, 'bank' | 'last4'>) =>
  [a.bank ?? '', a.last4 ? `…${a.last4}` : ''].filter(Boolean).join(' ')

/** An item's monthly amount in `phase`, before its start and stop months are applied: the phase's own amount when it has one (S-4). */
export function baseAmount(
  x: { amount?: number; amounts?: Record<string, number> },
  phase: Phase | null,
): { amount: number; phased: boolean } {
  if (phase && x.amounts && Object.hasOwn(x.amounts, phase.id))
    return { amount: x.amounts[phase.id]!, phased: true }
  return { amount: x.amount ?? 0, phased: false }
}
