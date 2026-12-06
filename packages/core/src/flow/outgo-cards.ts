import { transfersIn } from '../accounts/transfers.ts'
import { parseDate, ymd } from '../calendar/dates.ts'
import { dayIn, periodOf, type MonthCtx } from '../calendar/month-context.ts'
import type { OutgoCard } from '../data/types.ts'
import { itemSent, livingAt } from '../distribution/groups.ts'
import { outgoCardSource } from '../distribution/outgo-source.ts'
import { sendsToLinked } from '../distribution/targets.ts'
import type { Distribution, OutgoPlan } from '../distribution/types.ts'
import type { MonthState } from '../money/state.ts'
import type { SpendingMonth } from '../spending/outgo.ts'
import { chargeKrw, priced } from '../subscriptions/fx.ts'
import { paymentDates } from '../subscriptions/payments.ts'
import { planOn } from '../subscriptions/plans.ts'
import type { OutgoCardMonth, OutgoPart } from './types.ts'

/**
 * The month's amount of every outgo card (spec 019 S-35; the user's "그 달 들어가는 돈" for a deposit card): a regular or
 * general card adds up its items in month `ym` — a subscription as charged in the month's period (each charge, in KRW at
 * the rate), a living item its month's amount, a spending the rounds the month counts (`spendingIn`), a credit card that
 * month's bill (`OutgoPlan.cards`: its subscriptions, spendings and refills); a deposit card what goes into its account
 * that month — the regular transfers into it and what the targets and the Savings / Investment items send it. Display
 * only: the left over and the balances are the distribution's (`monthMoney`). Each won once (rc2-16b): a subscription or
 * a spending paid with a credit card that is itself an item of an outgo card (this one or another) is in that card's
 * bill, so it adds nothing of its own.
 */
export function outgoCardsAt(
  state: MonthState,
  ym: string,
  ctx: MonthCtx,
  m: { plan: OutgoPlan; spend: SpendingMonth; dist: Distribution },
): OutgoCardMonth[] {
  const cards = state.outgoCards ?? []
  if (!cards.length) return []
  const s = priced(state.settings, state.currencies)
  const period = periodOf(ym, ctx)
  const transferOn = dayIn(ym, state.settings.transferDay, 'transfer', ctx).date
  const living = state.livingItems ? livingAt(state.livingItems, state.phases, ym).rows : []
  const accounts = state.accounts ?? []
  // the credit cards whose bill an outgo card holds: what is paid with them is in that bill already
  const billed = new Set(
    cards
      .filter((c) => c.kind !== 'deposit')
      .flatMap((c) => c.items.filter((i) => i.type === 'card').map((i) => i.id))
      .filter((id) => m.plan.cards.some((b) => b.cardId === id)),
  )
  const inBill = (cardId: string | null | undefined) => !!cardId && billed.has(cardId)
  const partsOf = (c: OutgoCard): OutgoPart[] => {
    if (c.kind === 'deposit') {
      const acc = c.depositAccountId
      if (!acc) return []
      const out: OutgoPart[] = []
      for (const { transfer: x, at } of transfersIn(state.transfers ?? [], accounts, ym, ctx))
        if (x.toAccountId === acc)
          out.push({ type: 'transfer', id: x.id, name: x.name, amount: x.amount, date: at.date })
      for (const r of m.dist.rows) {
        const t = state.targets.find((x) => x.id === r.key)
        if (t && t.accountId === acc && sendsToLinked(t) && r.amount > 0)
          out.push({ type: 'target', id: t.id, name: t.name, amount: r.amount, date: transferOn })
      }
      const a = accounts.find((x) => x.id === acc)
      const sent = a ? itemSent(a, state, ym) : 0
      if (a && sent)
        out.push({ type: 'target', id: a.id, name: a.name, amount: sent, date: transferOn })
      return out
    }
    const out: OutgoPart[] = []
    for (const i of c.items) {
      if (i.type === 'subscription') {
        const sub = state.subscriptions.find((x) => x.id === i.id)
        if (!sub || inBill(sub.cardId)) continue
        for (const d of paymentDates(
          sub,
          state.planChanges,
          parseDate(period.start),
          parseDate(period.end),
        )) {
          const date = ymd(d)
          const amount = chargeKrw(planOn(sub, state.planChanges, date), s)
          if (amount) out.push({ type: 'subscription', id: sub.id, name: sub.name, amount, date })
        }
      } else if (i.type === 'living') {
        const r = living.find((x) => x.item.id === i.id)
        if (r?.amount)
          out.push({
            type: 'living',
            id: r.item.id,
            name: r.item.name,
            amount: r.amount,
            date: transferOn,
          })
      } else if (i.type === 'spending') {
        for (const o of m.spend.items)
          if (
            o.spending.id === i.id &&
            o.amount &&
            !(o.spending.payBy === 'card' && inBill(o.spending.cardId))
          )
            out.push({
              type: 'spending',
              id: o.spending.id,
              name: o.spending.name,
              amount: o.amount,
              date: o.round.date,
            })
      } else {
        const b = m.plan.cards.find((x) => x.cardId === i.id)
        const name = (state.cards ?? []).find((x) => x.id === i.id)?.name ?? ''
        const amount = b ? b.subs + b.spend + b.refill : 0
        if (b && amount) out.push({ type: 'card', id: i.id, name, amount, date: b.date })
      }
    }
    return out
  }
  return cards.map((card) => {
    const parts = partsOf(card).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    return {
      card,
      source: outgoCardSource(state, card),
      amount: parts.reduce((a, x) => a + x.amount, 0),
      date: parts[0]?.date ?? transferOn,
      parts,
    }
  })
}
