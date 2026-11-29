// How a card of 돈의 흐름 looks (spec 019 S-11): its name, icon and meaning colour. The map, the phone list and the
// info box read the same, so a card is named alike everywhere.
import { t } from '../i18n'
import { store } from './store'
import type { Flow, FlowNode } from './calc'
import type { Tone } from '../components/ui/tone'

/** What the info box shows: nothing (the month), a card, or a phase. */
export type FlowPick = { node: string } | { phase: string } | null
export interface NodeLook { icon: string; tone: Tone; title: string }

export const accName = (id: string | null | undefined) => (id ? store.accounts.find((a) => a.id === id)?.name ?? '—' : '—')
/** The account the salary comes into: its name, or 급여 통장 when none is set (S-10). */
export const payNameOf = (f: Pick<Flow, 'payAccountId'>) => (f.payAccountId ? accName(f.payAccountId) : t('flow.payName'))

const ICON: Record<string, string> = { living: 'wallet', spend: 'repeat', saving: 'piggy', invest: 'trend', rest: 'coins', out: 'send', in: 'landmark' }
export function look(n: FlowNode, f: Pick<Flow, 'payAccountId'>): NodeLook {
  if (n.kind === 'pay') return { icon: 'landmark', tone: 'in', title: payNameOf(f) }
  if (n.kind === 'payout') return { icon: 'card', tone: 'spend', title: t('flow.payoutName', { name: accName(n.accountId) }) }
  if (n.kind === 'transfer') return { icon: 'send', tone: n.tone as Tone, title: accName(n.accountId) }
  if (n.unlinked) return { icon: 'help', tone: 'warn', title: n.name ?? '' }
  return { icon: ICON[n.tone] ?? 'wallet', tone: n.tone as Tone, title: n.name ?? '' }
}
/** The day of the month of a `YYYY-MM-DD` date. */
export const dayOf = (date?: string) => (date ? Number(date.slice(8, 10)) : 0)
