import { parseDate, upcomingPayments, ymd } from '@allot/core/calc'

import { t, type MessageKey } from '../../i18n'
import { downloadCsv, wonCell, type CsvCell } from '../../lib/csv'
import { kindDetail, roundSuffix } from '../../lib/labels'
import { periodOfYm, ymOfDay } from '../../lib/month'
import { pricedSettings, store } from '../../lib/store'
import type { useHome } from './useHome'

type HomeData = ReturnType<typeof useHome>
/** What the CSV reads of the month (the refs `useHome` returns, and the month shown). */
export interface HomeCsvInput {
  ym: { value: string }
  dist: HomeData['dist']
  dates: HomeData['dates']
  sends: HomeData['sends']
  xfer: HomeData['xfer']
  split: HomeData['split']
  spare: HomeData['spare']
  spend: HomeData['spend']
}

// ---------- 내보내기 (spec 013 S-17): the shown month's summary as CSV ----------
// Distribution rows (target, kind, amount), the subscription transfer, the remainder (and its split), then the month's
// subscription charges (the ones dated in it) and the spending rounds it counts (date, name, amount) in date order.
export function exportHomeCsv(c: HomeCsvInput) {
  const { ym, dist, dates, sends, xfer, split, spare, spend } = c
  const m = ym.value
  const H = (k: string) => t(`dashboard.csv.${k}` as MessageKey)
  const d = dist.value
  const xferDay = dates.value.transfer.date
  const rows: CsvCell[][] = [[H('section'), H('name'), H('kind'), H('date'), H('amount')]]
  // the kind column says how the amount is found, as the screen's line does (rc2-16c: by the amount mode, not the label)
  const lineOf = (key: string) => sends.value.find((x) => x.key === key)?.sub
  for (const r of d.rows)
    rows.push([
      H('secDist'),
      r.name,
      (r.kind === 'remainder' ? '' : lineOf(r.key)) || r.detail || kindDetail(r.kind),
      xferDay,
      wonCell(r.amount),
    ])
  const subsTarget =
    store.targets.find((x) => x.kind === 'subscriptions')?.name ?? t('subscriptions.transferName')
  rows.push([
    H('secTransfer'),
    subsTarget,
    t('calendar.kind.transfer'),
    xferDay,
    wonCell(xfer.value.transfer),
  ])
  if (d.remainderTarget) {
    rows.push([
      H('secRemainder'),
      d.remainderTarget.name,
      kindDetail('remainder'),
      xferDay,
      wonCell(d.remainder),
    ])
    for (const x of split.value) rows.push([H('secSplit'), x.name, '', xferDay, wonCell(x.amount)])
  } else
    rows.push([
      H('secRemainder'),
      spare.value < 0 ? t('dashboard.short') : t('dashboard.spare'),
      '',
      xferDay,
      wonCell(spare.value),
    ])
  // the charges dated in the month's period (the calendar month with the calendar basis)
  const p = periodOfYm(m)
  const first = parseDate(p.start)
  const days = Math.round((parseDate(p.end).getTime() - first.getTime()) / 86_400_000)
  const due: { date: string; row: CsvCell[] }[] = []
  for (const x of upcomingPayments(
    store.subscriptions,
    store.planChanges,
    pricedSettings(),
    first,
    days,
  )) {
    if (ymOfDay(ymd(x.date)) === m)
      due.push({
        date: ymd(x.date),
        row: [H('secPay'), x.sub.name, H('kindSub'), ymd(x.date), wonCell(x.krw)],
      })
  }
  // every round the month counts (paid or to pay): the rounds its left over and transfer take (calc monthOutgo); a card
  // bill counts with the pay before it (spec 018 S-5), so its date may lie after the month's period
  for (const { spending: s, round: r } of spend.value.items) {
    due.push({
      date: r.date,
      row: [H('secRound'), s.name, roundSuffix(s, r) || t('dashboard.spendOne'), r.date, r.amount],
    })
  }
  for (const x of due.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
    rows.push(x.row)
  downloadCsv(`allot-summary-${m}.csv`, rows)
}
