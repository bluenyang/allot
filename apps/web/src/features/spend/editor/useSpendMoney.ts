import { num, spendingKrw } from '@allot/core/calc'
import { computed } from 'vue'

import { t } from '../../../i18n'
import { rateFor, rateNum } from '../../../lib/currency'
import { store } from '../../../lib/store'
import type { SpendFields } from './useSpendFields'
import type { SpendReplan } from './useSpendReplan'

/** The principal in won: today's rate and buffer of a foreign currency, kept from the stored one when the plan is kept. */
export function useSpendMoney(f: SpendFields & SpendReplan) {
  const { I, currency, amountN, replan } = f
  /** Today's rate and buffer of the picked foreign currency: the settings' for USD (as before), the list's for another code. */
  const fxDefault = computed(
    () =>
      rateFor(currency.value, store.settings, store.currencies) ?? {
        rate: store.settings.fxRate,
        buffer: store.settings.fxBuffer,
      },
  )
  const foreign = computed(() => currency.value !== 'KRW')
  const rate = computed(() =>
    foreign.value
      ? I?.currency === currency.value && I.fxRate
        ? I.fxRate
        : fxDefault.value.rate
      : null,
  )
  // the buffer is fixed with the rate when the spending is saved: an edit that keeps the rounds keeps the stored one, a new plan takes today's
  const buffer = computed(() =>
    foreign.value
      ? I?.currency === currency.value && I.fxBuffer !== null && !replan.value
        ? I.fxBuffer
        : fxDefault.value.buffer
      : null,
  )
  const principal = computed(() =>
    Number.isFinite(amountN.value)
      ? spendingKrw(amountN.value, currency.value, {
          fxRate: rate.value ?? fxDefault.value.rate,
          fxBuffer: buffer.value ?? fxDefault.value.buffer,
        })
      : 0,
  )
  const usdLine = computed(() => {
    const r = rate.value ?? fxDefault.value.rate
    return t('spending.ed.fxValue', {
      rate: currency.value === 'USD' ? num(r) : rateNum(r),
      buffer: buffer.value ?? fxDefault.value.buffer,
    })
  })

  return { fxDefault, foreign, rate, buffer, principal, usdLine }
}
export type SpendMoney = ReturnType<typeof useSpendMoney>
