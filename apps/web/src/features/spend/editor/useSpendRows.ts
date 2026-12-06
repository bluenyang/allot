import { bufferGauge, replan as doReplan } from '@allot/core/calc'
import { computed } from 'vue'

import { mark } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { roundYmOf } from '../../../lib/month'
import { store } from '../../../lib/store'
import { DATE, md } from './constants'
import type { SpendCard } from './useSpendCard'
import type { SpendDates } from './useSpendDates'
import type { SpendFields } from './useSpendFields'
import type { SpendMoney } from './useSpendMoney'
import type { SpendPlan } from './useSpendPlan'
import type { SpendReplan } from './useSpendReplan'

type Ctx = SpendFields & SpendCard & SpendDates & SpendReplan & SpendMoney & SpendPlan

/** Step 3 and the summary line: the rounds shown, the lines about them, the buffer gauge. */
export function useSpendRows(ctx: Ctx) {
  const {
    I,
    today,
    name,
    amount,
    currency,
    bought,
    how,
    payBy,
    lumpState,
    isBuf,
    multi,
    countN,
    feeEff,
    replan,
    outcome,
    planned,
    principal,
    foreign,
    bufAcc,
    billDate,
  } = ctx
  interface Row {
    no: number
    date: string
    amount: number
    state: 'left' | 'paid' | 'merged'
    edited: boolean
  }
  const rows = computed<Row[]>(() => {
    if (!replan.value && I) {
      // the stored rounds as they are; a lump sum's one round follows the state control
      return [...I.rounds]
        .sort((a, b) => a.no - b.no)
        .map((r) => ({
          no: r.no,
          date: r.date,
          amount: r.amount,
          edited: r.edited,
          state:
            r.state === 'merged'
              ? 'merged'
              : how.value === 'lump'
                ? lumpState.value === 'paid'
                  ? 'paid'
                  : 'left'
                : r.state,
        }))
    }
    const out = I
      ? outcome.value!.rounds
      : doReplan([], planned.value, how.value, lumpState.value).rounds
    return out.map((r) => ({
      no: r.no,
      date: r.date,
      amount: r.amount,
      edited: false,
      state: r.state,
    }))
  })
  const live = computed(() => rows.value.filter((r) => r.state !== 'merged'))
  const total = computed(() => live.value.reduce((a, r) => a + r.amount, 0))
  const planLine = computed(() => {
    const f = live.value[0]?.date ?? ''
    const n = replan.value ? countN.value : I?.how === 'lump' ? 1 : (I?.count ?? 1)
    if (how.value === 'lump')
      return t('spending.ed.planLump', { date: md(f), total: fmtMoney(total.value) })
    if (isBuf.value) return t('spending.ed.planBuffer', { date: md(f), n })
    if (how.value === 'split') return t('spending.ed.planSplit', { date: md(f), n })
    return (
      t('spending.ed.planInst', { date: md(f), n }) +
      (feeEff.value > 0
        ? t('spending.ed.planFee', { fee: fmtMoney(feeEff.value), total: fmtMoney(total.value) })
        : t('spending.ed.planFree'))
    )
  })
  const eachLine = computed(() =>
    isBuf.value
      ? t('spending.ed.eachBuffer', { amount: fmtMoney(live.value[0]?.amount ?? 0) })
      : multi.value
        ? t('spending.ed.each', { amount: fmtMoney(live.value[0]?.amount ?? 0) })
        : fmtMoney(total.value),
  )
  const remainder = computed(() => {
    const l = live.value
    return multi.value && l.length > 1 && !l.some((r) => r.edited)
      ? l[l.length - 1]!.amount - l[0]!.amount
      : 0
  })
  const planHint = computed(() => {
    if (!multi.value)
      return t(payBy.value === 'card' ? 'spending.ed.hintLumpCard' : 'spending.ed.hintLumpPay')
    return (
      (remainder.value > 0
        ? t('spending.ed.hintRemainder', { amount: fmtMoney(remainder.value) })
        : '') + t('spending.ed.hintMulti')
    )
  })
  const whereLine = computed(() => {
    if (how.value === 'lump' && lumpState.value === 'cancelled')
      return t('spending.inst.reflectNone')
    if (isBuf.value) return t('spending.ed.whereBuffer', { date: md(billDate.value) })
    // the month that counts the first round (spec 018 S-5): a card bill with the pay before it, any other round by its date
    const f = live.value[0]?.date
    const m =
      f && DATE.test(f)
        ? Number(roundYmOf({ how: how.value, payBy: payBy.value }, { date: f }).slice(5, 7))
        : 0
    if (how.value === 'installment' && payBy.value === 'card')
      return t('spending.ed.whereMultiCard')
    const k =
      `spending.ed.${multi.value ? 'whereMulti' : 'whereLump'}${payBy.value === 'subs' ? 'Subs' : 'Rem'}` as 'spending.ed.whereLumpRem'
    return t(k, { month: m })
  })
  const summary = computed(() => ({
    name: name.value.trim() || '—',
    date: md(bought.value),
    amt:
      (foreign.value
        ? `${currency.value} ${typeof amount.value === 'number' ? amount.value.toFixed(2) : '—'} · `
        : '') + fmtMoney(principal.value),
  }))
  /** The buffer gauge (S-8): the account's buffer, what other buffer uses have not refilled yet, and this spending on top. */
  const gauge = computed(() => {
    const acc = bufAcc.value
    if (!acc) return null
    const g = bufferGauge(acc, store, today, I?.id)
    const use = g.used + principal.value
    const left = g.left - principal.value
    const l = live.value
    const lastD = l[l.length - 1]?.date ?? ''
    return {
      buffer: g.buffer,
      use,
      left,
      short: left < 0 ? -left : 0,
      until: DATE.test(lastD) ? `${lastD.slice(0, 4)}. ${lastD.slice(5, 7)}` : '—',
      each: l[0]?.amount ?? 0,
    }
  })
  const gaugeParts = computed(() => {
    const g = gauge.value
    if (!g) return []
    return [
      {
        label: t('spending.d22.gaugeUsed'),
        value: Math.min(Math.max(g.use, 0), Math.max(g.buffer, g.use)),
        color: g.short ? mark('warn') : mark('spend'),
      },
      { label: t('spending.ed.gaugeLeft'), value: Math.max(g.left, 0), color: 'bg-neutral' },
    ]
  })

  return {
    rows,
    live,
    total,
    planLine,
    eachLine,
    remainder,
    planHint,
    whereLine,
    summary,
    gauge,
    gaugeParts,
  }
}
export type SpendRows = ReturnType<typeof useSpendRows>
