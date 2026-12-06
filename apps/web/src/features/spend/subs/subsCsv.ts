import { ymd } from '@allot/core/calc'

import { t, type MessageKey } from '../../../i18n'
import { downloadCsv, wonCell, type CsvCell } from '../../../lib/csv'
import { catLabel, cycleLabel, statusLabel } from '../../../lib/labels'
import type { Row } from './useSubsRows'

const COLS = [
  'name',
  'category',
  'plan',
  'amount',
  'currency',
  'cycle',
  'status',
  'next',
  'monthly',
  'nextPlan',
  'nextAmount',
  'nextCurrency',
]

/** CSV (spec 013 S-17): the subscriptions the list shows (its filters and month). */
export function exportSubsCsv(shown: readonly Row[], ym: string) {
  const H = (k: string) => t(`subscriptions.csv.${k}` as MessageKey)
  const out: CsvCell[][] = [COLS.map(H)]
  for (const r of shown) {
    const p = r.p
    const at = r.nextCharge
    out.push([
      p.name,
      catLabel(p.category),
      p.plan,
      p.amount,
      p.currency,
      cycleLabel(p.cycle),
      statusLabel(p.status),
      r.next ? ymd(r.next) : '',
      wonCell(r.monthly),
      at ? at.plan : '',
      at ? at.amount : '',
      at ? at.currency : '',
    ])
  }
  downloadCsv(`allot-subscriptions-${ym}.csv`, out)
}
