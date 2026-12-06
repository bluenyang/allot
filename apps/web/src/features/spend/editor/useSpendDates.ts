import { addYm, cardBillDate, monthDay, needsHolidays, payDayFrom, shiftOf } from '@allot/core/calc'
import { computed, ref, watch } from 'vue'

import { t } from '../../../i18n'
import { offDays } from '../../../lib/holidays-lazy'
import { store } from '../../../lib/store'
import { DATE } from './constants'
import type { SpendCard } from './useSpendCard'
import type { SpendFields } from './useSpendFields'

/** The dates: the holidays in play, the card bill, the first round and the refill start. */
export function useSpendDates(f: SpendFields & SpendCard) {
  const { I, storedFirst, bought, how, payBy, cardId, countOk, countN, card, billingDay } = f
  // Holidays for every month a billing date is worked out in (review 8).
  const off = computed<ReadonlySet<string>>(() => {
    if (!needsHolidays(store.settings, store.schedules) || !DATE.test(bought.value))
      return new Set()
    const n = countOk.value ? countN.value : 1
    const yms = [
      bought.value.slice(0, 7),
      ...(firstManual.value && DATE.test(firstVal.value) ? [firstVal.value.slice(0, 7)] : []),
      ...(refillManual.value && DATE.test(refillVal.value) ? [refillVal.value.slice(0, 7)] : []),
    ].sort()
    // a card with a usage period bills up to two months after the purchase (spec 018 S-2): one month more than before
    return (
      offDays(
        store.holidaySets,
        `${addYm(yms[0]!, -1)}-01`,
        `${addYm(yms[yms.length - 1]!, n + 4)}-01`,
      ) ?? new Set()
    )
  })
  // a card's billing dates are a run of dates, one in each calendar month: they do not follow the month basis (spec 018 S-3)
  const cardDay = (ym: string) =>
    monthDay(ym, billingDay.value, shiftOf(store.settings, 'billing'), off.value).date
  /** The card bill of the purchase: the first billing date after the card's usage period ends (spec 018 S-2). */
  const billDate = computed(() =>
    DATE.test(bought.value)
      ? cardBillDate(bought.value, card.value, store.settings, off.value)
      : '',
  )
  /** The date the first round gets when the user does not set one: a card is billed on its bill date, the others pay on the day. */
  const defaultFirst = computed(() =>
    !DATE.test(bought.value)
      ? ''
      : how.value !== 'split' && payBy.value === 'card'
        ? billDate.value
        : bought.value,
  )
  const firstVal = ref(storedFirst)
  const firstManual = ref(!!I) // an edit starts from the stored first date; changing what it follows from takes the default again
  const first = computed({
    get: () => (firstManual.value ? firstVal.value : defaultFirst.value),
    set: (v: string) => {
      firstVal.value = v
      firstManual.value = true
    },
  })
  watch([bought, how, () => payBy.value === 'card', cardId], () => {
    firstManual.value = false
  })
  /** A buffer use: the card bill's date, and the refill start (default: the first pay day on or after the bill, S-8). */
  const defaultRefill = computed(() =>
    billDate.value ? payDayFrom(billDate.value, store.settings, off.value) : '',
  )
  const refillVal = ref(I?.refillFrom ?? '')
  const refillManual = ref(!!I?.refillFrom)
  const refill = computed({
    get: () => (refillManual.value ? refillVal.value : defaultRefill.value),
    set: (v: string) => {
      refillVal.value = v
      refillManual.value = true
    },
  })
  watch([bought, how, cardId], () => {
    refillManual.value = false
  })
  const firstLabel = computed(() =>
    t(
      how.value === 'installment'
        ? 'spending.ed.firstInst'
        : how.value === 'split'
          ? 'spending.ed.firstSplit'
          : payBy.value === 'card'
            ? 'spending.ed.firstLump'
            : 'spending.ed.firstPay',
    ),
  )

  return {
    off,
    cardDay,
    billDate,
    defaultFirst,
    firstVal,
    firstManual,
    first,
    defaultRefill,
    refillVal,
    refillManual,
    refill,
    firstLabel,
  }
}
export type SpendDates = ReturnType<typeof useSpendDates>
