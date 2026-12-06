import { livingAt } from '../distribution/groups.ts'
import { outgoCardOf, outgoCardSource } from '../distribution/outgo-source.ts'
import { monthMoney } from './month.ts'
import type { MonthState } from './state.ts'

/**
 * 생활's total line (spec 019 S-35, rc2-15e): what the living target sends that month — its own row of the month's split
 * (`monthMoney`: 나가는 만큼, 고정's phase amount, a month adjustment, 0 once stopped; review rc2-r11 F-1), 0 with no living
 * target — and what leaves from each outgo card of another account than the living target's (the pay account's, another
 * account's): the living items in it that month, in the cards' order; cards with nothing this month are left out.
 */
export function livingSplitAt(
  state: MonthState,
  ym: string,
): { byTarget: number; cards: { id: string; name: string; amount: number }[] } {
  const target = state.targets.find((t) => t.kind === 'living') ?? null
  const home = target?.accountId ?? null
  const byCard = new Map<string, number>()
  for (const r of livingAt(state.livingItems ?? [], state.phases, ym).rows) {
    const card = outgoCardOf(state, 'living', r.item.id)
    if (!card || (home && outgoCardSource(state, card) === home)) continue
    byCard.set(card.id, (byCard.get(card.id) ?? 0) + r.amount)
  }
  const byTarget = target
    ? (monthMoney(state, ym).dist.rows.find((r) => r.key === target.id)?.amount ?? 0)
    : 0
  const cards = (state.outgoCards ?? [])
    .filter((c) => (byCard.get(c.id) ?? 0) !== 0)
    .map((c) => ({ id: c.id, name: c.name, amount: byCard.get(c.id)! }))
  return { byTarget, cards }
}
