import type { HolidaySet } from '@allot/core/data/types'
import type * as H from '@allot/core/holidays'
// The holiday code (rrule-temporal and the Temporal polyfill) is large, so the first screen does not
// carry it (spec 007 V-1): it is fetched the first time a holiday is needed — a calendar, the
// holiday settings, or monthly dates with a weekend/holiday shift other than 'none'.
import { shallowRef } from 'vue'

const mod = shallowRef<typeof H | null>(null)
let loading: Promise<typeof H> | null = null

export function loadHolidays(): Promise<typeof H> {
  loading ??= import('@allot/core/holidays').then((m) => (mod.value = m))
  return loading
}

/**
 * Holiday dates of the sets that are on, between two YYYY-MM-DD dates; null until the code is
 * here (it starts loading on the first call). Reactive: callers in computed() update when it lands.
 */
export function offDays(sets: HolidaySet[], from: string, to: string): Set<string> | null {
  const m = mod.value
  if (!m) {
    void loadHolidays()
    return null
  }
  return new Set(m.holidaysIn(m.enabledSets(sets), from, to).map((h) => h.date))
}

/** The holidays themselves (name, date, substitute), or null until the code is here. */
export function holidayList(sets: HolidaySet[], from: string, to: string): H.Holiday[] | null {
  const m = mod.value
  if (!m) {
    void loadHolidays()
    return null
  }
  return m.holidaysIn(m.enabledSets(sets), from, to)
}
