import { addYm, monthMoney } from '@allot/core/calc'
import { computed, type ComputedRef } from 'vue'

import type { DiffBar } from '../../components/ui/DiffBars.vue'
import { mark, soft } from '../../components/ui/tone'
import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { manLegend, monthShort } from '../../lib/format'
import { averageDiff, incomeHistory } from '../../lib/income-page'
import { monthDatesOf } from '../../lib/month'
import { store } from '../../lib/store'
import { monthsAround, trendOf } from '../../lib/trend'
import { accountName, diffInk, signed, ymText } from './format'
import type { useIncomeHead } from './useIncomeHead'
import type { Row } from './useIncomeRows'

type Head = ReturnType<typeof useIncomeHead>

/** The three numbers, the bar, the last six months' bars and the aside's figures. */
export function useIncomeSummary(
  head: Head,
  monthRows: ComputedRef<Row[]>,
  salaryRule: ComputedRef<string>,
) {
  const { ym, thisYm, income, left, fig, money } = head
  // the tiles' trend (2026-12-06): what was expected, what came in and the difference, the last six months
  const incSeries = computed(() =>
    monthsAround(ym.value, 5).map((m) => ({ ym: m, x: monthMoney(store, m).income })),
  )
  const incTrend = (k: 'expected' | 'total' | 'diff') =>
    trendOf(
      incSeries.value.map(({ ym: m, x }) => ({ ym: m, v: x[k] })),
      thisYm,
      `(${t('mf.expected')})`,
    )
  /** The 받은 돈 tile's line: short, as the other tiles' lines; the full sentence is its tooltip. */
  const receivedNote = computed(() => {
    const f = fig.value
    const ex = f.extras ? t('income.extrasN', { n: f.extras }) : ''
    const text = [
      f.waiting
        ? t('income.waitingShort', { n: f.waiting })
        : t('income.gotAll', { n: f.confirmed }),
      ex,
    ]
      .filter(Boolean)
      .join(' · ')
    const tip = [
      f.waiting ? t('income.waiting', { n: f.waiting }) : t('income.gotAll', { n: f.confirmed }),
      ex,
    ]
      .filter(Boolean)
      .join(' · ')
    return f.waiting ? { text, tip } : text
  })
  /** The 차이 tile's line: 여유 before → after once something is in, else that writing it changes 여유 at once. */
  const diffNote = computed(() =>
    fig.value.confirmed || fig.value.extras
      ? t('income.diffNoteLeft', {
          before: fmtMoney(left.value - income.value.diff),
          after: fmtMoney(left.value),
        })
      : t('income.diffNoteWait'),
  )
  const bar = computed(() => [
    { label: t('income.barGot'), value: fig.value.got, color: mark('in') },
    {
      label: t('income.barEst'),
      value: fig.value.est,
      color: mark('in'),
      dashed: true,
      bg: soft('in'),
    },
  ])

  // ---------- the last six months: two-sided bars (more / less than expected), each month's numbers in its tooltip ----------
  const history = computed(() => incomeHistory(store, ym.value))
  const hist = computed<DiffBar[]>(() =>
    history.value.map((h) => ({
      label: monthShort(Number(h.ym.slice(5, 7))),
      value: h.diff,
      current: h.ym === ym.value,
      none: !h.written,
      short: h.diff === 0 ? '0' : (h.diff > 0 ? '+' : '−') + manLegend(Math.abs(h.diff)),
      tip: h.written
        ? t('income.histTip', {
            ym: ymText(h.ym),
            expected: fmtMoney(h.expected),
            total: fmtMoney(h.total),
            diff: signed(h.diff),
          })
        : t('income.histTipNone', { ym: ymText(h.ym), expected: fmtMoney(h.expected) }),
    })),
  )
  const histUp = computed(() => ({ label: t('income.histUp'), color: mark('rest') }))
  const histDown = computed(() => ({ label: t('income.histDown'), color: mark('warn') }))
  const avg = computed(() => averageDiff(history.value))

  // ---------- the aside ----------
  const days = computed(() =>
    [...monthRows.value].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
  )
  const next = computed(() => monthMoney(store, addYm(ym.value, 1)).income)
  const transferDay = computed(() => Number(monthDatesOf(ym.value).transfer.date.slice(8)))
  const sends = computed(
    () => money.value.dist.rows.filter((r) => r.kind !== 'remainder' && r.amount > 0).length,
  )
  const salaryKv = computed(() => [
    { k: t('income.aside.payDay'), v: salaryRule.value },
    {
      k: t('income.aside.account'),
      v: accountName(store.settings.payAccountId) || t('income.aside.noAccount'),
    },
    {
      k: t('income.aside.split'),
      v: t('income.aside.splitV', { day: transferDay.value, n: sends.value }),
    },
    avg.value
      ? {
          k: t('income.aside.avg', { n: avg.value.n }),
          v: signed(avg.value.avg),
          color: diffInk(avg.value.avg),
          strong: true,
          testid: 'income-avg',
        }
      : { k: t('income.aside.avgK'), v: t('income.aside.avgNone'), testid: 'income-avg' },
  ])
  return {
    incTrend,
    receivedNote,
    diffNote,
    bar,
    hist,
    histUp,
    histDown,
    avg,
    days,
    next,
    salaryKv,
  }
}
