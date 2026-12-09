// The words of a goal or maturity card in 대기 중인 변경 (spec 013 S-7, S-15).
import type { Account } from '@allot/core/data/types'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import type { goalCards, maturityCards } from '../../lib/goals'

export type GoalItem =
  | ((typeof goalCards)['value'][number] & { kind: 'goal' })
  | ((typeof maturityCards)['value'][number] & { kind: 'maturity' })

export const ymText = (ym: string) => `${ym.slice(0, 4)}. ${ym.slice(5, 7)}`
export const sMoney = (n: number) => `${n < 0 ? '−' : ''}${fmtMoney(Math.abs(n))}`
export const goalBody = (a: Account, month: string) =>
  t(a.name.endsWith(t('goals.suffix')) ? 'goals.bodyNamed' : 'goals.body', {
    name: a.name,
    goal: fmtMoney(a.goal ?? 0),
    ym: month,
  })
