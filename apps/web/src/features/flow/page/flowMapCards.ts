import { computed } from 'vue'

import { kitIcon } from '../../../components/home/useHome'
import type { IconName } from '../../../components/ui/icons'
import { ink, type Tone } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { dateLabel, mdLabel } from '../../../lib/flow-look'
import { accountIcon } from '../../../lib/icon-pick'
import type { FlowCore } from './useFlowCore'
import type { FlowNames } from './useFlowNames'

export interface MapCard {
  tag?: string
  rows?: { label: string; value: string; color?: string; strong?: boolean }[]
  id: string
  col: number
  source?: string
  name: string
  sub: string
  amount: number
  icon: IconName
  tone: Tone | 'none'
  dashed?: boolean
  depth: number
  type: 'in' | 'acc' | 'out' | 'tg'
  kind: string
}

/** The map's cards (incomes, accounts, outgo cards, a target with no account) and the ribbons between them. */
export function useFlowMapCards(core: FlowCore, names: FlowNames) {
  const { f, payCard, ko, unlinked } = core
  const { accountOf, accTitle, accKind, outgoTitle } = names
  /** The map's ribbons: an income into its account, money between accounts, an account into its outgo cards (the pooling of an income goes back to the pay account and is said in the box, not drawn). */
  const mapLinks = computed(() => f.value.links.filter((l) => l.kind !== 'pool' && l.amount > 0))
  /** Every card of the map reads the same (user, 2026-12-08): two rows, a label and a value, the amount in its meaning's
   *  fixed colour (들어옴 the income's, 빠짐 the spending's) and the date in one short form ('12/25'). */
  const L = (koText: string, enText: string) => (ko.value ? koText : enText)
  const dateRow = (date: string | undefined, state?: string) => ({
    label: L('날짜', 'Date'),
    value: [mdLabel(date), state].filter(Boolean).join(' · '),
    color: 'text-ink-2',
  })
  const mapCards = computed<MapCard[]>(() => {
    const x = f.value
    const out: MapCard[] = []
    for (const i of x.incomes) {
      if (!i.amount) continue
      const state = i.extra ? undefined : i.received !== null ? t('mf.received') : t('mf.expected')
      out.push({
        rows: [
          { label: L('들어옴', 'In'), value: fmtMoney(i.amount), color: ink('in') },
          dateRow(i.date, state),
        ],
        id: i.id,
        col: 0,
        name: i.name ?? t('flow.salary'),
        sub: dateLabel(i.date, x.period),
        amount: i.amount,
        icon: i.key === 'salary' ? 'briefcase' : i.extra ? 'gift' : 'coins',
        tone: 'in',
        depth: 0,
        type: 'in',
        kind: [
          t('mf.ck.in'),
          i.extra ? t('flow.extra') : i.received !== null ? t('mf.received') : t('mf.expected'),
        ].join(' · '),
      })
    }
    // an account's column: the longest way from the pay account (a chain of transfers moves along), the pay account 1
    const accs = x.accounts.filter((a) => a.pay || a.in.length || a.out.length || a.deposits.length)
    const col = new Map<string, number>(accs.map((a) => [a.id, 1]))
    const between = mapLinks.value.filter((l) => col.has(l.from) && col.has(l.to))
    for (let pass = 0; pass < 8; pass++) {
      let moved = false
      for (const l of between) {
        const want = Math.min(6, (col.get(l.from) ?? 1) + 1)
        if (l.to !== x.pay && want > (col.get(l.to) ?? 1)) {
          col.set(l.to, want)
          moved = true
        }
      }
      if (!moved) break
    }
    for (const a of accs) {
      const acc = accountOf(a)
      const source = mapLinks.value.find((l) => l.to === a.id)?.from
      // mock 2026-12-06: what came in and what is really left (the pay account: less the 여유 sent on to another account)
      const restSent = a.pay
        ? x.links
            .filter((l) => l.kind === 'rest' && l.from === a.id && l.to !== a.id)
            .reduce((s, l) => s + l.amount, 0)
        : 0
      const inAmt = a.inSum
      const leftAmt = a.left - restSent
      // the meaning colours: 들어옴 in the colour of where it came from (income, the 여유, money sent); 남음 in plain ink,
      // but the pay account's, which is the 여유
      const restIn = x.links.some((l) => l.kind === 'rest' && l.to === a.id && l.from !== a.id)
      const inInk = a.pay ? ink('in') : restIn ? ink('rest') : ink('out')
      const leftInk = leftAmt < 0 ? 'text-warn-ink' : a.pay ? ink('rest') : 'text-ink'
      const rows = [
        { label: ko.value ? '들어옴' : 'In', value: fmtMoney(inAmt), color: inInk },
        {
          label: ko.value ? '남음' : 'Left',
          value: fmtMoney(leftAmt),
          color: leftInk,
          strong: true,
        },
      ]
      out.push({
        rows,
        id: a.id,
        col: col.get(a.id)!,
        ...(source ? { source } : {}),
        name: accTitle(a),
        sub: t(`mf.kind.${a.kind}`),
        amount: a.pay ? a.left : a.inSum || a.outSum,
        icon: kitIcon(acc ? accountIcon(acc) : 'landmark'),
        tone: 'none',
        depth: a.pay ? 0 : Math.min(2, col.get(a.id)! - 1),
        type: 'acc',
        kind: accKind(a),
      })
    }
    for (const o of x.outgo) {
      if (!o.amount && !o.moved.length) continue
      const c = col.get(o.account) ?? 1
      out.push({
        rows: [
          { label: L('빠짐', 'Out'), value: fmtMoney(o.amount), color: ink('spend') },
          dateRow(o.date),
        ],
        id: o.id,
        col: c + 1,
        source: o.account,
        name: outgoTitle(o),
        sub: dateLabel(o.date, x.period),
        amount: o.amount,
        icon:
          o.kind === 'bill'
            ? 'card'
            : o.kind === 'subs'
              ? 'repeat'
              : o.kind === 'living'
                ? 'bag'
                : o.kind === 'spend'
                  ? 'receipt'
                  : 'doc',
        tone: 'spend',
        depth: Math.min(2, c),
        type: 'out',
        kind: `${t('mf.ck.out')} · ${t(`mf.okind.${o.kind}`)}`,
      })
    }
    // a target that wants an account and has none: a dashed card of its own (it needs 통장 고르기)
    for (const tg of unlinked.value)
      out.push({
        id: `tg:${tg.id}`,
        col: 2,
        source: x.pay,
        name: tg.name,
        sub: t('flow.unlinkedText'),
        amount: payCard.value.out.find((l) => l.targetId === tg.id)?.amount ?? 0,
        icon: 'alert',
        tone: 'warn',
        dashed: true,
        depth: 1,
        type: 'tg',
        kind: t('flow.unlinkedText'),
      })
    return out
  })
  return { mapLinks, mapCards }
}
export type FlowMapCards = ReturnType<typeof useFlowMapCards>
