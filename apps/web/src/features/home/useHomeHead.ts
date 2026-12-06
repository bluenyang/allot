import { parseDate, phaseNumbers } from '@allot/core/calc'
import { computed } from 'vue'

import type { MonthBand } from '../../components/ui/MonthPicker.vue'
import { lang, t } from '../../i18n'
import { weekdayShort } from '../../lib/format'
import { periodLabel } from '../../lib/month'
import { store } from '../../lib/store'
import type { HomeBase } from './useHomeBase'

/** The head: today and the month's dates, the phase. */
export function useHomeHead(base: HomeBase) {
  const { today, now, ym, h, dist, dates, isNow, monthTitle, d22 } = base
  const dayDiff = (iso: string) =>
    Math.round((parseDate(iso).getTime() - parseDate(today).getTime()) / 86_400_000)
  /** "12월 25일 금요일 · 오늘 월급날, 내일 분배": today and what the pay and the split do soon (this month only). */
  const headDesc = computed(() => {
    if (!isNow.value) return [monthTitle.value, periodLabel(ym.value)].filter(Boolean).join(' · ')
    const dateText = now.toLocaleDateString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    })
    const p = dayDiff(dates.value.pay.date)
    const x = dayDiff(dates.value.transfer.date)
    const bits = [
      p === 0 ? d22('payToday') : p > 0 && p <= 14 ? d22('payIn', { n: p }) : '',
      x === 0
        ? d22('xferToday')
        : x === 1
          ? d22('xferTomorrow')
          : x > 1 && x <= 14
            ? d22('xferIn', { n: x })
            : '',
    ].filter(Boolean)
    return bits.length ? `${dateText} · ${bits.join(', ')}` : dateText
  })
  const period = computed(() => periodLabel(ym.value))
  const phaseNo = computed(() =>
    dist.value.phase ? (phaseNumbers(store.phases)[dist.value.phase.id] ?? 0) : 0,
  )
  const phaseText = computed(() =>
    dist.value.phase
      ? t('flow.phaseChip', { n: phaseNo.value, name: dist.value.phase.name })
      : t('shell.outOfPhase'),
  )
  const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))
  /** The month picker's band under each month: the phase it belongs to (as the gallery: alternate phases neutral / brand). */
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
  const moved = (s: 'before' | 'after' | null) =>
    s === 'before' ? t('dashboard.movedBefore') : s === 'after' ? t('dashboard.movedAfter') : ''
  /** The note after a monthly date: moved, or no business day within the limit (review 2, F3). */
  const note = (x: { shifted: 'before' | 'after' | null; unresolved?: true }) =>
    x.unresolved
      ? ` (${t('calendar.noBizDay')})`
      : x.shifted === 'before'
        ? ` (${t('calendar.before')})`
        : x.shifted === 'after'
          ? ` (${t('calendar.after')})`
          : ''
  const md = (s: string) => {
    const d = parseDate(s)
    return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})`
  }
  const cardBillsTip = computed(() =>
    [
      t('dashboard.cardBillsTip'),
      ...h.cardBills.value.map(
        ({ card, at }) =>
          t('dashboard.cardBillLine', { name: card.name, date: md(at.date) }) + note(at),
      ),
    ].join('\n'),
  )
  return {
    headDesc,
    period,
    phaseText,
    phaseTip,
    band,
    moved,
    note,
    md,
    cardBillsTip,
  }
}
