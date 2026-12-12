import { adjustOf } from '@allot/core/budget-page'
import { modeOf, sendKind } from '@allot/core/calc'
import type { AllocationKind } from '@allot/core/data/types'
import type { MfAccount, MfLine, MfOutgo } from '@allot/core/money-flow'

import { t } from '../../../i18n'
import { accName, dateLabel } from '../../../lib/flow-look'
import { store } from '../../../lib/store'
import type { FlowCore } from './useFlowCore'

export const labelOf = (k: AllocationKind) =>
  t(`flow.label.${k === 'fixed' || k === 'remainder' ? 'other' : k}`)
export const KIND_PATH: Partial<Record<AllocationKind, string>> = {
  living: '/living',
  subscriptions: '/spend/subs',
  saving: '/saving',
  invest: '/invest',
}
export const itemType = (type: string) =>
  t(
    // spec 027 R-1: what a buffer use refills is no card bill
    `flow.oc.part.${type as 'subscription' | 'living' | 'spending' | 'card' | 'refill'}`,
  )

/** Names and lines of the cards on the screen: what an id is called, and how a line of the box reads. */
export function useFlowNames(core: FlowCore) {
  const { f, payName, ym } = core
  const targetOf = (id: string | undefined) =>
    id ? store.targets.find((x) => x.id === id) : undefined
  const transferOf = (id: string | undefined) =>
    id ? store.transfers.find((x) => x.id === id) : undefined
  const accountOf = (a: MfAccount) =>
    a.accountId ? store.accounts.find((x) => x.id === a.accountId) : undefined
  const accTitle = (a: MfAccount) => (a.pay ? payName.value : accName(a.accountId))
  const cardName = (id: string | undefined) => store.cards.find((c) => c.id === id)?.name ?? '—'
  function outgoTitle(o: MfOutgo) {
    if (o.kind === 'user') return o.name
    if (o.kind === 'bill') return t('mf.billOf', { name: cardName(o.cardId) })
    return t(`mf.own.${o.kind}`)
  }
  const cardById = (id: string) => f.value.accounts.find((a) => a.id === id)
  const outgoById = (id: string) => f.value.outgo.find((o) => o.id === id)
  const incomeById = (id: string) => f.value.incomes.find((i) => i.id === id)
  const incomeName = (key: string) => {
    const i = f.value.incomes.find((x) => x.key === key)
    return i?.name ?? t('flow.salary')
  }
  /** The name of whatever card an id is (a line's other end). */
  function titleOf(id: string | undefined): string {
    if (!id) return ''
    const a = cardById(id)
    if (a) return accTitle(a)
    const o = outgoById(id)
    if (o) return outgoTitle(o)
    const i = incomeById(id)
    return i ? (i.name ?? t('flow.salary')) : ''
  }
  /** an account card's kind line (the design's "통장 · 생활"; the pay account "통장 · 여유") */
  const accKind = (a: MfAccount) =>
    `${t('mf.ck.acc')} · ${a.pay ? t('mf.ck.rest') : t(`mf.kind.${a.kind}`)}`
  function lineName(l: MfLine, side: 'in' | 'out'): string {
    if (l.kind === 'target' || l.kind === 'group') return targetOf(l.targetId)?.name ?? '—'
    if (l.kind === 'transfer') return transferOf(l.transferId)?.name ?? '—'
    if (l.kind === 'income') return incomeName(l.incomeKey ?? '')
    if (l.kind === 'pool')
      return side === 'out'
        ? t('mf.line.poolOut', { pay: payName.value })
        : t('mf.line.poolIn', { name: incomeName(l.incomeKey ?? '') })
    if (l.kind === 'try') return t('mf.line.try')
    if (l.kind === 'card') return t('mf.line.card')
    if (l.kind === 'rest') return t('mf.line.rest')
    return titleOf(l.peer)
  }
  function lineSub(l: MfLine, side: 'in' | 'out'): string {
    const where =
      l.peer && !l.peer.startsWith('in:') && l.kind !== 'outgo'
        ? side === 'in'
          ? t('mf.from', { name: titleOf(l.peer) })
          : t('mf.to', { name: titleOf(l.peer) })
        : ''
    const tg = targetOf(l.targetId)
    const label = tg
      ? `${labelOf(tg.kind)}${sendKind(tg) ? ` · ${t(`flow.mode.${modeOf(tg)}`)}` : ''}`
      : ''
    const adj = tg && adjustOf(store.monthAdjusts, ym.value, tg.id) ? t('payroll.adjusted') : ''
    return [
      l.kept ? t('mf.kept') : where,
      label,
      adj,
      l.date ? dateLabel(l.date, f.value.period) : '',
      l.apart ? t('mf.apart') : '',
      tg?.note ?? '',
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const carrierOf = (accountId: string | null) => {
    const id = accountId ? f.value.plan.carriers.get(accountId) : undefined
    return id ? (targetOf(id)?.name ?? '') : ''
  }
  const neededName = (l: { kind: string; outgo?: string; transferId?: string; name?: string }) =>
    l.kind === 'outgo'
      ? l.outgo
        ? titleOf(l.outgo)
        : l.name || t('mf.need.other')
      : l.kind === 'transfer'
        ? (transferOf(l.transferId)?.name ?? '—')
        : l.kind === 'transferIn'
          ? t('mf.need.in', { name: transferOf(l.transferId)?.name ?? '—' })
          : t(`mf.need.${l.kind as 'fx' | 'round' | 'adjust'}`)
  const itemName = (type: string, id: string) =>
    (type === 'subscription'
      ? store.subscriptions.find((x) => x.id === id)?.name
      : type === 'living'
        ? store.livingItems.find((x) => x.id === id)?.name
        : type === 'spending'
          ? store.spendings.find((x) => x.id === id)?.name
          : cardName(id)) ?? '—'
  return {
    targetOf,
    transferOf,
    accountOf,
    accTitle,
    cardName,
    outgoTitle,
    cardById,
    outgoById,
    incomeById,
    incomeName,
    titleOf,
    accKind,
    lineName,
    lineSub,
    carrierOf,
    neededName,
    itemName,
  }
}
export type FlowNames = ReturnType<typeof useFlowNames>
