// moneyFlow, step 0: the shared state of a build (spec 021). Moved verbatim out of `moneyFlow`.
import { ctxOf, dayIn, periodOf, type MonthCtx } from '../calendar/month-context.ts'
import { outgoPlan } from '../distribution/outgo-plan.ts'
import { monthMoney } from '../money/month.ts'
import type { MonthState } from '../money/state.ts'
import { priced } from '../subscriptions/fx.ts'
import { accountKinds } from './account-kinds.ts'
import type { MfAccount, MfLine, MfLink } from './money-flow-types.ts'

const ac = (id: string | null | undefined) => `ac:${id ?? ''}`

/** The shared state of one `moneyFlow` build: the month's money, the account cards and their ribbons. */
export function startBuild(
  state: MonthState,
  ym: string,
  opt: { pay?: number; ctx?: MonthCtx } = {},
) {
  const ctx = opt.ctx ?? ctxOf(state)
  const money = monthMoney(state, ym, { ctx, ...(opt.pay === undefined ? {} : { pay: opt.pay }) })
  const { dist, income, spend } = money
  const plan = outgoPlan(state, ym, ctx, spend)
  const accounts = state.accounts ?? []
  const has = (id: string | null | undefined): id is string =>
    !!id && accounts.some((a) => a.id === id)
  const payId = has(state.settings.payAccountId) ? state.settings.payAccountId : null
  const pay = ac(payId)
  const onPay = (id: string | null | undefined) => !id || id === payId
  const period = periodOf(ym, ctx)
  const transferDate = dayIn(ym, state.settings.transferDay, 'transfer', ctx).date
  const kinds = accountKinds(state)

  // ---------- account cards ----------
  const cards = new Map<string, MfAccount>()
  const card = (accountId: string | null): MfAccount => {
    const id = accountId === payId ? pay : ac(accountId)
    let c = cards.get(id)
    if (!c)
      cards.set(
        id,
        (c = {
          id,
          accountId: id === pay ? payId : accountId,
          pay: id === pay,
          kind: id === pay ? 'pay' : (kinds[accountId ?? ''] ?? 'other'),
          in: [],
          out: [],
          inSum: 0,
          outSum: 0,
          left: 0,
          deposits: [],
        }),
      )
    return c
  }
  card(payId)
  const links: MfLink[] = []
  /** money from one account card to another (both lines, the ribbon) */
  const move = (from: string, to: string, line: Omit<MfLine, 'peer'>) => {
    if (!line.amount) return
    cards.get(from)!.out.push({ ...line, peer: to })
    cards.get(to)!.in.push({ ...line, peer: from })
    if (line.amount > 0) links.push({ from, to, amount: line.amount, kind: line.kind })
  }

  const rowOf = (id: string) => dist.rows.find((r) => r.key === id)?.amount ?? 0
  const s = priced(state.settings, state.currencies)
  return {
    state,
    ym,
    opt,
    ctx,
    money,
    dist,
    income,
    spend,
    plan,
    accounts,
    has,
    payId,
    pay,
    onPay,
    period,
    transferDate,
    cards,
    card,
    links,
    move,
    s,
    rowOf,
  }
}

export type MfBuild = ReturnType<typeof startBuild>
