import { computed } from 'vue'

import { feeOf } from './constants'
import type { SpendCard } from './useSpendCard'
import type { SpendDates } from './useSpendDates'
import type { SpendFields } from './useSpendFields'

/** Did what decides the rounds change? `replan` says so; it is the one switch between stored and worked-out rounds. */
export function useSpendReplan(f: SpendFields & SpendCard & SpendDates) {
  const {
    I,
    storedFirst,
    storedCustom,
    amountN,
    currency,
    how,
    countN,
    feeEff,
    interval,
    isBuf,
    refill,
    first,
    customRound,
    customDates,
    payBy,
    cardId,
  } = f
  const keyOf = (k: {
    amount: number
    currency: string
    how: string
    n: number
    fee: number
    interval: string | null
    first: string
    dates: string[] | null
    card: boolean | 'x'
    cardId: string
  }) => JSON.stringify(k)
  const initialKey = I
    ? keyOf({
        amount: I.amount,
        currency: I.currency,
        how: I.how,
        n: I.how === 'lump' ? 1 : I.count,
        fee: feeOf(I.how, I.payBy, I.fee),
        interval: I.interval,
        first: I.how === 'buffer' ? (I.refillFrom ?? storedFirst) : storedFirst,
        dates: I.interval === 'custom' ? storedCustom : null,
        card: I.how === 'split' ? 'x' : I.payBy === 'card',
        cardId: I.payBy === 'card' ? (I.cardId ?? '') : '',
      })
    : ''
  const currentKey = computed(() =>
    keyOf({
      amount: amountN.value,
      currency: currency.value,
      how: how.value,
      n: countN.value,
      fee: feeEff.value,
      interval: how.value === 'split' ? interval.value : null,
      first: isBuf.value ? refill.value : first.value,
      dates: customRound.value ? customDates.value : null,
      card: how.value === 'split' ? 'x' : payBy.value === 'card',
      cardId: payBy.value === 'card' ? cardId.value : '',
    }),
  )
  const replan = computed(() => !I || currentKey.value !== initialKey)

  return { replan }
}
export type SpendReplan = ReturnType<typeof useSpendReplan>
