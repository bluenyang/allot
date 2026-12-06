import { accountKo } from './account'
import { accountsKo } from './accounts'
import { adminKo } from './admin'
import { authKo } from './auth'
import { budgetKo } from './budget'
import { commonKo } from './common'
import { connectKo } from './connect'
import { currencyKo } from './currency'
import { dashboardKo } from './dashboard'
import { flowKo } from './flow'
import { flowaccKo } from './flowacc'
import { flowdlgKo } from './flowdlg'
import { formatKo } from './format'
import { goalsKo } from './goals'
import { historyKo } from './history'
import { iconsKo } from './icons'
import { incomeKo } from './income'
import { kitKo } from './kit'
import { mfKo } from './mf'
import { oauthKo } from './oauth'
import { payrollKo } from './payroll'
import { pendingKo } from './pending'
import { scheduleKo } from './schedule'
import { securityKo } from './security'
import { settingsKo } from './settings'
import { settingsThemeAiKo } from './settings-theme-ai'
import { shellKo } from './shell'
import { subscriptionsKo } from './subscriptions'
import { timelineKo } from './timeline'
// Korean messages: the source of the screen text (spec 008 S-9). The en folder must have every key
// (typecheck) with the same {placeholders} (tests/unit/i18n.test.ts). Keep `@`, `|`, `{`, `}` out of
// the text: vue-i18n reads them as syntax. Each domain has its own module; this file assembles them.
import type { Widen } from './widen'

export const ko = {
  ...commonKo,
  ...kitKo,
  ...shellKo,
  ...authKo,
  ...settingsKo,
  ...settingsThemeAiKo,
  ...formatKo,
  ...dashboardKo,
  ...subscriptionsKo,
  ...iconsKo,
  ...flowKo,
  ...payrollKo,
  ...timelineKo,
  ...historyKo,
  ...accountKo,
  ...pendingKo,
  ...adminKo,
} as const

// Merged with the first screen's messages (spec 013); the 지출 page's are loaded lazily (spending.ts).
export const koExtras = {
  ...budgetKo,
  ...accountsKo,
  ...goalsKo,
  ...scheduleKo,
  ...currencyKo,
  ...securityKo,
  ...incomeKo,
  ...oauthKo,
  ...connectKo,
  ...mfKo,
  ...flowdlgKo,
  ...flowaccKo,
}

/** The shape every language must have: same keys, text values. */
export type Messages = Widen<typeof ko>
export type { Widen } from './widen'
