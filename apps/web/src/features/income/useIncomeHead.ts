import { monthMoney, parseDate, phaseNumbers, ymd } from '@allot/core/calc'
import { computed, onBeforeUnmount, ref } from 'vue'

import type { MonthBand } from '../../components/ui/MonthPicker.vue'
import { t } from '../../i18n'
import { monthLong } from '../../lib/format'
import { incomeFigures } from '../../lib/income-page'
import { monthDatesOf, periodLabel, ymOfDay } from '../../lib/month'
import { localToday } from '../../lib/now'
import { store } from '../../lib/store'
import { view } from '../../lib/view'

/** The page's month, the money of it, the phase and the head's line; the phone flag. */
export function useIncomeHead() {
  const today = ymd(localToday())
  const thisYm = ymOfDay(today)
  const ym = computed({
    get: () => view.ym,
    set: (v: string) => {
      if (v) view.ym = v
    },
  })
  const month = computed(() => Number(ym.value.slice(5, 7)))
  const monthName = computed(() => monthLong(month.value))

  const money = computed(() => monthMoney(store, ym.value))
  const income = computed(() => money.value.income)
  const left = computed(() => money.value.dist.remainder)
  const fig = computed(() => incomeFigures(income.value))

  // phone: segmented tabs and cards instead of the table (the design's MIncome)
  const phoneMq = window.matchMedia('(max-width: 760px)')
  const phone = ref(phoneMq.matches)
  const onMq = () => {
    phone.value = phoneMq.matches
  }
  phoneMq.addEventListener('change', onMq)
  onBeforeUnmount(() => phoneMq.removeEventListener('change', onMq))

  // ---------- the head: the month's line, the phase, the month's dates ----------
  const phase = computed(() => money.value.dist.phase)
  const phaseNo = computed(() =>
    phase.value ? (phaseNumbers(store.phases)[phase.value.id] ?? 0) : 0,
  )
  const phaseText = computed(() =>
    phase.value
      ? t('flow.phaseChip', { n: phaseNo.value, name: phase.value.name })
      : t('shell.outOfPhase'),
  )
  // the dates the month stands for, next to its name when the basis is not the calendar (spec 018 S-3)
  const period = computed(() => periodLabel(ym.value))
  const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))
  /** The month picker's band under each month: the phase it belongs to (as 현황's). */
  const band = (m: string): MonthBand | undefined => {
    const p = store.phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
    if (!p) return undefined
    const n = phaseNumbers(store.phases)[p.id] ?? 0
    const two = n % 2 === 0
    return {
      color: two ? 'bg-brand' : 'bg-neutral',
      note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined,
      noteColor: two ? 'text-brand' : 'text-ink-2',
      aria: t('flow.phaseChip', { n, name: p.name }),
    }
  }
  const payDate = computed(() => monthDatesOf(ym.value).pay.date)
  /** "12월 · 정기 수입 1건 · 오늘 월급 들어올 날" */
  const headDesc = computed(() => {
    const bits = [monthName.value, t('income.regularN', { n: fig.value.regular })]
    if (ym.value === thisYm) {
      const salary = income.value.rows.find((r) => r.key === 'salary')
      const d = Math.round(
        (parseDate(payDate.value).getTime() - parseDate(today).getTime()) / 86_400_000,
      )
      if (salary?.received !== null && salary?.received !== undefined) bits.push(t('income.payGot'))
      else if (d === 0) bits.push(t('income.payToday'))
      else if (d > 0) bits.push(t('income.payIn', { n: d }))
    }
    return bits.join(' · ')
  })

  return {
    today,
    thisYm,
    ym,
    month,
    monthName,
    money,
    income,
    left,
    fig,
    phone,
    phaseText,
    period,
    phaseTip,
    band,
    headDesc,
  }
}
