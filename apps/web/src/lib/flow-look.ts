import type { BarKey, Flow, FlowNode } from '@allot/core/calc'

import type { Tone } from '../components/ui/tone'
// How a card of 돈의 흐름 looks (spec 019 S-11): its name, icon and meaning colour. The map, the phone list and the
// info box read the same, so a card is named alike everywhere.
import { t } from '../i18n'
import { drawName, knownIcon, targetIconOf, transferIcon } from './icon-pick'
import { store } from './store'

/** What the info box shows: nothing (the month), a card, or a phase. */
export type FlowPick = { node: string } | { phase: string } | null
export interface NodeLook {
  icon: string
  tone: Tone
  title: string
}

export const accName = (id: string | null | undefined) =>
  id ? (store.accounts.find((a) => a.id === id)?.name ?? '—') : '—'
/** The account the salary comes into: its name, or 급여 통장 when none is set (S-10). */
export const payNameOf = (f: Pick<Flow, 'payAccountId'>) =>
  f.payAccountId ? accName(f.payAccountId) : t('flow.payName')

/** An account's own icon (spec 019 S-19), or `fallback` when it has none the picker knows. */
const accIcon = (id: string | null | undefined, fallback: string) => {
  const k = knownIcon(id ? store.accounts.find((a) => a.id === id)?.icon : null)
  return k ? drawName(k) : fallback
}
/** The outgo card of the store (spec 019 S-35). */
const outgoOf = (id: string | undefined) =>
  id ? store.outgoCards.find((c) => c.id === id) : undefined
/** An outgo card's own icon, else its kind's (정기지출 repeat, 일반지출 card, 예적금 piggy). */
export const OUTGO_ICON = { regular: 'repeat', general: 'card', deposit: 'piggy' } as const
export function look(n: FlowNode, f: Pick<Flow, 'payAccountId'>): NodeLook {
  if (n.kind === 'pay')
    return { icon: accIcon(f.payAccountId, 'landmark'), tone: 'in', title: payNameOf(f) }
  // an income card (S-33): named by its income, the salary '월급'
  if (n.kind === 'income')
    return {
      icon:
        n.incomeKey === 'salary' ? 'wallet' : n.incomeKey?.startsWith('x:') ? 'coins' : 'income',
      tone: 'in',
      title: n.name ?? t('flow.salary'),
    }
  // an outgo card (S-35): its own icon, else its kind's; a deposit card in the saving colour
  if (n.kind === 'outgo') {
    const c = outgoOf(n.outgoId)
    const own = knownIcon(c?.icon)
    return {
      icon: own ? drawName(own) : OUTGO_ICON[n.outgoKind ?? 'regular'],
      tone: n.outgoKind === 'deposit' ? 'saving' : 'spend',
      title: c?.name ?? n.name ?? '',
    }
  }
  // a card's bill (S-27): named by the card; the subscriptions paid straight from an account: how many there are
  if (n.kind === 'card')
    return {
      icon: 'card',
      tone: 'spend',
      title: store.cards.find((c) => c.id === n.cardId)?.name ?? '—',
    }
  if (n.kind === 'subs') return { icon: 'repeat', tone: 'spend', title: t('flow.subsNode') }
  // an account whose transfers leave its own balance (rc2-11 item 3): named by it, its icon, the balance colour
  // an account (allotment) card (S-34): named by the account, its icon; the colour of its group (저축·투자), else the balance's
  if (n.kind === 'account')
    return {
      icon: accIcon(n.accountId, 'landmark'),
      tone: (n.tone === 'saving' || n.tone === 'invest' ? n.tone : 'bal') as Tone,
      title: accName(n.accountId),
    }
  // a regular transfer (S-24): its own icon, else the icon of the account it goes to
  if (n.kind === 'transfer')
    return {
      icon: transferIcon(
        store.transfers.find((x) => x.id === n.transferId),
        store.accounts.find((a) => a.id === n.accountId),
      ),
      tone: n.tone as Tone,
      title: accName(n.accountId),
    }
  if (n.unlinked) return { icon: 'help', tone: 'warn', title: n.name ?? '' }
  // a target (S-19): its own icon, else the icon of the account it sends to, else its kind's
  const tg = store.targets.find((x) => x.id === n.targetId)
  return {
    icon: tg ? targetIconOf(tg, store.accounts) : 'wallet',
    tone: n.tone as Tone,
    title: n.name ?? '',
  }
}
/** The day of the month of a `YYYY-MM-DD` date. */
export const dayOf = (date?: string) => (date ? Number(date.slice(8, 10)) : 0)
/**
 * The date a card of the map moves on, as the map says it (spec 019 S-27): 'n일' inside the month looked at, '다음 달 n일'
 * after its last day, '지난달 n일' before its first (the dates of the month: `Flow.period`). Only the data's date.
 */
/** A map card's date, the same short form on every card whatever its month (user, 2026-12-08): '12/25', '1/15'. */
export const mdLabel = (date: string | undefined): string =>
  date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : ''
export function dateLabel(
  date: string | undefined,
  period: { start: string; end: string },
): string {
  if (!date) return ''
  const n = dayOf(date)
  return date > period.end
    ? t('flow.dayNext', { n })
    : date < period.start
      ? t('flow.dayPrev', { n })
      : t('flow.day', { n })
}
/**
 * The days of a card that moves on several (rc2-10 item 2: the subscriptions paid from an account, each charge on its own
 * day): '3·5일'; more than three, the first two and '외 n'. Days outside the month looked at keep their own words
 * ('다음 달 n일'). One date is `dateLabel`. Only the data's dates.
 */
export function datesLabel(
  dates: readonly string[] | undefined,
  period: { start: string; end: string },
): string {
  const all = [...new Set(dates ?? [])].sort()
  if (all.length <= 1) return dateLabel(all[0], period)
  const shown = all.length > 3 ? all.slice(0, 2) : all
  const inside = shown.every((d) => d >= period.start && d <= period.end)
  const text = inside
    ? t('flow.day', { n: shown.map(dayOf).join('·') })
    : shown.map((d) => dateLabel(d, period)).join(' · ')
  return all.length > 3 ? t('flow.daysMore', { days: text, n: all.length - 2 }) : text
}

/**
 * A part of the month's ratio bar (rc2-10 item 3, spec 019 S-25): named by its label, in the label's colour (S-1) — 생활
 * living, 구독 spend, 저축 saving, 투자 invest, 기타 out, 여유 rest; 지출 (the month's spendings no target sends) the pale
 * spend colour, so it is not mistaken for 구독. 돈의 흐름 and 현황 use the same.
 */
export const BAR_TONE: Record<BarKey, Tone> = {
  living: 'living',
  subscriptions: 'spend',
  saving: 'saving',
  invest: 'invest',
  other: 'out',
  spend: 'spend',
  rest: 'rest',
}
export const barName = (k: BarKey) => t(`flow.cat.${k}`)

/**
 * What leaves account `id` in the flow's month as a box lists it (S-26, S-27): each card's bill not in an outgo card
 * (`cd:` node, its date and carrier), the subscriptions paid straight from it (`sb:` node, their dates and carrier), its
 * regular transfers out. `apart` (when `mine`, the target looked at, is given): money that does not come with that
 * target's amount — a bill or subscriptions another target or the left over sends.
 */
export interface AccountOut {
  key: string
  kind: 'card' | 'subs' | 'transfer'
  amount: number
  node?: string
  cardId?: string
  carrier?: string
  date?: string
  dates?: string[]
  transferId?: string
  apart?: true
}
export function accountOuts(
  flow: Pick<Flow, 'plan' | 'map' | 'transfers'>,
  id: string,
  mine?: string,
): AccountOut[] {
  const rows: AccountOut[] = []
  // what is in an outgo card is listed with that card (S-35): only the bills and subscriptions in none are listed here
  const loose = (key: string) => flow.map.cards.find((c) => c.id === key)
  for (const b of flow.plan.cards) {
    if (b.accountId !== id || !loose(`cd:${b.cardId}`)) continue
    const amount = b.subs + b.spend + b.refill
    if (!amount) continue
    rows.push({
      key: `cd:${b.cardId}`,
      kind: 'card',
      node: `cd:${b.cardId}`,
      cardId: b.cardId,
      amount,
      date: b.date,
      ...(b.carrier ? { carrier: b.carrier } : {}),
      ...(mine && b.carrier !== mine ? { apart: true as const } : {}),
    })
  }
  for (const x of flow.plan.subs) {
    const mapped = loose(`sb:${x.accountId ?? ''}`)
    if (x.accountId !== id || !mapped) continue
    rows.push({
      key: `sb:${id}`,
      kind: 'subs',
      node: `sb:${id}`,
      amount: mapped.amount,
      dates: mapped.dates ?? [],
      ...(x.carrier ? { carrier: x.carrier } : {}),
      ...(mine && x.carrier !== mine ? { apart: true as const } : {}),
    })
  }
  for (const { transfer: x, at } of flow.transfers) {
    if (x.fromAccountId !== id) continue
    rows.push({ key: x.id, kind: 'transfer', amount: x.amount, date: at.date, transferId: x.id })
  }
  return rows
}

/**
 * 남는 돈 of a target's box (S-26): what the target sends its account less what leaves it with that amount
 * (`accountOuts`, not the money sent apart), less what was really paid over the expected amounts from the account
 * (spec 020 D-3, `flow.actualDiff`: the transfer sends the expected amount). Null for a card that is no target.
 */
export function leftHere(
  flow: Pick<Flow, 'plan' | 'map' | 'transfers' | 'actualDiff'>,
  node: Pick<FlowNode, 'kind' | 'amount' | 'accountId' | 'targetId'>,
): number | null {
  if (node.kind !== 'target') return null
  if (!node.accountId) return Math.max(0, node.amount)
  const out = accountOuts(flow, node.accountId, node.targetId).reduce(
    (a, r) => a + (r.apart ? 0 : r.amount),
    0,
  )
  return Math.max(0, node.amount) - out - (flow.actualDiff[node.accountId] ?? 0)
}
