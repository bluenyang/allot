import { DEFAULT_TIMEZONE } from '@allot/core/calc'
import type { Preferences } from '@allot/core/data/types'
import { computed } from 'vue'

import { applyPreference, t, type Lang } from '../../i18n'
import { inPreferencesQueue } from '../../lib/preferences-queue'
import { runSteps } from '../../lib/session-guard'
import { savePreferences, sessionScope, store } from '../../lib/store'
import { supportedZones, zoneOptions } from '../../lib/timezones'
import { showToast } from '../../lib/toast'
import { g } from './text'

// ── 화면: language and time zone save at once ──
/** The saves of this screen go one after the other, with the theme's too (src/lib/preferences-queue.ts): a pick made while one is on its way waits, then is merged onto what the server last answered (spec 010 A-21). */
export function saveNow(patch: Partial<Preferences>, after?: () => void, done = g('themeApplied')) {
  const scope = sessionScope()
  const run = async () => {
    try {
      const ran = await runSteps(scope, [
        () => savePreferences({ ...store.preferences, ...patch }), // read now, after the earlier save has finished
        async () => {
          after?.()
        },
      ])
      if (ran) showToast(done)
    } catch (e) {
      if (scope.alive()) showToast((e as Error).message, { error: true })
    }
  }
  return inPreferencesQueue(run)
}

type LangChoice = 'browser' | 'ko' | 'en'

/** Language and time zone of the 화면 card. */
export function useScreenPrefs() {
  const langChoice = computed<LangChoice>({
    get: () => store.preferences.language ?? 'browser',
    set: (v) => {
      const next = v === 'ko' || v === 'en' ? (v as Lang) : null
      void saveNow({ language: next }, () => applyPreference(next), g('languageSaved'))
    },
  })
  const LANGS = computed(
    () =>
      [
        ['browser', g('languageBrowser')],
        ['ko', g('langKo')],
        ['en', g('langEn')],
      ] as const,
  )
  const tz = computed<string>({
    get: () => store.preferences.timezone ?? DEFAULT_TIMEZONE,
    set: (v) => {
      void saveNow({ timezone: v }, undefined, t('schedule.tzSaved'))
    },
  })
  const tzOptions = computed(() =>
    zoneOptions(store.preferences.timezone, supportedZones()).map(
      (o) => [o.value, o.label] as const,
    ),
  )
  return { langChoice, LANGS, tz, tzOptions }
}
