import type { OutgoCard, OutgoItemType } from '../data/types.ts'
import type { MonthState } from '../money/state.ts'

/**
 * The account an outgo card hangs off (S-35): its source account; for a card attached to an income card, the account the
 * salary comes into (the incomes are split there, S-10). '' = the unnamed pay account (no such account named, or gone).
 */
export function outgoCardSource(
  state: Pick<MonthState, 'settings' | 'accounts'>,
  card: Pick<OutgoCard, 'sourceAccountId' | 'sourceIncome'>,
): string {
  const has = (id: string | null | undefined): id is string =>
    !!id && (state.accounts ?? []).some((a) => a.id === id)
  if (card.sourceAccountId) return has(card.sourceAccountId) ? card.sourceAccountId : ''
  return has(state.settings.payAccountId) ? state.settings.payAccountId : ''
}

/** The outgo card (regular or general) that holds item `type`/`id`, if any (one item is in one card only, S-35). */
export function outgoCardOf(
  state: Pick<MonthState, 'outgoCards'>,
  type: OutgoItemType,
  id: string,
): OutgoCard | undefined {
  return state.outgoCards?.find(
    (c) => c.kind !== 'deposit' && c.items.some((i) => i.type === type && i.id === id),
  )
}

/** Where an item of an outgo card leaves (`outgoCardSource` of its card); undefined = it is in no card. */
export function outgoSourceOf(
  state: Pick<MonthState, 'outgoCards' | 'settings' | 'accounts'>,
  type: OutgoItemType,
  id: string,
): string | undefined {
  const card = outgoCardOf(state, type, id)
  return card ? outgoCardSource(state, card) : undefined
}
