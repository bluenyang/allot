import { dayIn, dayOn, ymOfDate, type MonthCtx } from '../calendar/month-context.ts'
import type { Account, AllocationTarget } from '../data/types.ts'
import { groupOf, itemSent } from '../distribution/groups.ts'
import { outgoPlan } from '../distribution/outgo-plan.ts'
import { sendsToLinked } from '../distribution/targets.ts'
import type { OutgoPlan } from '../distribution/types.ts'
import { monthMoney } from '../money/month.ts'
import type { AccountState, MonthState, Move } from '../money/state.ts'
import { bufferBill } from '../spending/buffer.ts'
import { outgoOf, spendingIn } from '../spending/outgo.ts'
import { subCharges } from '../subscriptions/charges.ts'
import { transfersIn } from './transfers.ts'

/**
 * The movements of account `acc` in month `ym`: transfers in on the transfer day, refills in, card bills out (S-6, S-8, S-13).
 * The month is the one of the basis `ctx` (spec 018 S-3): its transfers are dated on the transfer day inside its period,
 * and the dated movements (bills, rounds) are the ones whose date its period holds.
 * The rounds are the ones of the month's outgoing list (`outgoOf`, spec 018 S-6), so the projection moves the same money
 * the left over and the allocation table count:
 * - a paying account gets, on the month's transfer day, what the month counts of its cards' rounds (`payouts[].card`),
 *   and each round leaves it on its own date — the account that takes the remainder too;
 * - a buffer refill comes in on its date; the buffer use's bill leaves on the card's bill date;
 * - a round paid from the subscription account leaves the account linked to the subscriptions target on its date (the
 *   month's transfer already carries it);
 * - a subscription that says how it is paid leaves with each of its charges (`subCharges`, spec 018 S-9).
 */
export function movesIn(
  acc: Account,
  st: AccountState,
  ym: string,
  off: ReadonlySet<string>,
  ctx: MonthCtx,
): Move[] {
  const s = st.settings
  const moves: Move[] = []
  const transfer = dayIn(ym, s.transferDay, 'transfer', ctx).date
  const here = (date: string) => ymOfDate(date, ctx) === ym
  // The account the salary comes into (spec 019 S-10): the salary in, the distribution out (`payMoves`); what the
  // distribution would send it is the salary itself, so nothing of that comes in again.
  const isPay = !!s.payAccountId && s.payAccountId === acc.id
  if (isPay) {
    moves.push(...payMoves(acc, st, ym, ctx, transfer, here))
  } else {
    // a Savings / Investment item gets its item amount, and — like any account — what the targets linked to it send
    // (spec 019 S-37: the menus' totals became one 고정 target per item account; up to W-20 such an account read only
    // its item amount here, while the pay account sent the target's money all the same)
    const sent = groupOf(acc) ? itemSent(acc, st, ym) : 0
    if (sent) moves.push({ date: transfer, amount: sent })
    const dist = monthMoney(st, ym, { ctx }).dist
    for (const r of dist.rows) {
      const t = st.targets.find((x) => x.id === r.key)
      // the card part a target carries (spec 019 S-23) comes in below with the card money, as when no target carries it
      const own = r.amount - (r.along?.card ?? 0)
      if (t?.accountId === acc.id && sendsToLinked(t) && r.amount > 0 && own > 0)
        moves.push({ date: transfer, amount: own })
    }
  }
  // An account that takes the remainder is a paying account like any other (spec 018 S-6 as changed on 2026-11-27,
  // review 3 F-1): the remainder it gets is what is left after the month's spendings, so the money for its cards' bills
  // comes in beside it on the transfer day and each bill leaves on its own date. (Up to rc.1's first cut the bills
  // neither came in nor went out; with S-5 a bill counts in an earlier month than the one that holds its date, so a
  // balance record between that month's transfer and the bill then lost the bill.)
  let cardIn = 0
  // the card money a regular transfer into this account pays (review rc2-r6 F-1) does not come from the pay account
  if (!isPay && !groupOf(acc))
    cardIn -= coverInto(monthPlan(st, ym, ctx), st.targets, (id) => id === acc.id)
  for (const o of outgoOf(st, ctx)) {
    if (o.accountId !== acc.id) continue
    const dated = here(o.round.date)
    if (o.kind === 'refill') {
      if (dated && !isPay) moves.push({ date: o.round.date, amount: o.amount })
    } else if (o.from === 'subs') {
      // the transfer carried the round's amount; what was really paid leaves (spec 020 D-3)
      if (dated) moves.push({ date: o.round.date, amount: -(o.actual ?? o.amount) })
    } else {
      // what the month counts comes in with its transfer (a card bill: the month of the pay date before it); the round leaves on its date
      if (o.ym === ym) cardIn += o.amount
      const bill = o.kind === 'card' ? o.spending.cardId : null
      if (dated) moves.push({ date: o.round.date, amount: -o.amount, ...(bill ? { bill } : {}) })
    }
  }
  if (cardIn > 0 && !isPay) moves.push({ date: transfer, amount: cardIn, through: true })
  // a buffer use: the bill leaves the account's buffer on the card's bill date (its refills are the rounds above)
  for (const sp of st.spendings ?? []) {
    if (sp.how !== 'buffer' || !sp.cardId) continue
    const card = st.cards.find((c) => c.id === sp.cardId)
    if (card?.accountId !== acc.id) continue
    const bill = bufferBill(sp, card, s, off)!
    if (here(bill.date)) moves.push({ date: bill.date, amount: -bill.amount, bill: card.id })
  }
  moves.push(...subCharges(acc, st, ym, off, ctx))
  // a regular transfer between two accounts (spec 019 S-8): out of the one it leaves, into the other, on its date
  for (const { transfer: x, at } of transfersIn(st.transfers ?? [], st.accounts, ym, ctx)) {
    if (x.fromAccountId === acc.id) moves.push({ date: at.date, amount: -x.amount })
    if (x.toAccountId === acc.id) moves.push({ date: at.date, amount: x.amount })
  }
  return moves
}

/** What leaves each account in month `ym` and who sends it (`outgoPlan`), with the month's spendings worked out here. */
export const monthPlan = (state: MonthState, ym: string, ctx: MonthCtx) =>
  outgoPlan(state, ym, ctx, spendingIn(state.spendings ?? [], ym, ctx, state))

/**
 * The card money that regular transfers into accounts pay that month (review rc2-r6 F-1, `TargetOutgo.cover`), summed
 * over the 나가는 만큼 targets linked to an account `which` picks. Read from the plan, not from the distribution's rows: a
 * target the transfers pay in full gets 0 and has no row (review rc2-r6f F-1).
 */
export function coverInto(
  plan: Pick<OutgoPlan, 'byTarget'>,
  targets: readonly Pick<AllocationTarget, 'id' | 'accountId'>[],
  which: (accountId: string | null | undefined) => boolean,
): number {
  return targets.reduce(
    (sum, t) => sum + (which(t.accountId) ? (plan.byTarget[t.id]?.cover ?? 0) : 0),
    0,
  )
}

/**
 * The salary's movements of the account it comes into (spec 019 S-10), in month `ym`:
 * - in on the pay day: the salary the month counts (what was received for it, else the net pay; `incomeAt`'s salary
 *   line); every other income the month counts (regular ones on their day — a yearly one on its date — and the money
 *   that came in once on its date, each what was received, else expected) comes in here on its date, so what comes in
 *   is the `income.total` the distribution splits (review rc2-r2 F-1; an income's `accountId` is still shown only);
 * - out on the transfer day: what the distribution sends to the other accounts — the positive amounts of the targets
 *   linked to another account, what the Savings and Investment items that are other accounts get (`itemSent`), and the
 *   money for the card bills of other paying accounts that the month counts; the shares of targets linked to this
 *   account or to none stay in it (S-10 "그 통장에 연결된 대상 몫은 빼지 않음");
 * - out on their own dates: the refills of other paying accounts (they come in there on that date) and the rounds paid
 *   from the salary (a spending paid with `payBy` salary; A-4).
 * Its own card bills and subscription charges leave it as they leave any account (`movesIn`).
 */
function payMoves(
  acc: Account,
  st: AccountState,
  ym: string,
  ctx: MonthCtx,
  transfer: string,
  here: (date: string) => boolean,
): Move[] {
  const moves: Move[] = []
  const { dist, income } = monthMoney(st, ym, { ctx })
  const plan = monthPlan(st, ym, ctx)
  const salary = income.rows.find((r) => r.key === 'salary')?.used ?? 0
  if (salary) moves.push({ date: dayIn(ym, st.settings.payDay, 'pay', ctx).date, amount: salary })
  // every other income the distribution splits comes in here too, on its own date (review rc2-r2 F-1): what goes out is
  // the distribution of `income.total`, so what comes in is that total — else the account pays out money it never got
  for (const r of income.rows) {
    if (r.key === 'salary' || !r.used) continue
    moves.push({ date: r.date ?? dayOn(ym, r.day, 'none', ctx).date, amount: r.used })
  }
  for (const x of income.extras) if (x.amount) moves.push({ date: x.date, amount: x.amount })
  const elsewhere = (id: string | null | undefined) =>
    !!id && id !== acc.id && st.accounts.some((a) => a.id === id)
  let out = 0
  for (const r of dist.rows) {
    const t = st.targets.find((x) => x.id === r.key)
    // the card part a target carries (spec 019 S-23) is the card money counted below
    if (t && sendsToLinked(t) && r.amount > 0 && elsewhere(t.accountId))
      out += Math.max(0, r.amount - (r.along?.card ?? 0))
  }
  // the card money of another account that a transfer into it pays (review rc2-r6 F-1) is not sent from here
  out -= coverInto(plan, st.targets, elsewhere)
  for (const a of st.accounts) if (groupOf(a) && a.id !== acc.id) out += itemSent(a, st, ym)
  for (const o of outgoOf(st, ctx)) {
    if (o.from !== 'remainder') continue
    if (o.kind === 'direct') {
      if (here(o.round.date)) moves.push({ date: o.round.date, amount: -o.amount })
      continue
    }
    if (!elsewhere(o.accountId)) continue
    if (o.kind === 'refill') {
      if (here(o.round.date)) moves.push({ date: o.round.date, amount: -o.amount })
    } else if (o.ym === ym) out += o.amount
  }
  if (out) moves.push({ date: transfer, amount: -out })
  return moves
}
