import { wonCell, type CsvCell } from '../../../lib/csv'
import type { CalEvent, CalKind, CalState } from './types'

/** One CSV row per event (spec 022 R-7, 일정 CSV): date, kind, name, amount (whole won, empty without one), expected, state. */
export function calendarCsvRows(
  head: {
    date: string
    kind: string
    name: string
    amount: string
    expected: string
    state: string
  },
  events: readonly CalEvent[],
  label: { kind: (k: CalKind) => string; state: (s: CalState) => string },
): CsvCell[][] {
  return [
    [head.date, head.kind, head.name, head.amount, head.expected, head.state],
    ...events.map((e) => [
      e.date,
      label.kind(e.kind),
      e.name ?? e.title,
      e.krw === undefined ? '' : wonCell(e.krw),
      e.expected === undefined ? '' : wonCell(e.expected),
      e.state ? label.state(e.state) : '',
    ]),
  ]
}
