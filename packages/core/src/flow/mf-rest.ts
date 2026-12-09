// moneyFlow, step 6: the card money, the regular transfers and the left over. Moved verbatim out of `moneyFlow`.
import { transfersIn } from '../accounts/transfers.ts'
import type { MfBuild } from './mf-build.ts'

/** The money that moves between account cards besides the targets; the left over's account. */
export function addRest(bld: MfBuild) {
  const {
    state,
    ym,
    ctx,
    dist,
    spend,
    plan,
    accounts,
    has,
    payId,
    pay,
    onPay,
    transferDate,
    cards,
    card,
    links,
    move,
  } = bld
  // ---------- the card money of an account nobody carries: from the pay account ----------
  const cardMoney = new Map<string, number>()
  for (const o of spend.items) {
    if (
      o.from !== 'remainder' ||
      o.kind === 'direct' ||
      !has(o.accountId) ||
      onPay(o.accountId) ||
      plan.carriers.has(o.accountId)
    )
      continue
    cardMoney.set(o.accountId, (cardMoney.get(o.accountId) ?? 0) + o.amount)
  }
  for (const [id, amount] of cardMoney)
    move(pay, card(id).id, { key: `card:${id}`, kind: 'card', amount, date: transferDate })

  // ---------- the regular transfers ----------
  for (const { transfer: x, at } of transfersIn(state.transfers ?? [], accounts, ym, ctx)) {
    const from = card(onPay(x.fromAccountId) ? payId : x.fromAccountId).id
    const to = card(onPay(x.toAccountId) ? payId : x.toAccountId).id
    if (from === to) continue
    move(from, to, {
      key: `x:${x.id}`,
      kind: 'transfer',
      amount: x.amount,
      transferId: x.id,
      date: at.date,
      ...(to === pay ? { apart: true as const } : {}),
    })
  }
  // a transfer into the pay account is the pay account's money, not the month's income (its left is 여유)
  for (const l of cards.get(pay)!.in) if (l.kind === 'transfer') l.apart = true

  // ---------- the left over ----------
  const rt = dist.remainderTarget
  const restTo = rt && has(rt.accountId) && !onPay(rt.accountId) ? card(rt.accountId).id : null
  if (restTo) {
    const amount = Math.max(0, dist.remainder)
    // the line stays also at ₩0 (left over 0 or short): the account's card stays on the map and the 여유 전부 target can
    // still be opened from its box (spec 019 S-32, kept by spec 021); the ribbon is drawn only for money that moves
    cards.get(restTo)!.in.push({
      key: 'rest',
      kind: 'rest',
      amount,
      peer: pay,
      targetId: rt!.id,
      date: transferDate,
    })
    if (amount) links.push({ from: pay, to: restTo, amount, kind: 'rest' })
  }
  return { restTo, rt }
}
