import { ymd } from '@allot/core/calc'
import { whenParts } from '@allot/core/event-when'

import { HUE, NONE } from '../../components/ui/tone'
import { t } from '../../i18n'
import type { ActualOf } from '../../lib/actuals'
import { monthShort } from '../../lib/format'
import type { DuePay } from '../../lib/home-lists'
import { roundSuffix } from '../../lib/labels'
import { ymOfDay } from '../../lib/month'

export const payName = (p: DuePay) => (p.kind === 'sub' ? p.sub.name : p.spending.name)
export const paySub = (p: DuePay) =>
  p.kind === 'sub'
    ? p.sub.plan || '—'
    : p.kind === 'bufferPay'
      ? t('spending.inst.cardPay')
      : roundSuffix(p.spending, p.round) || t('dashboard.spendOne')
/** the actual amount a line takes; a buffer use's card payment takes none (its refills do) */
export const payOf = (p: DuePay): ActualOf | null =>
  p.kind === 'sub'
    ? { kind: 'sub', sub: p.sub, ym: ymOfDay(ymd(p.date)) }
    : p.kind === 'round'
      ? { kind: 'round', spending: p.spending, round: p.round }
      : null
/** An event's dot: neutral (a colour there would mean money in or out); one in progress darker. */
export const evDot = (state: string) => (state === 'doing' ? HUE['none-ink'].mark : NONE.mark)
/** The date block of an upcoming row: the month and the day. */
export const blockOf = (iso: string) => ({
  m: monthShort(Number(iso.slice(5, 7))),
  d: String(Number(iso.slice(8, 10))),
})
/**
 * An event has a month or a range of months, never a day (spec 013 S-18): its block shows the year over the month (a
 * range: `1~2`) and it sorts after the dated rows of its first month; a text that is no month sorts last.
 */
export function eventSlot(text: string): { sort: string; block: { m: string; d: string } } {
  const p = whenParts(text)
  if (p.mode === 'raw') return { sort: '9999-99-99', block: { m: '', d: '—' } }
  const n = (key: string) => Number(key.slice(5, 7))
  const range = p.mode === 'range' && p.to !== p.from
  return {
    sort: `${p.from}-99`,
    block: {
      m: p.from.slice(0, 4),
      d: range ? `${n(p.from)}~${n(p.to)}` : monthShort(n(p.from)),
    },
  }
}
