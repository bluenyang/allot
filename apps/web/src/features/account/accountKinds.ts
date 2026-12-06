import type { Chip } from '@allot/core/budget-page'
import type { BudgetGroup } from '@allot/core/data/types'

import { t, type MessageKey } from '../../i18n'

// the product kind of a Savings / Investment item (spec 013 S-5)
const KIND_IDS: Record<BudgetGroup, string[]> = {
  saving: ['fixed', 'free', 'parking', 'deposit', 'other'],
  invest: ['isa', 'pension', 'irp', 'cma', 'stock', 'other'],
}
/** The annual limits a kind chip fills in when the field is empty (S-5; the user can change them). */
export const LIMITS: Record<string, number> = {
  isa: 20_000_000,
  pension: 6_000_000,
  irp: 9_000_000,
}
export const kindsOf = (g: BudgetGroup): Chip[] =>
  KIND_IDS[g].map((id) => ({ id, label: t(`budget.kinds.${g}.${id}` as MessageKey) }))

const TERM_IDS = ['m6', 'm12', 'm24', 'none', 'other'] as const
export const termChips = (): Chip[] =>
  TERM_IDS.map((id) => ({ id, label: t(`budget.terms.${id}` as MessageKey) }))
