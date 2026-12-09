// Korean messages of the 지출 page's lazily loaded parts (spec 011 V-8): the 일반 and 할부 tabs, the spending editor,
// the round editor and the early-payoff dialog. They load with the page (src/i18n/spending.ts), not with the first
// screen; the keys the first screens use (menu, reflection card, round labels) stay in ko.ts and en.ts.
import type { Widen } from '../widen'
import { spendingEditorKo } from './editor'
import { spendingMoreKo } from './more'
import { spendingTabsKo } from './tabs'

export const spendingKo = {
  spending: {
    ...spendingEditorKo,
    ...spendingTabsKo,
    ...spendingMoreKo,
  },
} as const

export type SpendingMessages = Widen<typeof spendingKo>
