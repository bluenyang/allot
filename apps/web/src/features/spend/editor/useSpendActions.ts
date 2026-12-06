import { replan as doReplan } from '@allot/core/calc'
import type { Spending } from '@allot/core/data/types'

import { t } from '../../../i18n'
import { catWord, DATE } from './constants'
import type { SpendCard } from './useSpendCard'
import type { SpendDates } from './useSpendDates'
import type { SpendFields } from './useSpendFields'
import type { SpendMoney } from './useSpendMoney'
import type { SpendPlan } from './useSpendPlan'
import type { SpendReplan } from './useSpendReplan'

type Ctx = SpendFields & SpendCard & SpendDates & SpendReplan & SpendMoney & SpendPlan

/** The check of each step, the step buttons, the draft filled before the save, and the three confirmations. */
export function useSpendActions(ctx: Ctx) {
  const {
    I,
    name,
    note,
    amount,
    currency,
    bought,
    catId,
    catOther,
    catTouched,
    how,
    payBy,
    interval,
    cardId,
    lumpState,
    step,
    askDel,
    askRe,
    error,
    saveDraft,
    remove,
    isBuf,
    multi,
    countOk,
    countN,
    feeOn,
    fee,
    feeEff,
    customRound,
    customDates,
    refill,
    first,
    bufCards,
    rate,
    buffer,
    replan,
    outcome,
    planned,
    losing,
  } = ctx
  // ---------- checks, one per step ----------
  function problem(s: number): string | null {
    if (s === 1) {
      if (!name.value.trim()) return t('spending.ed.needName')
      if (typeof amount.value !== 'number' || !(amount.value >= 0))
        return t('spending.ed.needAmount')
      if (currency.value === 'KRW' && !Number.isInteger(amount.value))
        return t('spending.ed.needWhole')
      if (!DATE.test(bought.value)) return t('spending.ed.needBought')
      return null
    }
    if (isBuf.value && !bufCards.value.some((x) => x.card.id === cardId.value))
      return t('spending.ed.needCard')
    if (multi.value && !countOk.value)
      return t(isBuf.value ? 'spending.ed.needCountBuffer' : 'spending.ed.needCount')
    if (
      feeOn.value &&
      how.value === 'installment' &&
      (typeof fee.value !== 'number' || !Number.isInteger(fee.value) || fee.value < 0)
    )
      return t('spending.ed.needFee')
    if (customRound.value) {
      const i = customDates.value.findIndex((d) => !DATE.test(d))
      if (i >= 0 || customDates.value.length !== countN.value)
        return t('spending.ed.needRoundDate', { no: (i < 0 ? 0 : i) + 1 })
    } else if (isBuf.value) {
      if (!DATE.test(refill.value)) return t('spending.ed.needRefill')
    } else if (!DATE.test(first.value)) return t('spending.ed.needFirst')
    return null
  }
  function next() {
    const p = problem(step.value)
    error.value = p ?? ''
    if (!p) step.value++
  }
  /** Fill the draft from the form just before it is saved (useEditor's validate), or say what is wrong and show that step. */
  function validate(x: Spending): string | null {
    for (const s of [1, 2]) {
      const p = problem(s)
      if (p) {
        step.value = s
        return p
      }
    }
    if (!planned.value.length)
      return t(isBuf.value ? 'spending.ed.needCountBuffer' : 'spending.ed.needCount')
    x.name = name.value.trim()
    x.note = note.value
    x.category =
      I && !catTouched.value
        ? I.category
        : catId.value === 'other'
          ? catOther.value.trim() || catWord('other')
          : catWord(catId.value)
    x.bought = bought.value
    x.amount = amount.value as number
    x.currency = currency.value
    x.fxRate = rate.value
    x.fxBuffer = buffer.value
    x.how = how.value
    x.payBy = payBy.value
    x.count = how.value === 'lump' ? 1 : countN.value
    x.fee = feeEff.value
    x.cancelled =
      how.value === 'lump'
        ? lumpState.value === 'cancelled'
        : !!I && I.how !== 'lump' && I.cancelled
    x.interval = how.value === 'split' ? interval.value : null
    // the card and the refill start are sent back as they are unless changed (spec 013 S-8, S-13)
    x.cardId = payBy.value === 'card' && cardId.value ? cardId.value : null
    x.refillFrom = isBuf.value ? refill.value : null
    if (!replan.value && I) {
      x.rounds = I.rounds.map((r) => ({ ...r }))
      if (how.value === 'lump') {
        const r = x.rounds.find((q) => q.state !== 'merged')
        if (r) r.state = lumpState.value === 'paid' ? 'paid' : 'left'
      }
    } else {
      x.rounds = I
        ? outcome.value!.rounds
        : doReplan([], planned.value, how.value, lumpState.value).rounds
    }
    return null
  }
  function onSave() {
    if (!askRe.value && losing.value) {
      askRe.value = true
      return
    }
    void saveDraft()
  }
  function confirmReplan() {
    askRe.value = false
    void saveDraft()
  }
  async function confirmDelete() {
    askDel.value = false
    await remove()
  }
  const setDate = (i: number, v: string) => {
    customDates.value[i] = v
  }

  return { problem, next, validate, onSave, confirmReplan, confirmDelete, setDate }
}
