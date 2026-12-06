import { monthlyKrw, num, ymd } from '@allot/core/calc'
import type { Plan, Subscription } from '@allot/core/data/types'

import type { RowAct } from '../../../components/ui/RowActions.vue'
import { t } from '../../../i18n'
import { chargeLabel } from '../../../lib/currency'
import { fmtMoney } from '../../../lib/display'
import { monthShort } from '../../../lib/format'
import { catLabel, cycleLabel, pathLabel, statusLabel } from '../../../lib/labels'
import { ymOfDay } from '../../../lib/month'
import { pricedSettings, store } from '../../../lib/store'
import type { Row } from './useSubsRows'

export const mon = (m: string) => monthShort(Number(m.slice(5, 7)))
export const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
export const firstLine = (s: string) => s.split('\n')[0] ?? ''
export const charge = (p: Plan) => chargeLabel(p, num)
export const monthly = (p: Plan) => (p.status === 'active' ? monthlyKrw(p, pricedSettings()) : 0)
export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtMoney(Math.abs(n))}`
export const toneOf = (n: number) =>
  n > 0 ? 'text-spend-ink' : n < 0 ? 'text-income-ink' : undefined
export const nextChargeText = (at: Plan) =>
  [firstLine(at.plan), charge(at)].filter(Boolean).join(' · ')

/** 영수증 확인 (`verified`): the price and VAT were checked against a receipt. */
export const verifiedPill = (r: Row) =>
  r.p.status !== 'active'
    ? { tone: 'none' as const, text: statusLabel(r.p.status) }
    : r.p.verified
      ? { tone: 'in' as const, text: t('subscriptions.verified') }
      : { tone: 'warn' as const, text: t('subscriptions.unverified') }

/** The month's charge (the design's 영수증 column): what was paid against what was expected, or when it comes. */
export const paidCell = (
  r: Row,
  today: string,
): { icon: 'check' | 'alert' | 'receipt' | 'calendar'; color: string; text: string } => {
  const l = r.line
  if (l) {
    if (l.confirmed && l.diff === 0)
      return { icon: 'check', color: 'text-income-ink', text: t('spending.d22.subOk') }
    if (l.confirmed)
      return {
        icon: 'alert',
        color: 'text-warn-ink',
        text: `${fmtMoney(l.actual ?? 0)} · ${r.mk?.d ?? ''}`,
      }
    const first = [...l.dates].sort()[0] ?? ''
    return first && first <= today
      ? {
          icon: 'alert',
          color: 'text-warn-ink',
          text: t('spending.d22.subMissing', { date: md(first) }),
        }
      : {
          icon: 'receipt',
          color: 'text-ink-3',
          text: t('spending.d22.subWait', { date: md(first) }),
        }
  }
  return {
    icon: 'calendar',
    color: 'text-ink-3',
    text: r.next ? t('spending.d22.subNext', { month: mon(ymOfDay(ymd(r.next))) }) : '—',
  }
}
export const chargeText = (r: Row) =>
  r.p.status === 'company' ? t('subscriptions.companyPays') : charge(r.p)
const pathText = (r: Row) =>
  r.p.status === 'company' ? t('subscriptions.company') : pathLabel(r.p.path)
/** The card or the account a subscription is paid with (spec 018 S-8), by name; '' when it does not say. */
const paidWith = (s: Subscription) =>
  (s.cardId
    ? store.cards.find((c) => c.id === s.cardId)?.name
    : s.accountId
      ? store.accounts.find((a) => a.id === s.accountId)?.name
      : '') ?? ''
export const subLine = (r: Row) =>
  [
    firstLine(r.p.plan) || '—',
    catLabel(r.p.category),
    cycleLabel(r.p.cycle),
    pathText(r),
    paidWith(r.base),
  ]
    .filter(Boolean)
    .join(' · ')

/** a row's icon actions (rule 6): 실제 금액 (receipt) when the month has a charge, 고치기 (pencil) */
export const rowActs = (r: Row, onActual: () => void, onEdit: () => void): (RowAct | null)[] => [
  r.of
    ? {
        icon: 'receipt',
        label: `${r.p.name} ${r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')}`,
        tip: r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write'),
        kind: r.mk?.cls === 'ok' ? undefined : 'pri',
        onClick: onActual,
      }
    : null,
  {
    icon: 'pencil',
    label: t('common.editLabel', { name: r.p.name }),
    tip: t('kit.edit'),
    onClick: onEdit,
  },
]
