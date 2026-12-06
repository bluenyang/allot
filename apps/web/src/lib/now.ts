// "Today" on the screen, in the user's time zone (spec 013 S-22): the display setting, Asia/Seoul when it is not set.
// calc.ts stays pure (it takes the zone); this reads it from the store. Read inside a computed, it follows a change.
import { DEFAULT_TIMEZONE, todayIn } from '@allot/core/calc'

import { t } from '../i18n'
import { store } from './store'
import { zoneLabel } from './timezones'

export const localToday = (): Date => todayIn(store.preferences.timezone)
/** The user's time zone with its offset now ("Asia/Seoul (UTC+09:00)"): Asia/Seoul when it is not set. */
export const localZone = (): string => zoneLabel(store.preferences.timezone || DEFAULT_TIMEZONE)
/**
 * The date field's help of a charge in a foreign currency (spec 020 R-8): the date goes in as the day in the user's time
 * zone, which may be a day off the local date of the charge.
 */
export const foreignDateHint = (): string => t('ui.foreignDate', { zone: localZone() })
