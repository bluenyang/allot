// The month's bar, the one 현황 and 자금 흐름 draw (OverBar): 지출 · 저축 · 여유 by what is left in each account
// (`whereParts`, user 2026-12-09), with what each part counts in its tooltip (design review 2026-12-09: the bar's 여유 is
// not the 여유 of the KPI, so each part says what it holds). One builder, so the two screens cannot drift apart.
import { whereParts } from '@allot/core/money-flow'

import { t } from '../i18n'
import { keptIds } from './home'
import { store } from './store'

export function monthBar(
  flow: Parameters<typeof whereParts>[0] & Parameters<typeof keptIds>[0],
  income: number,
) {
  // what a saving or investing target keeps in its account is 저축 (review #88 I-3)
  const saveTargets = new Set(
    store.targets.filter((x) => x.kind === 'saving' || x.kind === 'invest').map((x) => x.id),
  )
  const w = whereParts(flow, income, keptIds(flow, store.accounts), saveTargets)
  return {
    where: w,
    parts: [
      {
        label: t('flow.cat.spend'),
        value: w.spend,
        color: 'bg-spend/70',
        tip: t('mf.barTip.spend'),
      },
      { label: t('flow.cat.saving'), value: w.save, color: 'bg-keep/70', tip: t('mf.barTip.save') },
    ],
    rest: w.rest,
    /** what the month is short by: drawn past 들어옴 (review #88 I-2) */
    short: w.short,
    restTip: t('mf.barTip.rest'),
  }
}
export type MonthBar = ReturnType<typeof monthBar>
