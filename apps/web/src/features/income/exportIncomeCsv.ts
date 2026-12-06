import { t, type MessageKey } from '../../i18n'
import { downloadCsv, wonCell, type CsvCell } from '../../lib/csv'
import { accountName } from './format'
import type { Row, useIncomeRows } from './useIncomeRows'

type Regular = ReturnType<typeof useIncomeRows>['regular']['value']

// ---------- CSV (spec 022 R-7): the 받은 돈 table as shown, then the regular incomes ----------
export function exportIncomeCsv(ym: string, rows: Row[], regular: Regular) {
  const H = (k: string) => t(`income.csv.${k}` as MessageKey)
  const out: CsvCell[][] = [
    [
      H('section'),
      H('ym'),
      H('date'),
      H('name'),
      H('account'),
      H('expected'),
      H('received'),
      H('state'),
      H('note'),
    ],
  ]
  for (const r of rows) {
    const l = r.line
    out.push([
      r.extra ? H('extra') : H('got'),
      r.ym,
      r.date,
      r.name,
      accountName(r.accountId),
      l ? wonCell(l.expected) : null,
      l ? (l.received === null ? null : wonCell(l.received)) : wonCell(r.extra!.amount),
      r.mark.cls === 'ok' ? H('confirmed') : H('expectedState'),
      l && l.receipts.length > 1
        ? t('income.receiptsN', { n: l.receipts.length })
        : (l?.receipts[0]?.note ?? ''),
    ])
  }
  for (const g of regular)
    out.push([
      H('regular'),
      '',
      '',
      g.name,
      accountName(g.accountId),
      wonCell(g.amount),
      null,
      '',
      g.rule,
    ])
  downloadCsv(`allot-income-${ym}.csv`, out)
}
