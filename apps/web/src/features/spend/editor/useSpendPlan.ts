import { addYm, replan as doReplan, planRounds } from '@allot/core/calc'
import type { SpendingRound, SpendInterval } from '@allot/core/data/types'
import { computed, watch } from 'vue'

import { t } from '../../../i18n'
import { store } from '../../../lib/store'
import { DATE } from './constants'
import type { SpendCard } from './useSpendCard'
import type { SpendDates } from './useSpendDates'
import type { SpendFields } from './useSpendFields'
import type { SpendMoney } from './useSpendMoney'
import type { SpendReplan } from './useSpendReplan'

type Ctx = SpendFields & SpendCard & SpendDates & SpendReplan & SpendMoney

/** The rounds the inputs give (`planRounds`), what will be saved (`replan`) and the warning about the marks lost. */
export function useSpendPlan(ctx: Ctx) {
  const {
    I,
    bought,
    how,
    payBy,
    countOk,
    countN,
    isBuf,
    refill,
    first,
    principal,
    feeEff,
    interval,
    customDates,
    customRound,
    card,
    off,
    cardDay,
    replan,
    lumpState,
  } = ctx
  function planOf(over: { interval?: SpendInterval } = {}): SpendingRound[] {
    if (!countOk.value || !DATE.test(bought.value)) return []
    const f = first.value
    const sp = how.value === 'split'
    try {
      if (isBuf.value) {
        if (!DATE.test(refill.value)) return []
        return planRounds(
          {
            bought: bought.value,
            how: 'buffer',
            payBy: 'card',
            count: countN.value,
            principal: principal.value,
            refillFrom: refill.value,
          },
          store.settings,
          off.value,
        )
      }
      let r = planRounds(
        {
          bought: bought.value,
          how: how.value,
          payBy: payBy.value,
          count: countN.value,
          principal: principal.value,
          fee: feeEff.value,
          interval: sp ? (over.interval ?? interval.value) : null,
          first: DATE.test(f) ? f : bought.value,
          dates:
            sp && (over.interval ?? interval.value) === 'custom' ? customDates.value : undefined,
          billingDay: card.value?.billingDay ?? null,
          usageFrom: card.value?.usageFrom ?? null,
        },
        store.settings,
        off.value,
      )
      // a first date the user set: the card goes on from it, month after month, on the billing day
      if (!sp && DATE.test(f) && r[0] && r[0].date !== f) {
        r = r.map((x, i) => ({ ...x, date: i === 0 ? f : cardDay(addYm(f.slice(0, 7), i)) }))
      }
      return r
    } catch {
      return []
    }
  }
  const planned = computed(() => planOf())
  // one date per round for "날짜 직접 정하기": kept while the count or the first date moves, new ones follow the month rhythm
  watch(
    [customRound, countN, countOk, first],
    () => {
      if (!customRound.value || !countOk.value) return
      const n = countN.value
      if (customDates.value.length === n) return
      const base = planOf({ interval: 'monthly' }).map((r) => r.date)
      customDates.value = Array.from({ length: n }, (_, i) => customDates.value[i] || base[i] || '')
    },
    { immediate: true },
  )
  /** The rounds that will be saved when the inputs changed: `replan` (calc.ts) is the one rule, and step 3 lists exactly these. */
  const outcome = computed(() => {
    if (!I || !replan.value) return null
    return doReplan(I.rounds, planned.value, how.value, lumpState.value)
  })
  /** The warning: the inputs changed and the stored rounds carry marks (paid, edited, merged). */
  const losing = computed(() => {
    if (!I || !replan.value) return null
    const paid = I.rounds.filter((r) => r.state === 'paid').length
    const edited = I.rounds.filter((r) => r.edited && r.state !== 'merged').length
    const merged = I.rounds.filter((r) => r.state === 'merged').length
    return paid || edited || merged ? { paid, edited, merged } : null
  })
  const marks = computed(() => {
    const l = losing.value
    if (!l) return ''
    return [
      l.paid && t('spending.ed.markPaid', { n: l.paid }),
      l.edited && t('spending.ed.markEdited', { n: l.edited }),
      l.merged && t('spending.ed.markMerged', { n: l.merged }),
    ]
      .filter(Boolean)
      .join(' · ')
  })

  return { planOf, planned, outcome, losing, marks }
}
export type SpendPlan = ReturnType<typeof useSpendPlan>
