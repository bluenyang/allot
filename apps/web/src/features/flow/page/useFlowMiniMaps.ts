import { computed } from 'vue'

import type { MiniCard } from '../../../components/ui/FlowMini.vue'
import { ink, mark } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import type { FlowMapCards } from './flowMapCards'
import type { FlowCore } from './useFlowCore'
import type { FlowNames } from './useFlowNames'

/** The phone's two-stage maps (the design's MFlow): 분배 — what comes in to the accounts it is sent to; then each account
 *  that sends on (the pay account first, as 여유와 지출) to its cards. Every card of the map is in one of them. */
export function useFlowMiniMaps(core: FlowCore, names: FlowNames, map: FlowMapCards) {
  const { f } = core
  const { cardById, outgoById } = names
  const { mapCards, mapLinks } = map
  const miniMaps = computed(() => {
    const x = f.value
    const cardOf = (id: string) => mapCards.value.find((c) => c.id === id)
    const item = (id: string, amount: number): MiniCard | null => {
      const c = cardOf(id)
      if (!c) return null
      return {
        key: c.id,
        name: c.name,
        amount: fmtMoney(amount),
        value: amount,
        ...(c.dashed ? { dashed: true } : {}),
        ...(c.color ? { color: c.color } : {}),
        ...(c.type === 'tg' ? { amountColor: ink('warn') } : {}),
      }
    }
    const incomes = x.incomes.filter((i) => i.amount)
    const head: MiniCard = {
      key: incomes[0]?.id ?? x.pay,
      name:
        incomes.length === 1
          ? (incomes[0]!.name ?? t('flow.salary'))
          : t('mf.incomesN', { n: incomes.length }),
      amount: fmtMoney(x.totals.in),
      value: x.totals.in,
      amountColor: ink('in'),
    }
    const sent = [
      ...mapLinks.value.filter((l) => l.from === x.pay && cardById(l.to)),
      ...mapLinks.value.filter((l) => l.from.startsWith('in:') && l.to !== x.pay),
    ]
    const split = {
      key: 'split',
      label: t('mf.miniSplit'),
      head,
      color: mark('out'),
      items: [
        ...sent.map((l) => item(l.to, l.amount)),
        ...mapCards.value.filter((c) => c.type === 'tg').map((c) => item(c.id, c.amount)),
      ].filter((m): m is MiniCard => !!m),
    }
    const accs = [...x.accounts]
      .sort((a, b) => Number(b.pay) - Number(a.pay))
      .filter((a) => cardOf(a.id) && (a.pay || mapLinks.value.some((l) => l.from === a.id)))
    const rest = accs.map((a) => {
      const c = cardOf(a.id)!
      const links = mapLinks.value.filter((l) => l.from === a.id && !(a.pay && cardById(l.to)))
      const allOut = links.every((l) => outgoById(l.to))
      // the badge the map card's rows carry (the user's mock, 2026-12-10): 경고 when the balance at the month's end is below
      // zero, else 주의 when the pay account's month is short
      const rows = c.rows ?? []
      const badge =
        rows.find((r) => r.badge?.tone === 'danger')?.badge ??
        (a.pay ? rows.find((r) => r.badge?.tone === 'warn')?.badge : undefined)
      return {
        key: a.id,
        label: a.pay ? t('mf.miniRest') : c.name,
        color: mark(allOut ? 'spend' : 'out'),
        head: {
          key: a.id,
          name: c.name,
          amount: fmtMoney(c.amount),
          value: c.amount,
          ...(c.color ? { color: c.color } : {}),
          ...(badge
            ? {
                badge,
                amountColor: badge.tone === 'danger' ? 'text-danger' : 'text-warn-ink',
              }
            : { amountColor: ink('out') }),
        } as MiniCard,
        items: links.map((l) => item(l.to, l.amount)).filter((m): m is MiniCard => !!m),
      }
    })
    // a card no ribbon reaches (an account with only its deposit cards, a second income): under 분배, so every
    // card of the map can still be picked on a phone
    const seen = new Set<string>([
      split.head.key,
      ...split.items.map((m) => m.key),
      ...rest.flatMap((r) => [r.head.key, ...r.items.map((m) => m.key)]),
    ])
    for (const c of mapCards.value)
      if (!seen.has(c.id)) {
        const m = item(c.id, c.amount)
        if (m) split.items.push(m)
      }
    return [split, ...rest]
  })
  return { miniMaps }
}
