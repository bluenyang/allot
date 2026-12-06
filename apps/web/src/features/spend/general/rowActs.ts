import type { Spending } from '@allot/core/data/types'

import type { RowAct } from '../../../components/ui/RowActions.vue'
import { t } from '../../../i18n'
import type { ActualOf } from '../../../lib/actuals'
import type { GeneralRow } from './useGeneralRows'

export type RoundActual = Extract<ActualOf, { kind: 'round' }>

/** What a row shows in the 실제 column. */
export const actualText = (r: GeneralRow) => (r.mk?.cls === 'ok' ? r.mk.main : '—')

/** a row's icon actions (rule 6): 실제 금액 (receipt) while it can take one, 고치기 (pencil) */
export function rowActs(
  r: GeneralRow,
  on: {
    edit: (s: Spending) => void
    actual: (of: RoundActual, name: string, when: string) => void
  },
  md: (d: string) => string,
): (RowAct | null)[] {
  const openAct = () => {
    if (r.of) on.actual(r.of, r.s.name, md(r.r!.date))
  }
  return [
    r.of && r.st !== 'cancelled'
      ? {
          icon: 'receipt',
          label: `${r.s.name} ${r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')}`,
          tip: r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write'),
          kind: r.mk?.cls === 'ok' ? undefined : 'pri',
          onClick: openAct,
        }
      : null,
    {
      icon: 'pencil',
      label: t('common.editLabel', { name: r.s.name }),
      tip: t('kit.edit'),
      onClick: () => on.edit(r.s),
    },
  ]
}
