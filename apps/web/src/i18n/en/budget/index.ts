// English messages of the Living, Savings and Investment pages (spec 013 W-3, W-4), typed against the Korean list (budget.ko.ts).
import type { BudgetMessages } from '../../ko/budget'
import { budgetEditorEn } from './editor'
import { budgetMainEn } from './main'
import { budgetValuesEn } from './values'

export const budgetEn: BudgetMessages = {
  budget: {
    ...budgetMainEn,
    ...budgetEditorEn,
    ...budgetValuesEn,
  },
}
