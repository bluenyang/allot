// 자금 흐름 (spec 021 R-1 … R-5): the month's money as three kinds of cards — income cards, account cards and outgo cards
// — built from the calculation that already decides every won (`monthMoney`, `outgoPlan`, `groupAt`, `transfersIn`).
// Nothing here changes an amount: the targets send what the distribution says, the left over is the distribution's
// remainder, and the balance projection is untouched. What is new is only how the month is laid out:
//   - R-1 an income card per income of the month (received, else expected), into its account (the salary into the
//     account the salary comes into). An income whose account is another one goes on from there to the pay account,
//     where every income is split (the money rule since spec 019 S-10) — said as a line, never hidden.
//   - R-2 an account card per account money comes into or leaves; in − out = left (the pay account's left is 여유).
//     Its kind (생활·구독·저축·투자·기타) is the label of the targets that send to it (`accountKinds`).
//   - R-3 outgo cards: every outgo item is in exactly one. A credit card's items are in that card's bill card, on the
//     paying account, dated the billing day; an item the user put in another outgo card is listed there as moved
//     ("in ○○'s bill"), never as ₩0. Items in no user card go in a card of their own kind on their account.
//   - R-4 나가는 만큼: per target, the outgo cards of its account, the transfers, the currency margin and the round-up,
//     each a line, adding up to what the target sends.
// Pure: no store, no clock, no words (the screens name things). The server imports it (src/lib/ stays pure).
import type { MonthCtx } from '../calendar/month-context.ts'
import type { MonthState } from '../money/state.ts'
import { fillBills } from './mf-bills.ts'
import { makeBoxes } from './mf-boxes.ts'
import { startBuild } from './mf-build.ts'
import { addIncomes } from './mf-incomes.ts'
import { fillItems } from './mf-items.ts'
import { addNeeded } from './mf-needed.ts'
import { addRest } from './mf-rest.ts'
import { sendTargets } from './mf-targets.ts'
import type { MfAccount, MoneyFlow } from './money-flow-types.ts'

/** The month's money as income, account and outgo cards (spec 021). `pay`: a take-home tried on the screen (never saved). */
export function moneyFlow(
  state: MonthState,
  ym: string,
  opt: { pay?: number; ctx?: MonthCtx } = {},
): MoneyFlow {
  const bld = startBuild(state, ym, opt)
  const { accounts, cards, card, dist, spend, income, money, plan, payId, pay, period } = bld
  const { transferDate, links, has } = bld
  const incomes = addIncomes(bld)
  sendTargets(bld)
  const bx = makeBoxes(bld)
  const { outgo } = bx
  fillBills(bld, bx)
  fillItems(bld, bx)
  const { restTo, rt } = addRest(bld)
  const needed = addNeeded(bld, bx)

  // ---------- 예적금 cards (spec 019 S-36): they name an account; the account is a card of its own ----------
  for (const c of state.outgoCards ?? [])
    if (c.kind === 'deposit' && has(c.depositAccountId))
      card(c.depositAccountId).deposits.push(c.id)

  // ---------- sums ----------
  for (const c of cards.values()) {
    c.inSum = c.in.filter((l) => !l.apart).reduce((a, l) => a + l.amount, 0)
    c.outSum = c.out.reduce((a, l) => a + l.amount, 0)
    c.left = c.inSum - c.outSum
  }
  const order = (c: MfAccount) => (c.pay ? -1 : accounts.findIndex((a) => a.id === c.accountId))
  const list = [...cards.values()].sort((a, b) => order(a) - order(b))
  const sent =
    dist.rows.filter((r) => r.kind !== 'remainder').reduce((a, r) => a + r.amount, 0) +
    (dist.payOutSent ?? 0)
  const spent =
    spend.remainder - (dist.alongCard ?? 0) + (dist.payOut ?? 0) - (dist.payOutSent ?? 0)
  const inTotal = opt.pay ?? income.total
  return {
    ym,
    payAccountId: payId,
    pay,
    incomes,
    accounts: list,
    outgo,
    needed,
    links,
    rest: { amount: dist.remainder, to: restTo, targetId: rt?.id ?? null },
    totals: { in: inTotal, sent, spend: spent, rest: dist.remainder },
    money,
    plan,
    period: { start: period.start, end: period.end },
    transferDate,
  }
}
