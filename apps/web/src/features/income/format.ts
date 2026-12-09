import { parseDate } from '@allot/core/calc'
import type { IncomeItem } from '@allot/core/data/types'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { monthLong, weekdayShort } from '../../lib/format'
import { store } from '../../lib/store'

export const monthNameOf = (m: string) => monthLong(Number(m.slice(5, 7)))
export const ymText = (x: string) =>
  t('income.ym', { year: Number(x.slice(0, 4)), month: monthNameOf(x) })

export const mdd = (s: string) => {
  const d = parseDate(s)
  return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})`
}
export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtMoney(Math.abs(n))
/** A month's difference goes to its 여유: in 여유's ink, a shortfall in the warning ink, none plain (a line's own
 *  difference is the kit mark's, under its amount). */
export const diffInk = (n: number) =>
  n > 0 ? 'text-rest-ink' : n < 0 ? 'text-warn-ink' : 'text-ink'
export const accountName = (id: string | null | undefined) =>
  id ? (store.accounts.find((a) => a.id === id)?.name ?? '') : ''
export const itemOf = (id: string) => store.incomes.find((x) => x.id === id) ?? null
export const cycleText = (i: Pick<IncomeItem, 'cycle' | 'month' | 'day'>) =>
  i.cycle === 'yearly' && i.month
    ? t('income.yearly', { month: monthLong(i.month), day: i.day })
    : t('income.monthly', { day: i.day })
