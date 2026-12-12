import type { Settings, Spending } from '../data/types.ts'
import { cardBillDate, type BillCard } from './billing.ts'
import { liveRounds } from './rounds.ts'

/**
 * A buffer use's one card payment (spec 027 R-1, D-1): the card bill that takes the whole purchase out of the paying
 * account's buffer — on the card's bill date for the day it was bought, for what its live rounds still count (the refills
 * are the rounds). null for a spending that is not a buffer use. The projection (`movesIn`), the general state
 * (`spendState`) and the screens read this one line.
 */
export function bufferBill(
  sp: Spending,
  card: BillCard | null | undefined,
  s: Settings,
  off: ReadonlySet<string>,
): { date: string; amount: number } | null {
  if (sp.how !== 'buffer') return null
  return {
    date: cardBillDate(sp.bought, card, s, off),
    amount: liveRounds([sp]).reduce((a, x) => a + x.round.amount, 0),
  }
}
