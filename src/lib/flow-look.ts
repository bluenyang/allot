// How a card of 돈의 흐름 looks (spec 019 S-11): its name, icon and meaning colour. The map, the phone list and the
// info box read the same, so a card is named alike everywhere.
import { t } from '../i18n'
import { store } from './store'
import type { Flow, FlowNode } from './calc'
import type { Tone } from '../components/ui/tone'
import { drawName, knownIcon, ownIcon, targetIcon, transferIcon } from './icon-pick'

/** What the info box shows: nothing (the month), a card, or a phase. */
export type FlowPick = { node: string } | { phase: string } | null
export interface NodeLook { icon: string; tone: Tone; title: string }

export const accName = (id: string | null | undefined) => (id ? store.accounts.find((a) => a.id === id)?.name ?? '—' : '—')
/** The account the salary comes into: its name, or 급여 통장 when none is set (S-10). */
export const payNameOf = (f: Pick<Flow, 'payAccountId'>) => (f.payAccountId ? accName(f.payAccountId) : t('flow.payName'))

/** An account's own icon (spec 019 S-19), or `fallback` when it has none the picker knows. */
const accIcon = (id: string | null | undefined, fallback: string) => { const k = knownIcon(id ? store.accounts.find((a) => a.id === id)?.icon : null); return k ? drawName(k) : fallback }
export function look(n: FlowNode, f: Pick<Flow, 'payAccountId'>): NodeLook {
  if (n.kind === 'pay') return { icon: accIcon(f.payAccountId, 'landmark'), tone: 'in', title: payNameOf(f) }
  // a paying account's bills (S-23): its subscription charges and its card bills are two cards
  if (n.kind === 'payout') return n.part === 'subs' ? { icon: 'repeat', tone: 'spend', title: t('flow.payoutSubsName', { name: accName(n.accountId) }) } : { icon: 'card', tone: 'spend', title: t('flow.payoutName', { name: accName(n.accountId) }) }
  // a regular transfer (S-24): its own icon, else the icon of the account it goes to
  if (n.kind === 'transfer') return { icon: transferIcon(store.transfers.find((x) => x.id === n.transferId), store.accounts.find((a) => a.id === n.accountId)), tone: n.tone as Tone, title: accName(n.accountId) }
  if (n.unlinked && !n.kept) return { icon: 'help', tone: 'warn', title: n.name ?? '' }
  // a target (S-19): its own icon, else the icon of the account it sends to, else its kind's
  const tg = store.targets.find((x) => x.id === n.targetId)
  const acc = n.accountId ? store.accounts.find((a) => a.id === n.accountId) : undefined
  return { icon: ownIcon(tg, store.accounts) ?? (tg ? targetIcon(tg, acc?.group) : 'wallet'), tone: n.tone as Tone, title: n.name ?? '' }
}
/** The day of the month of a `YYYY-MM-DD` date. */
export const dayOf = (date?: string) => (date ? Number(date.slice(8, 10)) : 0)
