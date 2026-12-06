import { transfersIn } from '../accounts/transfers.ts'
import { addMonths, dayPlus, parseDate, ymd } from '../calendar/dates.ts'
import { dayIn, periodOf, type MonthCtx } from '../calendar/month-context.ts'
import { SHIFT_LIMIT } from '../calendar/shifts.ts'
import type { AllocationKind, OutgoItemType, Subscription } from '../data/types.ts'
import type { MonthState } from '../money/state.ts'
import { cardBillDate } from '../spending/billing.ts'
import { CARD_BILL, cardBillIn } from '../spending/cards.ts'
import type { SpendingMonth } from '../spending/outgo.ts'
import { roundYm } from '../spending/round-ym.ts'
import { subChargeActual } from '../subscriptions/charges.ts'
import { chargeKrw, priced } from '../subscriptions/fx.ts'
import { paymentDates } from '../subscriptions/payments.ts'
import { planOn, transferAt } from '../subscriptions/plans.ts'
import { livingAt } from './groups.ts'
import { outgoSourceOf } from './outgo-source.ts'
import { modeOf, outgoCarriers, targetLive } from './targets.ts'
import type { BillItem, CardBill, OutgoPlan, PayOut, SubsOut, TargetOutgo } from './types.ts'

/**
 * What leaves each account in month `ym` and which target sends it (spec 019 S-26, S-27): one plan the distribution, the
 * map and the box all read.
 * - A 나가는 만큼 target that carries its account (`outgoCarriers`) gets what leaves that account: the subscriptions paid
 *   from it or with a card it pays (at the month's share with the round-up and the currency buffer, `transferAt`), the
 *   card spendings and refills through its cards, its regular transfers out, and — for the living target's account — the
 *   living items. A subscription with no way of paying said, or paid from an account nobody carries, goes with the
 *   subscriptions target (as up to rc.2, when it carried every subscription); so do the one-off spendings paid from the
 *   subscription account. A living or subscriptions target with no account carries its own items.
 * - The cards (`cards`): every card with a paying account and a bill this month; `subs` the actual charges.
 * - The subscriptions paid straight from an account (`subs`), for the map's card of them.
 * The card money of an account nobody carries still comes from the pay account (off the left over, as before).
 */
export function outgoPlan(
  state: MonthState,
  ym: string,
  ctx: MonthCtx,
  spend: SpendingMonth,
): OutgoPlan {
  const accounts = state.accounts ?? []
  const cards = state.cards ?? []
  const has = (id: string | null | undefined): id is string =>
    !!id && accounts.some((a) => a.id === id)
  const carriers = outgoCarriers(state.targets, accounts, ym)
  const home = (kind: AllocationKind) => {
    const t = state.targets.find((x) => x.kind === kind)
    if (!t || modeOf(t) !== 'outgo' || !targetLive(t, accounts, ym)) return undefined
    return has(t.accountId) ? carriers.get(t.accountId) : t.id
  }
  const subsHome = home('subscriptions')
  const livingHome = home('living')
  const byTarget: Record<string, TargetOutgo> = {}
  const of = (id: string) => (byTarget[id] ??= { own: 0, card: 0, items: [] })
  const s = priced(state.settings, state.currencies)
  const period = periodOf(ym, ctx)
  const first = parseDate(period.start)
  const last = parseDate(period.end)
  const cardOf = (id: string | null | undefined) =>
    id ? cards.find((c) => c.id === id) : undefined
  // what was really charged for a subscription's charge: its share of the actual of the month whose period holds the
  // charge (spec 020 D-1, review 1 F-2: the month's charges together are the actual, `subChargeActual`)
  const subActual = (sub: Subscription, charged: string) =>
    subChargeActual(state, sub, charged, ctx, s)
  // where a subscription leaves: the paying account of its card, or its account; null = not said (or gone)
  const leaves = (sub: Subscription): string | null =>
    sub.cardId
      ? has(cardOf(sub.cardId)?.accountId)
        ? cardOf(sub.cardId)!.accountId!
        : null
      : has(sub.accountId)
        ? sub.accountId
        : null
  const chargeOn = (sub: Subscription, from: Date, to: Date) =>
    paymentDates(sub, state.planChanges, from, to).map((d) => ymd(d))
  // spec 019 S-31 (the user's answer "여유에서 뺌"): what leaves the account the salary comes into — its regular transfers
  // out, the subscriptions paid straight from it and on the cards it pays, its cards' bills (their spendings already) —
  // comes off that month's left over; no target sends it (S-30: no target carries the pay account). Only data from before
  // S-30 can still have a target carrying it; then that target sends it, as up to now.
  const payAcc = has(state.settings.payAccountId) ? state.settings.payAccountId : null
  const payFree = payAcc !== null && !carriers.has(payAcc)
  const payOut: PayOut = { total: 0, sent: 0, living: 0, items: [] }
  // spec 019 S-35: where an item of an outgo card leaves — the card's source account; an income card's is the account the
  // salary comes into ('' = the unnamed pay account); undefined = the item is in no card (as before)
  const viaCard = (type: OutgoItemType, id: string) => outgoSourceOf(state, type, id)
  // what leaves the money that came in (the pay card): off the left over, nobody sends it (S-31, S-35)
  const offPay = (acc: string | null | undefined) => acc === '' || (payFree && acc === payAcc)
  const toPayOut = (i: PayOut['items'][number]) => {
    if (!i.amount) return
    payOut.items.push(i)
    payOut.total += i.amount
    if (i.kind === 'transfer') payOut.sent += i.amount
    if (i.kind === 'living') payOut.living += i.amount
  }

  // the subscriptions, by the target that sends their money
  const groups = new Map<string, Subscription[]>()
  for (const sub of state.subscriptions) {
    // a subscription with no way of paying said leaves from the source of the outgo card that holds it (S-35)
    const acc = leaves(sub) ?? viaCard('subscription', sub.id) ?? null
    if (offPay(acc)) continue
    const by = (acc ? carriers.get(acc) : undefined) ?? subsHome
    if (by) groups.set(by, [...(groups.get(by) ?? []), sub])
  }
  const subsAcc = state.targets.find((t) => t.kind === 'subscriptions' && t.accountId)?.accountId
  const spendSubsBy = spend.subs
    ? ((has(subsAcc) ? carriers.get(subsAcc) : undefined) ?? subsHome)
    : undefined
  if (spendSubsBy && !groups.has(spendSubsBy)) groups.set(spendSubsBy, [])
  for (const [by, subs] of groups) {
    const extra = by === spendSubsBy ? spend.subs : 0
    const x = transferAt(subs, state.planChanges, s, ym, extra, ctx)
    const o = of(by)
    o.own += x.transfer
    let listed = 0
    for (const it of x.items) {
      const base = subs.find((b) => b.id === it.sub.id) ?? it.sub
      const card = cardOf(base.cardId)
      const charged = chargeOn(base, first, last)[0]
      const date = card && charged ? cardBillDate(charged, card, state.settings, ctx.off) : charged
      o.items.push({
        kind: 'sub',
        id: base.id,
        name: base.name,
        amount: it.monthly,
        ...(date ? { date } : {}),
        ...(card ? { cardId: card.id } : {}),
      })
      listed += it.monthly
    }
    if (extra) o.items.push({ kind: 'spendSubs', id: '', name: '', amount: extra })
    const round = x.transfer - listed - extra
    if (Math.round(round) !== 0) o.items.push({ kind: 'round', id: '', name: '', amount: round })
  }

  // the living items, with the living target's account — one in an outgo card leaves from that card's source (S-35):
  // the money that came in (off the left over), the 나가는 만큼 target of that account, or nobody (the account's own money)
  const livingRows = state.livingItems ? livingAt(state.livingItems, state.phases, ym).rows : null
  const transferOn = dayIn(ym, state.settings.transferDay, 'transfer', ctx).date
  const loose = livingRows
    ? livingRows.filter((r) => viaCard('living', r.item.id) === undefined)
    : null
  for (const r of livingRows ?? []) {
    const src = viaCard('living', r.item.id)
    if (src === undefined || !r.amount) continue
    if (offPay(src)) {
      toPayOut({
        kind: 'living',
        id: r.item.id,
        name: r.item.name,
        amount: r.amount,
        date: transferOn,
      })
      continue
    }
    const by = carriers.get(src)
    if (!by) continue
    const o = of(by)
    o.own += r.amount
    o.items.push({ kind: 'living', id: r.item.id, name: r.item.name, amount: r.amount })
  }
  if (livingHome) {
    const sum = loose
      ? loose.reduce((a, r) => a + r.amount, 0)
      : state.living.food + state.living.transit + state.living.allowance
    const o = of(livingHome)
    o.own += sum
    for (const r of loose ?? [])
      if (r.amount)
        o.items.push({ kind: 'living', id: r.item.id, name: r.item.name, amount: r.amount })
  }

  // the regular transfers out of a carried account — not one back to the account the salary comes into while no 나가는
  // 만큼 target carries that account (review rc2-r5, rc2-10 item 12: the pay account would fund its own returning money
  // and the left over would go down by it; that money leaves the carried account's own balance). When a target carries
  // the pay account, the money coming back pays that much of what leaves it (below), so the sender sends it as any
  // other transfer (review rc2-r6f F-2: it was left out on both sides — the left over grew by it)
  const backOut = (to: string) => to === payAcc && !carriers.has(payAcc)
  for (const { transfer: x, at } of transfersIn(state.transfers ?? [], accounts, ym, ctx)) {
    if (payFree && x.fromAccountId === payAcc) {
      toPayOut({ kind: 'transfer', id: x.id, name: x.name, amount: x.amount, date: at.date })
      continue
    }
    const by = carriers.get(x.fromAccountId)
    if (!by || backOut(x.toAccountId)) continue
    const o = of(by)
    o.own += x.amount
    o.items.push({ kind: 'transfer', id: x.id, name: x.name, amount: x.amount, date: at.date })
  }

  // the cards: their bills this month, and the spendings and refills a carrier sends
  const bills: CardBill[] = []
  for (const card of cards) {
    if (!has(card.accountId)) continue
    const items: BillItem[] = []
    const date = cardBillIn(card, ym, state.settings, ctx)
    for (const o of spend.items) {
      if (o.from !== 'remainder' || o.spending.cardId !== card.id || o.accountId !== card.accountId)
        continue
      items.push({
        kind: o.kind === 'refill' ? 'refill' : 'spend',
        id: o.spending.id,
        name: o.spending.name,
        amount: o.amount,
        date: o.round.date,
      })
    }
    for (const sub of state.subscriptions) {
      if (sub.cardId !== card.id) continue
      for (const charged of chargeOn(sub, addMonths(first, -4), dayPlus(last, SHIFT_LIMIT + 31))) {
        const bill = cardBillDate(charged, card, state.settings, ctx.off)
        if (roundYm(CARD_BILL, { date: bill }, ctx) !== ym) continue
        const amount = chargeKrw(planOn(sub, state.planChanges, charged), s)
        const actual = subActual(sub, charged)
        if (amount)
          items.push({
            kind: 'sub',
            id: sub.id,
            name: sub.name,
            amount,
            date: charged,
            ...(actual !== undefined ? { actual } : {}),
          })
      }
    }
    const sum = (k: BillItem['kind']) =>
      items.filter((i) => i.kind === k).reduce((a, i) => a + i.amount, 0)
    const bill: CardBill = {
      cardId: card.id,
      accountId: card.accountId,
      date,
      subs: sum('sub'),
      spend: sum('spend'),
      refill: sum('refill'),
      items,
    }
    if (!bill.subs && !bill.spend && !bill.refill) continue
    const by = carriers.get(card.accountId)
    // S-31: the subscriptions on a card the pay account pays come off the left over, each charge as billed
    // spec 020 Q-7: what was really charged comes off the left over (no transfer fills the pay account)
    if (payFree && card.accountId === payAcc) {
      for (const i of items) {
        if (i.kind !== 'sub') continue
        if (i.actual !== undefined) i.offPay = true
        toPayOut({
          kind: 'sub',
          id: i.id,
          name: i.name,
          amount: i.actual ?? i.amount,
          date: i.date,
          cardId: card.id,
          ...(i.actual !== undefined ? { expected: i.amount } : {}),
        })
      }
    }
    if (bill.subs && !(payFree && card.accountId === payAcc) && (by ?? subsHome))
      bill.subsBy = by ?? subsHome
    if (by) {
      bill.carrier = by
      const money = bill.spend + bill.refill
      if (money) {
        const o = of(by)
        o.card += money
        o.items.push({ kind: 'card', id: card.id, name: card.name, amount: money, date })
      }
    }
    bills.push(bill)
  }

  // the subscriptions paid straight from an account (or not said: the subscriptions target's account), for the map
  const direct = new Map<string, SubsOut>()
  for (const sub of state.subscriptions) {
    if (sub.cardId) continue
    const inCard = has(sub.accountId) ? undefined : viaCard('subscription', sub.id)
    const acc = has(sub.accountId)
      ? sub.accountId
      : inCard !== undefined
        ? inCard || null
        : has(subsAcc)
          ? subsAcc
          : null
    // S-31: paid straight from the pay account: off the left over, each charge on its date; drawn from the pay card (also
    // one with no way of paying said in an outgo card of the pay account or of an income card, S-35)
    const fromPay =
      (payFree && acc === payAcc && (has(sub.accountId) || inCard !== undefined)) || inCard === ''
    const by = fromPay ? undefined : ((acc ? carriers.get(acc) : undefined) ?? subsHome)
    if (!by && !fromPay) continue
    for (const charged of chargeOn(sub, first, last)) {
      const amount = chargeKrw(planOn(sub, state.planChanges, charged), s)
      if (!amount) continue
      const actual = subActual(sub, charged)
      // spec 020 Q-7: paid straight from the pay account, what was really charged is off the left over
      if (fromPay)
        toPayOut({
          kind: 'sub',
          id: sub.id,
          name: sub.name,
          amount: actual ?? amount,
          date: charged,
          ...(actual !== undefined ? { expected: amount } : {}),
        })
      const key = acc ?? ''
      const out = direct.get(key) ?? {
        accountId: acc,
        ...(by ? { carrier: by } : {}),
        amount: 0,
        date: charged,
        items: [],
      }
      out.amount += amount
      if (charged < out.date) out.date = charged
      out.items.push({
        kind: 'sub',
        id: sub.id,
        name: sub.name,
        amount,
        date: charged,
        ...(actual !== undefined ? { actual } : {}),
        ...(actual !== undefined && fromPay ? { offPay: true as const } : {}),
      })
      direct.set(key, out)
    }
  }
  // the regular transfers into a carried account from another account that month pay that much of what leaves it
  // (review rc2-r6 F-1: the pay account funded it twice — once with the sending target, once with the receiving one; a
  // transfer back and forth cost the left over both ways): an account's 나가는 만큼 = what leaves it − what comes into
  // it that way, never below 0 — off its own part first, then off its card money (`cover`). A transfer out of the pay
  // account that no target sends is not counted: the distribution does not take it off the left over either.
  for (const { transfer: x, at } of transfersIn(state.transfers ?? [], accounts, ym, ctx)) {
    const by = carriers.get(x.toAccountId)
    // a transfer out of the pay account is off the left over now (S-31), so it pays that much of what leaves the account
    // it goes to, as any other transfer in (up to S-31 it came off nothing and paid nothing)
    if (!by || x.fromAccountId === x.toAccountId) continue
    const o = of(by)
    const fromOwn = Math.min(Math.max(0, o.own), x.amount)
    const cover = Math.min(Math.max(0, o.card), x.amount - fromOwn)
    o.own -= fromOwn
    o.card -= cover
    if (cover) o.cover = (o.cover ?? 0) + cover
    o.items.push({
      kind: 'transferIn',
      id: x.id,
      name: x.name,
      amount: -(fromOwn + cover),
      date: at.date,
    })
  }
  for (const o of Object.values(byTarget))
    o.items = o.items.filter((i) => Math.round(i.amount) !== 0)
  payOut.items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { carriers, byTarget, cards: bills, subs: [...direct.values()], payOut }
}
