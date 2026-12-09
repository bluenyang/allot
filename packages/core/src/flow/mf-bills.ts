import type { MfBoxes } from './mf-boxes.ts'
import type { MfBuild } from './mf-build.ts'
// moneyFlow, step 4 (R-3): the credit cards' bills, the pay account's own outgo and the spendings. Moved verbatim.
import type { MfItem } from './money-flow-types.ts'

/** Puts the card bills, the pay account's items and the spendings into the outgo boxes. */
export function fillBills(bld: MfBuild, bx: MfBoxes) {
  const { spend, plan, has, payId, onPay } = bld
  const { placed, userCard, put, userBox, ownBox, billBox, placeLoose } = bx
  // the credit cards' bills, each on its paying account on its billing day (R-3); on the pay account a charge counts
  // what was really charged (spec 020 Q-7: the left over pays it)
  for (const b of plan.cards) {
    const o = billBox(b.cardId, b.accountId, b.date)
    o.date = b.date
    for (const i of b.items) {
      const amount =
        onPay(b.accountId) && i.kind === 'sub' && i.actual !== undefined ? i.actual : i.amount
      const it: MfItem = {
        type: i.kind === 'sub' ? 'subscription' : i.kind === 'refill' ? 'refill' : 'spending',
        id: i.id,
        name: i.name,
        amount,
        date: i.date,
        ...(i.actual !== undefined ? { actual: i.actual } : {}),
      }
      o.items.push(it)
      o.amount += amount
      const k = `${i.kind === 'sub' ? 'subscription' : 'spending'}:${i.id}`
      placed.set(k, (placed.get(k) ?? new Set()).add(o.id))
    }
    o.date = b.date
  }
  // the pay account: what leaves it and no target sends (S-31) — its own subscriptions and the living items of its outgo
  // cards — as `payOut` counts them, and the spendings paid from it or with a card that has no paying account
  for (const i of plan.payOut.items) {
    if (i.kind === 'transfer' || i.cardId) continue
    if (i.kind === 'sub')
      placeLoose('subs', 'subscription', payId, {
        type: 'subscription',
        id: i.id,
        name: i.name,
        amount: i.amount,
        date: i.date,
        ...(i.expected !== undefined ? { actual: i.amount } : {}),
      })
    else
      put(
        userCard('living', i.id, payId)
          ? userBox(userCard('living', i.id, payId)!)
          : ownBox('living', payId),
        { type: 'living', id: i.id, name: i.name, amount: i.amount, date: i.date },
        { type: 'living', id: i.id },
      )
  }
  for (const o of spend.items) {
    const it: MfItem = {
      type: o.kind === 'refill' ? 'refill' : 'spending',
      id: o.spending.id,
      name: o.spending.name,
      amount: o.amount,
      date: o.round.date,
    }
    if (o.from === 'remainder') {
      if (o.kind === 'direct') placeLoose('spend', 'spending', payId, it)
      else if (!has(o.accountId)) placeLoose('spend', 'spending', payId, { ...it, noAccount: true })
      // a card round on an account: in that card's bill (above)
      continue
    }
    // paid from the subscription account (the subscriptions' transfer carries it)
    if (o.accountId && !onPay(o.accountId)) placeLoose('spend', 'spending', o.accountId, it)
  }
}
