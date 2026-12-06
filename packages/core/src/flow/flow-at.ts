import { transfersIn } from '../accounts/transfers.ts'
import { actualDiffs } from '../actuals/month-actuals.ts'
import { addYm } from '../calendar/dates.ts'
import { ctxOf, dayIn, periodOf, type MonthCtx } from '../calendar/month-context.ts'
import type { Account } from '../data/types.ts'
import { outgoPlan } from '../distribution/outgo-plan.ts'
import { modeOf, needsAccount } from '../distribution/targets.ts'
import { monthMoney } from '../money/month.ts'
import type { MonthState } from '../money/state.ts'
import { flowMap } from './flow-map.ts'
import { outgoCardsAt } from './outgo-cards.ts'
import { barKeyOf, targetTone, type BarParts, type FlowTone } from './tones.ts'
import type { Flow, FlowLink, FlowNode } from './types.ts'

/**
 * The money flow of month `ym` (spec 019 S-11, S-14, S-27, V-3): made only from `monthMoney` (the distribution, the
 * month's spendings and incomes, what leaves each account — `outgoPlan`) and the month's regular transfers — the screen
 * works nothing out itself. Column 0 is the pay account with what comes in; column 1 every target in the user's order (a
 * target with nothing this month too, so each stays reachable; the remainder target last of them, with the remainder —
 * negative when short, then its ribbon is empty); column 2 what leaves the accounts — each card's bill, the subscriptions
 * paid from an account, each regular transfer of the month that leaves an account of column 0 or 1 — after the node it
 * leaves, by date. Every date is the data's (S-28). `pay` is a take-home tried on the screen (never saved).
 * Totals: in = sent + spend + rest, and rest is the distribution's remainder.
 */
export function flowAt(
  state: MonthState & { accounts?: Account[] },
  ym: string,
  opt: { pay?: number; ctx?: MonthCtx } = {},
): Flow {
  const ctx = opt.ctx ?? ctxOf(state)
  const { dist, income, spend } = monthMoney(state, ym, {
    ctx,
    ...(opt.pay === undefined ? {} : { pay: opt.pay }),
  })
  const plan = outgoPlan(state, ym, ctx, spend)
  const accounts = state.accounts ?? []
  const has = (id: string | null | undefined) => !!id && accounts.some((a) => a.id === id)
  const payAccountId = has(state.settings.payAccountId) ? state.settings.payAccountId! : null
  const pay = opt.pay ?? income.total
  const transferDate = dayIn(ym, state.settings.transferDay, 'transfer', ctx).date
  const payDate = dayIn(ym, state.settings.payDay, 'pay', ctx).date
  const amountOf = (id: string) => dist.rows.find((r) => r.key === id)?.amount ?? 0
  const nodes: FlowNode[] = [
    {
      id: 'pay',
      col: 0,
      kind: 'pay',
      amount: pay,
      tone: 'in',
      accountId: payAccountId,
      date: payDate,
    },
  ]
  const links: FlowLink[] = []
  const ordered = [
    ...state.targets.filter((t) => t.kind !== 'remainder'),
    ...state.targets.filter((t) => t.kind === 'remainder'),
  ]
  for (const t of ordered) {
    const amount = t.kind === 'remainder' ? dist.remainder : amountOf(t.id)
    const tone = targetTone(t, accounts)
    const wantsAccount = needsAccount(t)
    const kept = t.kind === 'fixed' && (!has(t.accountId) || t.accountId === payAccountId)
    const along = dist.rows.find((r) => r.key === t.id)?.along
    const outgo = plan.byTarget[t.id]
    nodes.push({
      id: `t:${t.id}`,
      col: 1,
      kind: 'target',
      amount,
      tone,
      targetId: t.id,
      name: t.name,
      targetKind: t.kind,
      accountId: has(t.accountId) ? t.accountId! : null,
      unlinked: wantsAccount && !has(t.accountId),
      date: transferDate,
      ...(t.kind === 'subscriptions' && spend.subs ? { addedSpend: spend.subs } : {}),
      ...(kept ? { kept: true as const } : {}),
      ...(along ? { along } : {}),
      ...(outgo && modeOf(t) === 'outgo' && amount !== 0 ? { outgo } : {}),
    })
    links.push({ from: 'pay', to: `t:${t.id}`, amount: Math.max(0, amount), tone })
  }
  // column 2, after the node it leaves: the target that sends what leaves the account (S-26), else a target that sends it
  // money this month (not the Savings / Investment totals, whose money goes to their items; never one with nothing this
  // month — rc2-11 item 3: a stopped ₩0 target is not what funds it), else the pay account, else the account itself
  const drawnTarget = (id: string | undefined) =>
    id ? nodes.find((x) => x.id === `t:${id}` && !x.kept) : undefined
  const own: FlowNode[] = []
  const ownOf = (accountId: string) => {
    let a = own.find((x) => x.accountId === accountId)
    if (!a)
      own.push(
        (a = { id: `ac:${accountId}`, col: 1, kind: 'account', amount: 0, tone: 'bal', accountId }),
      )
    return a.id
  }
  // `back`: a transfer to the pay account, which the carrier does not send (rc2-10 item 12) — review rc2-r6 F-4 (a)
  const sourceOf = (accountId: string, back = false) => {
    // S-30: what leaves the account the salary comes into leaves the money that came in (the pay card), never a target —
    // no money goes into the account it comes from
    if (accountId === payAccountId) return 'pay'
    const carrier = drawnTarget(plan.carriers.get(accountId))
    if (carrier && !back) return carrier.id
    const n = nodes.find(
      (x) =>
        x.kind === 'target' &&
        !x.kept &&
        x.id !== carrier?.id &&
        x.accountId === accountId &&
        x.targetKind !== 'saving' &&
        x.targetKind !== 'invest' &&
        x.amount > 0,
    )
    if (n) return n.id
    return has(accountId) ? ownOf(accountId) : null
  }
  const transfers = transfersIn(state.transfers ?? [], accounts, ym, ctx)
  const next: { node: FlowNode; from: string; amount?: number }[] = []
  // a card's bill (S-27): one card, on its bill date, from the target that sends its account's outgo; else from the pay
  // account (the card money is off the left over) — only its subscriptions with nobody to send them are not drawn
  for (const b of plan.cards) {
    const money = b.spend + b.refill
    // the card's spendings and refills nobody sends come from the pay account (off the left over); a card with only
    // subscriptions comes from whoever sends them; subscriptions nobody sends are not drawn
    // S-31: a card the pay account pays brings its subscriptions too (off the left over, nobody sends them)
    const amount = money + (b.subsBy || b.accountId === payAccountId ? b.subs : 0)
    // S-30: a card paid from the account the salary comes into is paid from the pay card, never from a target
    const from =
      b.accountId === payAccountId
        ? 'pay'
        : b.carrier
          ? (drawnTarget(b.carrier)?.id ?? 'pay')
          : money
            ? 'pay'
            : b.subsBy
              ? (drawnTarget(b.subsBy)?.id ?? 'pay')
              : null
    if (!from || !amount) continue
    next.push({
      from,
      node: {
        id: `cd:${b.cardId}`,
        col: 2,
        kind: 'card',
        amount,
        tone: 'spend',
        accountId: b.accountId,
        cardId: b.cardId,
        date: b.date,
        ...(b.carrier ? { carrier: b.carrier } : {}),
      },
    })
  }
  for (const x of plan.subs) {
    const by = drawnTarget(x.carrier)
    if (!x.amount) continue
    const dates = [...new Set(x.items.map((i) => i.date))].sort()
    next.push({
      from: by?.id ?? 'pay',
      node: {
        id: `sb:${x.accountId ?? ''}`,
        col: 2,
        kind: 'subs',
        amount: x.amount,
        tone: 'spend',
        accountId: x.accountId,
        date: x.date,
        dates,
        carrier: x.carrier,
      },
    })
  }
  for (const { transfer: x, at } of transfers) {
    const from = sourceOf(
      x.fromAccountId,
      !!payAccountId && x.toAccountId === payAccountId && !plan.carriers.has(payAccountId),
    )
    if (!from) continue
    const to = accounts.find((a) => a.id === x.toAccountId)
    const tone: FlowTone = to?.use === 'invest' ? 'invest' : to?.use === 'saving' ? 'saving' : 'out'
    next.push({
      from,
      node: {
        id: `tr:${x.id}`,
        col: 2,
        kind: 'transfer',
        amount: x.amount,
        tone,
        accountId: x.toAccountId,
        transferId: x.id,
        date: at.date,
      },
    })
  }
  // the ribbons out of a target never carry more than it gets (review rc2-r6 F-4): what leaves its account beyond that —
  // a yearly subscription's whole charge on a card while the target sends its twelfth, what a transfer into the account
  // pays (rc2-11b F-1) — leaves the account's own balance, so that part of the ribbon starts at the account itself. In
  // date order: the first of them come with the target.
  const byDate = (a: { node: FlowNode }, b: { node: FlowNode }) =>
    a.node.date! < b.node.date! ? -1 : a.node.date! > b.node.date! ? 1 : 0
  const left = new Map(
    nodes.filter((n) => n.kind === 'target').map((n) => [n.id, Math.max(0, n.amount)] as const),
  )
  for (const e of [...next].sort(byDate)) {
    const room = left.get(e.from)
    const acc = room === undefined ? null : nodes.find((n) => n.id === e.from)?.accountId
    if (room === undefined || !acc) continue
    const want = Math.max(0, e.node.amount)
    const give = Math.min(want, room)
    left.set(e.from, room - give)
    if (give === want) continue
    if (give === 0) {
      e.from = ownOf(acc)
      continue
    }
    e.amount = give
    next.push({ from: ownOf(acc), node: e.node, amount: want - give })
  }
  // the accounts whose money leaves their own balance: column 1, after the targets, in the account list's order; each is
  // what leaves it that way
  const at = (n: FlowNode) => accounts.findIndex((a) => a.id === n.accountId)
  for (const a of own)
    a.amount = next
      .filter((e) => e.from === a.id)
      .reduce((sum, e) => sum + (e.amount ?? Math.max(0, e.node.amount)), 0)
  nodes.push(...own.sort((a, b) => at(a) - at(b)))
  // in the order the money moves (S-27): beside the card it leaves, by date
  const place = (id: string) => nodes.findIndex((n) => n.id === id)
  next.sort((a, b) => place(a.from) - place(b.from) || byDate(a, b))
  for (const { from, node, amount } of next) {
    if (!nodes.includes(node)) nodes.push(node)
    links.push({ from, to: node.id, amount: amount ?? Math.max(0, node.amount), tone: node.tone })
  }
  for (const n of nodes)
    if (
      n.kind === 'target' &&
      n.targetKind !== 'remainder' &&
      n.amount === 0 &&
      !links.some((l) => l.from === n.id)
    )
      n.absent = true
  // a stopped target (its own stop month, or its account's) is '이번 달에 없음' only in the month it stopped and the next,
  // and never once its account is gone (rc2-10 item 10): after that it is nowhere on the map, the box or 현황
  for (const n of nodes) {
    if (!n.absent) continue
    const t = state.targets.find((x) => x.id === n.targetId)
    if (!t) continue
    const accStop = t.accountId ? accounts.find((a) => a.id === t.accountId)?.stopFrom : null
    const stop = [t.stopYm, accStop].filter((x): x is string => !!x && ym >= x).sort()[0]
    if (stop && (ym > addYm(stop, 1) || !has(t.accountId))) n.gone = true
  }
  // 보냄: the targets but the remainder, and the regular transfers out of the pay account (S-31, rc2-13c: money sent to
  // another account, in the send colour — the bar's 기타)
  const sent =
    dist.rows.filter((r) => r.kind !== 'remainder').reduce((a, r) => a + r.amount, 0) +
    (dist.payOutSent ?? 0)
  // the bar by label (rc2-10 item 3, S-25): each target's whole amount under its label — the card money a target sends
  // (S-26) is in it — and 지출 the month's spendings no target sends (`totals.spend`)
  // 지출 also holds the subscriptions paid from the pay account that no target sends (S-31: off the left over); its
  // regular transfers out are 보냄 (above, rc2-13c)
  const spent =
    spend.remainder - (dist.alongCard ?? 0) + (dist.payOut ?? 0) - (dist.payOutSent ?? 0)
  // the living items of outgo cards on the pay account (S-35) are spending, drawn in the living colour
  const parts: BarParts = {
    living: dist.payOutLiving ?? 0,
    subscriptions: 0,
    saving: 0,
    invest: 0,
    other: dist.payOutSent ?? 0,
    spend: spent - (dist.payOutLiving ?? 0),
    rest: Math.max(0, dist.remainder),
  }
  for (const n of nodes) {
    if (n.kind !== 'target' || !n.targetKind || n.targetKind === 'remainder' || n.amount <= 0)
      continue
    parts[barKeyOf(n.targetKind)] += n.amount
  }
  // the card money a target sends is in `sent`, so 이 달 지출 is the rest of the month's spendings
  const period = periodOf(ym, ctx)
  const outgo = outgoCardsAt(state, ym, ctx, { plan, spend, dist })
  const map = flowMap(state, ym, ctx, {
    nodes,
    transfers,
    plan,
    outgo,
    income,
    payAccountId,
    payDate,
  })
  return {
    ym,
    nodes,
    links,
    transfers,
    payAccountId,
    transferDate,
    payDate,
    dist,
    income,
    spend,
    parts,
    plan,
    map,
    outgo,
    actualDiff: actualDiffs(plan, spend),
    period: { start: period.start, end: period.end },
    totals: {
      in: pay,
      sent,
      left: pay - sent,
      spend: spent,
      rest: dist.remainder,
      ...(dist.payOut ? { payOut: dist.payOut } : {}),
    },
  }
}
