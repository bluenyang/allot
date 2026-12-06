import { spendState, ymd } from '@allot/core/calc'
import type { PayBy, Spending } from '@allot/core/data/types'
import { computed } from 'vue'

import { markFor } from '../../../components/spend/useActual'
import { t } from '../../../i18n'
import { monthShort } from '../../../lib/format'
import { roundYmOf, ymOfDay } from '../../../lib/month'
import { localToday } from '../../../lib/now'
import { store } from '../../../lib/store'

/** The 일반 tab's lump-sum spendings and one display row each: state, mark, the month that counts it, where from. */
export function useGeneralRows() {
  const nowYmd = ymd(localToday())
  const OFF = new Set<string>() // `spendState` reads the holiday set only when a spending has no live round; a lump always has one

  const general = computed(() => store.spendings.filter((s) => s.how === 'lump'))
  const round = (s: Spending) => s.rounds.find((r) => r.state !== 'merged') ?? s.rounds[0]
  const krw = (s: Spending) =>
    s.rounds.filter((r) => r.state !== 'merged').reduce((a, r) => a + r.amount, 0)
  const mon = (m: string) => monthShort(Number(m.slice(5, 7)))
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
  // a foreign amount by its own code (spec 013 S-23): "USD 12.50"
  const orig = (s: Spending) => (s.currency !== 'KRW' ? `${s.currency} ${s.amount.toFixed(2)}` : '')
  const payName = (p: PayBy) => t(`spending.gen.pay.${p}` as 'spending.gen.pay.card')
  /** A card lump sum names its card when it has one (spec 013 S-13). */
  const cardLump = (s: Spending) => {
    const c = s.cardId ? store.cards.find((x) => x.id === s.cardId) : undefined
    return c
      ? t('spending.gen.cardLumpNamed', { card: c.name + (c.last4 ? ` ${c.last4}` : '') })
      : t('spending.gen.pay.cardLump')
  }

  const rows = computed(() =>
    general.value
      .map((s) => {
        const r = round(s)
        const st = spendState(
          s,
          nowYmd,
          store.settings,
          OFF,
          s.cardId ? store.cards.find((c) => c.id === s.cardId) : null,
        )
        // a cancelled spending keeps only its paid rounds in the month sums (S-5): a left round of it counts nowhere
        const counted = !!r && !(s.cancelled && r.state === 'left')
        // the month that counts the round (spec 018 S-5): a card bill is paid with the pay before it
        const rym = r ? roundYmOf(s, r) : ''
        const paidIn =
          counted && rym !== ymOfDay(r!.date) ? t('spending.paidIn', { month: mon(rym) }) : ''
        const where = !counted
          ? t('spending.gen.where.none')
          : s.payBy === 'card'
            ? paidIn
              ? t('spending.gen.where.cardPaidIn', { date: md(r!.date), paidIn })
              : t('spending.gen.where.card', { date: md(r!.date) })
            : s.payBy === 'subs'
              ? t('spending.gen.where.subs')
              : t('spending.gen.where.salary')
        const of = r ? { kind: 'round' as const, spending: s, round: r } : null
        const mk = of
          ? markFor(of, s.name, {
              off: st === 'cancelled',
              offLabel: t('spending.gen.state.cancelled'),
            })
          : null
        // the month a row belongs to: the one that counts it; one that counts nowhere (cancelled), the month it was bought in
        const shownYm = counted ? rym : ymOfDay(s.bought)
        return {
          s,
          r,
          st,
          of,
          mk,
          krw: krw(s),
          orig: orig(s),
          where,
          month: counted ? mon(rym) : '—',
          rym,
          shownYm,
          paidIn,
          pay: s.payBy === 'card' ? cardLump(s) : payName(s.payBy),
        }
      })
      .sort((a, b) =>
        a.s.bought < b.s.bought
          ? -1
          : a.s.bought > b.s.bought
            ? 1
            : a.s.name.localeCompare(b.s.name),
      ),
  )

  return { general, rows, krw, mon, md, payName }
}
export type GeneralRow = ReturnType<typeof useGeneralRows>['rows']['value'][number]
