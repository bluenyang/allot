import type { ActualAmount, Spending, SpendingRound } from '../data/types.ts'

/** What an actual amount is for: a subscription's charge of a month, a lump-sum spending, one round of a spending. */
export type ActualKey =
  | { subject: 'sub'; subId: string; ym: string }
  | { subject: 'spend'; spendingId: string }
  | { subject: 'round'; spendingId: string; roundNo: number }

/** The actual amount written down for `key` (one per key, D-1), or undefined. The one place a key is matched. */
export function actualFor(
  actuals: readonly ActualAmount[] | undefined,
  key: ActualKey,
): ActualAmount | undefined {
  if (!actuals?.length) return undefined
  return actuals.find(
    (a) =>
      a.subject === key.subject &&
      (key.subject === 'sub'
        ? a.subId === key.subId && a.ym === key.ym
        : key.subject === 'spend'
          ? a.spendingId === key.spendingId
          : a.spendingId === key.spendingId && a.roundNo === key.roundNo),
  )
}

/**
 * The actual amount of a spending's round (D-1): a lump sum's is its 'spend' row (else a 'round' row of round 1, as a
 * lump sum is one round); every other spending's is the 'round' row of that round.
 */
export function roundActual(
  actuals: readonly ActualAmount[] | undefined,
  spending: Pick<Spending, 'id' | 'how'>,
  round: Pick<SpendingRound, 'no'>,
): ActualAmount | undefined {
  if (!actuals?.length) return undefined
  if (spending.how === 'lump')
    return (
      actualFor(actuals, { subject: 'spend', spendingId: spending.id }) ??
      actualFor(actuals, { subject: 'round', spendingId: spending.id, roundNo: round.no })
    )
  return actualFor(actuals, { subject: 'round', spendingId: spending.id, roundNo: round.no })
}
