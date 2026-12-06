// moneyFlow, step 1 (R-1): the income cards. Moved verbatim out of `moneyFlow`.
import { dayIn, dayOn } from '../calendar/month-context.ts'
import type { MfBuild } from './mf-build.ts'
import type { MfIncome } from './money-flow-types.ts'

/** The income cards of the month, each into its account. */
export function addIncomes(bld: MfBuild) {
  const { state, ym, opt, ctx, income, has, payId, pay, cards, card, links, move } = bld
  // ---------- R-1 income cards ----------
  const incomes: MfIncome[] = []
  for (const r of income.rows) {
    if (r.key !== 'salary' && !r.used) continue
    const item = (state.incomes ?? []).find((i) => i.id === r.key)
    const to =
      r.key === 'salary' || !has(item?.accountId) || item!.accountId === payId
        ? pay
        : card(item!.accountId!).id
    const date =
      r.key === 'salary'
        ? dayIn(ym, state.settings.payDay, 'pay', ctx).date
        : (r.date ?? dayOn(ym, r.day, 'none', ctx).date)
    incomes.push({
      id: `in:${r.key}`,
      key: r.key,
      name: r.name,
      amount: r.used,
      expected: r.expected,
      received: r.received,
      date,
      to,
      extra: false,
    })
  }
  for (const x of income.extras) {
    if (x.amount)
      incomes.push({
        id: `in:x:${x.id}`,
        key: `x:${x.id}`,
        name: x.name,
        amount: x.amount,
        expected: null,
        received: x.amount,
        date: x.date,
        to: pay,
        extra: true,
      })
  }
  for (const i of incomes) {
    const c = cards.get(i.to)!
    c.in.push({
      key: i.id,
      kind: 'income',
      amount: i.amount,
      peer: i.id,
      date: i.date,
      incomeKey: i.key,
    })
    if (i.amount > 0) links.push({ from: i.id, to: i.to, amount: i.amount, kind: 'income' })
    // every income is split in the pay account (spec 019 S-10): one that comes into another account goes on to it
    if (i.to !== pay)
      move(i.to, pay, {
        key: `pool:${i.key}`,
        kind: 'pool',
        amount: i.amount,
        date: i.date,
        incomeKey: i.key,
      })
  }
  if (opt.pay !== undefined && opt.pay !== income.total)
    cards.get(pay)!.in.push({ key: 'try', kind: 'try', amount: opt.pay - income.total })
  return incomes
}
