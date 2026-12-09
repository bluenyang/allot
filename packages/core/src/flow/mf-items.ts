// moneyFlow, step 5 (R-3): the subscriptions on other accounts, the living items and the user's cards. Moved verbatim.
import { parseDate, ymd } from '../calendar/dates.ts'
import { livingAt } from '../distribution/groups.ts'
import { outgoSourceOf } from '../distribution/outgo-source.ts'
import { chargeKrw } from '../subscriptions/fx.ts'
import { paymentDates } from '../subscriptions/payments.ts'
import { planOn } from '../subscriptions/plans.ts'
import type { MfBoxes } from './mf-boxes.ts'
import type { MfBuild } from './mf-build.ts'

/** Puts the remaining items into the outgo boxes and lists the boxes on their account cards. */
export function fillItems(bld: MfBuild, bx: MfBoxes) {
  const { state, ym, has, payId, onPay, period, transferDate, cards, links, s } = bld
  const { outgo, outgoById, placed, userCards, sourceOf, userBox, placeLoose } = bx
  const subsAcc =
    state.targets.find((t) => t.kind === 'subscriptions' && has(t.accountId))?.accountId ?? null
  // the subscriptions paid straight from an account other than the pay account, each charge on its date
  const first = parseDate(period.start)
  const last = parseDate(period.end)
  for (const sub of state.subscriptions) {
    if (sub.cardId) continue
    const src = has(sub.accountId) ? undefined : outgoSourceOf(state, 'subscription', sub.id)
    const acc = has(sub.accountId) ? sub.accountId : src !== undefined ? src || payId : subsAcc
    if (!acc || onPay(acc)) continue
    for (const d of paymentDates(sub, state.planChanges, first, last)) {
      const date = ymd(d)
      const amount = chargeKrw(planOn(sub, state.planChanges, date), s)
      if (amount)
        placeLoose('subs', 'subscription', acc, {
          type: 'subscription',
          id: sub.id,
          name: sub.name,
          amount,
          date,
        })
    }
  }
  // the living items: in the user's card that holds them, else with the living target's account
  const living = state.livingItems ? livingAt(state.livingItems, state.phases, ym).rows : []
  const livingAcc = state.targets.find((t) => t.kind === 'living')?.accountId ?? null
  for (const r of living) {
    if (!r.amount || placed.has(`living:${r.item.id}`)) continue
    const c = userCards.find((x) => x.items.some((i) => i.type === 'living' && i.id === r.item.id))
    const acc = c ? sourceOf(c) : has(livingAcc) ? livingAcc : null
    if (!acc || onPay(acc)) continue // on the pay account only what `payOut` counts (above)
    placeLoose('living', 'living', acc, {
      type: 'living',
      id: r.item.id,
      name: r.item.name,
      amount: r.amount,
      date: transferDate,
    })
  }
  // the user's cards: each one shown (also empty), and the items it holds that are counted in another card
  for (const c of userCards) {
    const o = userBox(c)
    if (!o.date) o.date = transferDate
    for (const i of c.items) {
      const k = `${i.type}:${i.id}`
      const where =
        i.type === 'card'
          ? outgoById.has(`bill:${i.id}`)
            ? new Set([`bill:${i.id}`])
            : undefined
          : placed.get(k)
      for (const w of where ?? []) {
        if (w === o.id) continue
        const amount =
          i.type === 'card'
            ? outgoById.get(w)!.amount
            : outgoById
                .get(w)!
                .items.filter((x) => x.id === i.id)
                .reduce((a, x) => a + x.amount, 0)
        o.moved.push({ type: i.type, id: i.id, where: w, amount })
      }
    }
  }
  for (const o of outgo) {
    if (!o.date) o.date = transferDate
    o.items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    cards
      .get(o.account)!
      .out.push({ key: o.id, kind: 'outgo', amount: o.amount, peer: o.id, date: o.date })
    if (o.amount > 0) links.push({ from: o.account, to: o.id, amount: o.amount, kind: 'outgo' })
  }
}
