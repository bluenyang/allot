// English messages of the 지출 page's lazily loaded parts, typed against the Korean list (see spending.ko.ts).
import type { SpendingMessages } from '../../ko/spending'
import { spendingEditorEn } from './editor'
import { spendingMoreEn } from './more'
import { spendingTabsEn } from './tabs'

export const spendingEn: SpendingMessages = {
  spending: {
    ...spendingEditorEn,
    ...spendingTabsEn,
    ...spendingMoreEn,
  },
}
