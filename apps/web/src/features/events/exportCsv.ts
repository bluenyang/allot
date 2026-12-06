import type { PlanEvent } from '@allot/core/data/types'

import { downloadCsv } from '../../lib/csv'
import { calendarCsvRows, kindLabel, type CalEvent } from './calendar'
import { stateLabel, stateText, v } from './labels'

/** The month's events and plans as one CSV file (일정 CSV). */
export function exportEventsCsv(ym: string, monthEvents: CalEvent[], plans: PlanEvent[]) {
  const H = (k: string) => v(`csvHead.${k}`)
  const rows = calendarCsvRows(
    {
      date: H('date'),
      kind: H('kind'),
      name: H('name'),
      amount: H('amount'),
      expected: H('expected'),
      state: H('state'),
    },
    monthEvents,
    { kind: kindLabel, state: stateText },
  )
  for (const p of plans) rows.push([p.when, v('planKind'), p.title, '', '', stateLabel(p.state)])
  downloadCsv(`allot-events-${ym}.csv`, rows)
}
