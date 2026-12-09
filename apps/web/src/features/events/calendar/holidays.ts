import { DAY, parseDate, ymd } from '@allot/core/calc'
import type { HolidaySet } from '@allot/core/data/types'
import { enabledSets, holidaysIn } from '@allot/core/holidays'

import { holidayName } from '../../../lib/holiday-names'
import type { CalEvent } from './types'

/** Holidays of the given sets (those that are on), between two YYYY-MM-DD dates (inclusive). */
export const holidaysBetween = (sets: HolidaySet[], from: string, to: string) =>
  holidaysIn(enabledSets(sets), from, to)

/** Only the holidays, for the settings preview: from inclusive, to exclusive. */
export function holidayEvents(sets: HolidaySet[], from: string, to: string): CalEvent[] {
  const last = ymd(new Date(parseDate(to).getTime() - DAY))
  return holidaysBetween(sets, from, last).map((h) => ({
    date: h.date,
    title: holidayName(h.name),
    kind: 'holiday',
  }))
}
