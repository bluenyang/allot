import type { PayBy, SpendHow } from '@allot/core/data/types'

import { t } from '../../../i18n'

export const DATE = /^\d{4}-\d{2}-\d{2}$/
// the stored words of the default categories (the data keeps what was typed; a chip matches the word of either language)
export const CATS = [
  ['living', '생활'],
  ['appliance', '가전'],
  ['travel', '여행'],
  ['event', '경조사'],
  ['medical', '의료'],
  ['insurance', '보험'],
] as const
export const catWord = (id: string) => t(`spending.ed.cat.${id}` as 'spending.ed.cat.living')
export const catOf = (c: string) =>
  CATS.find(([id, ko]) => c === ko || c === catWord(id))?.[0] ??
  (c === '기타' || c === catWord('other') ? 'other' : '')
export const COUNTS: Record<'installment' | 'split' | 'buffer', number[]> = {
  installment: [3, 6, 12],
  split: [2, 3, 4],
  buffer: [3, 6, 12],
}
export const feeOf = (how: SpendHow, payBy: PayBy, fee: number) =>
  how === 'installment' && payBy === 'card' ? fee : 0
export const md = (d: string) =>
  DATE.test(d) ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '—'
