import { accountEn } from './account'
import { accountsEn } from './accounts'
import { adminEn } from './admin'
import { authEn } from './auth'
import { budgetEn } from './budget'
// English messages (spec 008 S-9), one module per domain, each typed against the Korean list: a missing or extra key fails typecheck.
import { commonEn } from './common'
import { connectEn } from './connect'
import { currencyEn } from './currency'
import { dashboardEn } from './dashboard'
import { flowEn } from './flow'
import { flowaccEn } from './flowacc'
import { flowdlgEn } from './flowdlg'
import { formatEn } from './format'
import { goalsEn } from './goals'
import { historyEn } from './history'
import { iconsEn } from './icons'
import { incomeEn } from './income'
import { kitEn } from './kit'
import { mfEn } from './mf'
import { oauthEn } from './oauth'
import { payrollEn } from './payroll'
import { pendingEn } from './pending'
import { scheduleEn } from './schedule'
import { securityEn } from './security'
import { settingsEn } from './settings'
import { settingsThemeAiEn } from './settings-theme-ai'
import { shellEn } from './shell'
import { subscriptionsEn } from './subscriptions'
import { timelineEn } from './timeline'

export const en = {
  ...commonEn,
  ...kitEn,
  ...shellEn,
  ...authEn,
  ...settingsEn,
  ...settingsThemeAiEn,
  ...formatEn,
  ...dashboardEn,
  ...subscriptionsEn,
  ...iconsEn,
  ...flowEn,
  ...payrollEn,
  ...timelineEn,
  ...historyEn,
  ...accountEn,
  ...pendingEn,
  ...adminEn,
}

// Merged with the first screen's messages (spec 013); the 지출 page's are loaded lazily (spending.ts).
export const enExtras = {
  ...budgetEn,
  ...accountsEn,
  ...goalsEn,
  ...scheduleEn,
  ...currencyEn,
  ...securityEn,
  ...incomeEn,
  ...oauthEn,
  ...connectEn,
  ...mfEn,
  ...flowdlgEn,
  ...flowaccEn,
}
