import { upcomingPayments, ymOf } from '@allot/core/calc'
import type { Preferences } from '@allot/core/data/types'
import { computed } from 'vue'

import { lang } from '../../i18n'
import { localToday } from '../../lib/now'
import { pricedSettings, store } from '../../lib/store'
import { g } from './text'
import { saveNow } from './usePreferenceSaves'

export const unitName = (id: string) => g(`units.${id}`)

/** 표시 형식: a choice saves; with the live preview of the coming payments. */
export function useFormatPrefs() {
  const DATES = [
    { id: 'iso' as const, label: '2026-11-14' },
    { id: 'dot' as const, label: '2026. 11. 14.' },
    { id: 'us' as const, label: '11/14/2026' },
  ]
  const UNITS = computed(() =>
    (['won', 'thousand', 'man'] as const).map((id) => ({ id, label: unitName(id) })),
  )
  const NEGS = computed(() => [
    { id: 'minus' as const, label: '−15,000' },
    { id: 'paren' as const, label: '(15,000)' },
    { id: 'red' as const, label: g('red') },
  ])
  const pickFormat = (patch: Partial<Preferences>) => saveNow(patch, undefined, g('formatSaved'))
  const dateFormat = computed({
    get: () => store.preferences.dateFormat,
    set: (v: Preferences['dateFormat']) => {
      void pickFormat({ dateFormat: v })
    },
  })
  const amountUnit = computed({
    get: () => store.preferences.amountUnit,
    set: (v: Preferences['amountUnit']) => {
      void pickFormat({ amountUnit: v })
    },
  })
  const negative = computed({
    get: () => store.preferences.negative,
    set: (v: Preferences['negative']) => {
      void pickFormat({ negative: v })
    },
  })
  const fmt = computed(() => ({
    amountUnit: store.preferences.amountUnit,
    negative: store.preferences.negative,
    dateFormat: store.preferences.dateFormat,
  }))
  // the next 31 days from today, under the name of today's calendar month: dates, not a month of the month basis
  const now = localToday()
  const preview = computed(() =>
    upcomingPayments(store.subscriptions, store.planChanges, pricedSettings(), now, 31).slice(0, 4),
  )
  const previewTotal = computed(() => preview.value.reduce((a, p) => a + p.krw, 0))
  const monthName = computed(() =>
    new Date(2000, Number(ymOf(now).slice(5)) - 1, 1).toLocaleString(
      lang.value === 'en' ? 'en-US' : 'ko-KR',
      { month: 'long' },
    ),
  )
  return {
    DATES,
    UNITS,
    NEGS,
    dateFormat,
    amountUnit,
    negative,
    fmt,
    preview,
    previewTotal,
    monthName,
  }
}
