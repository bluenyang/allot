import { groupOf } from '@allot/core/calc'
import type { TagColor } from '@allot/core/data/types'
import { accountIn, accountLeft, accountShort } from '@allot/core/money-flow'
import { computed } from 'vue'

import { kitIcon } from '../../../components/home/useHome'
import type { FlowRow } from '../../../components/ui/flow-ribbons'
import type { IconName } from '../../../components/ui/icons'
import { ink, mark, type Tone } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { dateLabel } from '../../../lib/flow-look'
import { accountIcon, knownIcon } from '../../../lib/icon-pick'
import { store } from '../../../lib/store'
import { useFlowBalance } from './useFlowBalance'
import type { FlowCore } from './useFlowCore'
import type { FlowNames } from './useFlowNames'

export interface MapCard {
  tag?: string
  /** a card's date line under its rows, when it is not `sub` (a spending's: D-day and its date) */
  when?: string
  rows?: FlowRow[]
  id: string
  col: number
  source?: string
  name: string
  sub: string
  amount: number
  icon: IconName
  tone: Tone | 'none'
  dashed?: boolean
  /** spec 027 R-3: the tag colour of its account or outgo card (the icon tile and the top edge) */
  color?: TagColor
  depth: number
  type: 'in' | 'acc' | 'out' | 'tg'
  kind: string
}

/** The map's cards (incomes, accounts, outgo cards, a target with no account) and the ribbons between them. */
export function useFlowMapCards(core: FlowCore, names: FlowNames) {
  const { f, payCard, ko, unlinked, today } = core
  /** days from today to a date: 'D-3', '오늘'; nothing once it has passed */
  const dday = (date: string) => {
    const n = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
    return n < 0 ? '' : n === 0 ? t('shell.noticeToday') : t('shell.noticeDday', { n })
  }
  const { accountOf, accTitle, accKind, outgoTitle } = names
  const { endBalance, nextBills } = useFlowBalance(core)
  /** The map's ribbons: an income into its account, money between accounts, an account into its outgo cards (the pooling of an income goes back to the pay account and is said in the box, not drawn). */
  const mapLinks = computed(() => f.value.links.filter((l) => l.kind !== 'pool' && l.amount > 0))
  /** Every card of the map reads its amounts as labelled rows (user, 2026-12-08): an income's and a spending's in its
   *  meaning's fixed colour (들어옴 the income's, 빠짐 the spending's), with its date under it at the right as before; an
   *  account's as the user's mock of 2026-12-10 (`moneyRow`, then 남음 and 잔액). */
  const L = (koText: string, enText: string) => (ko.value ? koText : enText)
  /** an account card's money row (the user's mock, 2026-12-10): its meaning's dot, the amount in ink, grey at ₩0 */
  const moneyRow = (label: string, amount: number, tone: Tone): FlowRow => ({
    label,
    value: fmtMoney(amount),
    dot: mark(tone),
    color: amount === 0 ? 'text-ink-3' : 'text-ink',
  })
  const mapCards = computed<MapCard[]>(() => {
    const x = f.value
    const out: MapCard[] = []
    const outgoIds = new Set(x.outgo.map((o) => o.id))
    for (const i of x.incomes) {
      if (!i.amount) continue
      out.push({
        ...(i.extra ? {} : { tag: i.received !== null ? t('mf.received') : t('mf.expected') }),
        rows: [{ label: L('들어옴', 'In'), value: fmtMoney(i.amount), color: ink('in') }],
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
      // what came in and what is left (`accountIn`, `accountLeft`: the same as the month's bar adds up)
      const inAmt = accountIn(a)
      const leftAmt = accountLeft(x, a)
      const kept = groupOf(acc) !== null
      // every account card (the user's mock, 2026-12-10; ₩0 included, 2026-12-09): 들어옴 · 이체 · 나감, each with its
      // meaning's dot (들어옴 the income's, 이체 보냄's, 나감 빠짐's); then, under a line, 남음 — 들어옴 − 이체 − 나감 — in the
      // month bar's colour for it (저축's in a saving or investing account, 여유's in the others, grey at ₩0) and 잔액, the
      // balance at the month's end (spec 026 R-2).
      const spent = x.links
        .filter((l) => l.from === a.id && outgoIds.has(l.to))
        .reduce((s, l) => s + l.amount, 0)
      const sent = inAmt - spent - leftAmt
      // short (its own 여유 below zero, the kept money aside): 주의 and the warning's ink, as the bar draws the shortfall;
      // a balance below zero: 경고 and the danger's red (spec 026 R-3; the user chose red, 2026-12-10)
      const short = leftAmt < 0 || accountShort(x, a)
      const bal = endBalance.value.get(a.id) ?? 0
      const rows: FlowRow[] = [
        moneyRow(L('들어옴', 'In'), inAmt, 'in'),
        moneyRow(L('이체', 'Sent'), sent, 'out'),
        moneyRow(L('나감', 'Out'), spent, 'spend'),
        {
          // the user, 2026-12-14: 남음 → 이달 증감 (what the month adds to or takes from the account, ±)
          label: L('이달 증감', 'Net change'),
          value: fmtMoney(leftAmt),
          strong: true,
          split: true,
          color: short
            ? 'text-warn-ink'
            : leftAmt === 0
              ? 'text-ink-3'
              : kept
                ? ink('keep')
                : ink('rest'),
          ...(short ? { badge: { text: L('주의', 'Watch'), tone: 'warn' as const } } : {}),
        },
        {
          label: L('잔액', 'Balance'),
          value: fmtMoney(bal),
          strong: true,
          split: true,
          color: bal < 0 ? 'text-danger' : bal === 0 ? 'text-ink-3' : 'text-ink',
          ...(bal < 0 ? { badge: { text: L('경고', 'Alert'), tone: 'danger' as const } } : {}),
        },
      ]
      out.push({
        rows,
        id: a.id,
        col: col.get(a.id)!,
        ...(source ? { source } : {}),
        // spec 027 R-4: the map card of an unset pay account says so (the sentences keep 급여 통장)
        name: a.pay && !a.accountId ? t('flow.payNameUnset') : accTitle(a),
        sub: t(`mf.kind.${a.kind}`),
        amount: a.pay ? a.left : a.inSum || a.outSum,
        icon: kitIcon(acc ? accountIcon(acc) : 'landmark'),
        ...(acc?.color ? { color: acc.color } : {}),
        tone: 'none',
        // spec 027 R-4: the salary's account not set — a card that needs something (the dashed look)
        ...(a.pay && !a.accountId ? { dashed: true } : {}),
        depth: a.pay ? 0 : Math.min(2, col.get(a.id)! - 1),
        type: 'acc',
        kind: accKind(a),
      })
    }
    for (const o of x.outgo) {
      if (!o.amount && !o.moved.length) continue
      const c = col.get(o.account) ?? 1
      // a user's outgo card: its own icon and tag colour (spec 027 R-3; the icon was not drawn before)
      const own = o.outgoId ? store.outgoCards.find((r) => r.id === o.outgoId) : undefined
      const ownIcon = knownIcon(own?.icon)
      out.push({
        // what fills a spending card (user, 2026-12-08): how many items it holds, whether their real amounts are all
        // written (확인됨) or not yet (예상), and the days left to its date
        rows: [
          { label: L('빠짐', 'Out'), value: fmtMoney(o.amount), color: ink('spend') },
          // 항목 counts the card's own items; a card whose items are all counted in another card (a card's bill) shows
          // 항목 0건 and says so, not an empty card (design review 2026-12-09)
          ...(o.items.length || o.moved.length
            ? [
                {
                  label: L('항목', 'Items'),
                  value: L(`${o.items.length}건`, `${o.items.length}`),
                  color: 'text-ink-2',
                },
              ]
            : []),
        ],
        ...(o.items.length
          ? {
              tag: o.items.every((i) => i.actual !== undefined)
                ? t('ui.mark.ok')
                : t('ui.mark.est'),
            }
          : o.moved.length
            ? { tag: t('mf.movedTag') }
            : {}),
        when: [dday(o.date), dateLabel(o.date, x.period)].filter(Boolean).join(' · '),
        id: o.id,
        col: c + 1,
        source: o.account,
        name: outgoTitle(o),
        sub: dateLabel(o.date, x.period),
        amount: o.amount,
        ...(own?.color ? { color: own.color } : {}),
        icon: ownIcon
          ? kitIcon(ownIcon)
          : o.kind === 'bill'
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
  return { mapLinks, mapCards, endBalance, nextBills }
}
export type FlowMapCards = ReturnType<typeof useFlowMapCards>
