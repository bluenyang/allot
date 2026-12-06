import type { TransferOnDate } from '../accounts/transfers.ts'
import { dayOn, type MonthCtx } from '../calendar/month-context.ts'
import type { Account, OutgoCard, OutgoItemType } from '../data/types.ts'
import { groupAt } from '../distribution/groups.ts'
import type { OutgoPlan } from '../distribution/types.ts'
import type { incomeAt } from '../income/income.ts'
import type { MonthState } from '../money/state.ts'
import type { FlowTone } from './tones.ts'
import type { FlowLink, FlowNode, OutgoCardMonth } from './types.ts'

/**
 * The map of 돈의 흐름 (spec 019 S-32…S-36, the user's model of 2026-12-01: "카드 자체가 3종류"), from the month's flow:
 * - income cards (S-33), column 0: each income the month counts (received, else expected; the salary, the regular incomes,
 *   money that came in once), into the pay card — the account the salary comes into, or the unnamed one (column 1), where
 *   the incomes are split and the left over stays (S-10, S-34);
 * - allotment cards (S-34): one per account the targets send to (their amounts summed; the box splits them by purpose) or
 *   that a regular transfer reaches or leaves; a regular transfer between two accounts is a ribbon from one card to the
 *   other. A target with no account is its own dashed card (the remainder target with none: that is the left over itself);
 *   an account shown by a deposit card is not an allotment card (S-36);
 * - outgo cards (S-35): each attached to its source — an income card, the pay card or an account card — with its month
 *   (`outgoCardsAt`); a card's bill and the subscriptions paid from an account that are in no outgo card are drawn as
 *   before (`cd:`, `sb:`) on the card of their account.
 * A card's column is the column of the card it hangs off + 1 (S-32); inside a column, by date (S-27). Display only.
 */
export function flowMap(
  state: MonthState,
  ym: string,
  ctx: MonthCtx,
  f: {
    nodes: FlowNode[]
    transfers: TransferOnDate[]
    plan: OutgoPlan
    outgo: OutgoCardMonth[]
    income: ReturnType<typeof incomeAt>
    payAccountId: string | null
    payDate: string
  },
): { cards: FlowNode[]; links: FlowLink[] } {
  const accounts = state.accounts ?? []
  const has = (id: string | null | undefined): id is string =>
    !!id && accounts.some((a) => a.id === id)
  const cards: FlowNode[] = []
  const links: FlowLink[] = []
  const byId = new Map<string, FlowNode>()
  const add = (n: FlowNode) => {
    cards.push(n)
    byId.set(n.id, n)
    return n
  }
  const link = (from: string, to: string, amount: number, tone: FlowTone) => {
    if (amount > 0) links.push({ from, to, amount, tone })
  }
  const pay = f.nodes.find((n) => n.id === 'pay')!
  // income cards
  for (const r of f.income.rows) {
    if (!r.used) continue
    const item = (state.incomes ?? []).find((i) => i.id === r.key)
    const date = r.key === 'salary' ? f.payDate : (r.date ?? dayOn(ym, r.day, 'none', ctx).date)
    add({
      id: `in:${r.key}`,
      col: 0,
      kind: 'income',
      amount: r.used,
      tone: 'in',
      incomeKey: r.key,
      ...(r.name ? { name: r.name } : {}),
      date,
      accountId:
        r.key === 'salary' ? f.payAccountId : has(item?.accountId) ? item!.accountId! : null,
    })
  }
  for (const x of f.income.extras)
    if (x.amount)
      add({
        id: `in:x:${x.id}`,
        col: 0,
        kind: 'income',
        amount: x.amount,
        tone: 'in',
        incomeKey: `x:${x.id}`,
        name: x.name,
        date: x.date,
        accountId: null,
      })
  // the pay card: the account the salary comes into (수입통장), one of the allotment cards (rc2-15b: no hub before them);
  // its amount is what stays in it — set below, once the targets' money is known
  const payCard = add({ ...pay, col: 1 })
  // the pay card is the account the salary comes into: its account card is the pay card
  const cardOfAccount = (id: string) => (id === f.payAccountId ? 'pay' : `ac:${id}`)
  // the source card of an outgo card: its account's card, else its income card, else the pay card
  const outgoFrom = (c: OutgoCard) =>
    c.sourceAccountId && has(c.sourceAccountId)
      ? cardOfAccount(c.sourceAccountId)
      : c.sourceIncome && byId.has(`in:${c.sourceIncome}`)
        ? `in:${c.sourceIncome}`
        : 'pay'
  // an outgo card on an income card is drawn once, from that income card (rc2-15c, review rc2-r10 F-2): its money (off
  // the left over in the calc, S-35) is not also in the pay card, and that income feeds the allotment cards with the rest
  const onIncome = new Map<string, number>()
  for (const m of f.outgo) {
    const from = outgoFrom(m.card)
    if (from.startsWith('in:')) onIncome.set(from, (onIncome.get(from) ?? 0) + m.amount)
  }
  const incomeOut = [...onIncome.values()].reduce((a, x) => a + x, 0)
  // the incomes are split together (S-10): every allotment card is fed by the income cards in proportion to what each
  // has left once its own outgo cards are paid
  const incomes = cards.filter((c) => c.kind === 'income')
  const availOf = (c: FlowNode) => Math.max(0, c.amount - (onIncome.get(c.id) ?? 0))
  const inSum = incomes.reduce((a, c) => a + availOf(c), 0)
  const fromIncomes = (to: string, amount: number, tone: FlowTone) => {
    if (amount <= 0 || inSum <= 0) return
    for (const c of incomes) link(c.id, to, (amount * availOf(c)) / inSum, tone)
  }
  const deposits = new Set(
    (state.outgoCards ?? [])
      .filter((c) => c.kind === 'deposit' && has(c.depositAccountId))
      .map((c) => c.depositAccountId!),
  )
  const allot = (id: string) => {
    const key = cardOfAccount(id)
    const have = byId.get(key)
    if (have) return have
    const acc = accounts.find((a) => a.id === id)
    return add({
      id: key,
      col: 2,
      kind: 'account',
      amount: 0,
      tone: acc?.use === 'invest' ? 'invest' : acc?.use === 'saving' ? 'saving' : 'bal',
      accountId: id,
      targetIds: [],
    })
  }
  // the targets: summed by account (S-34)
  for (const n of f.nodes) {
    if (n.kind !== 'target' || n.absent) continue
    // the 여유 전부 target with an account keeps its account card also when the left over is 0 or short (it stays reachable)
    if (
      n.amount <= 0 &&
      !(n.targetKind === 'remainder' && has(n.accountId) && !deposits.has(n.accountId))
    )
      continue
    // a Savings / Investment total sends to its items' accounts (`groupAt`), whatever account it names
    if (n.targetKind === 'saving' || n.targetKind === 'invest') {
      const g = groupAt(
        n.targetKind,
        accounts,
        state.phases,
        state.targets,
        state.settings,
        ym,
        state.monthAdjusts ?? [],
      )
      const gt = state.targets.filter((t) => t.kind === n.targetKind)
      const covers = (a: Account) =>
        (gt.find((t) => t.accountId === a.id) ?? g.target)?.id === n.targetId
      for (const r of g.rows) {
        if (
          !covers(r.account) ||
          r.amount <= 0 ||
          deposits.has(r.account.id) ||
          r.account.id === f.payAccountId
        )
          continue
        const a = allot(r.account.id)
        a.amount += r.amount
        if (!a.targetIds!.includes(n.targetId!)) a.targetIds!.push(n.targetId!)
        a.date = n.date
      }
      continue
    }
    if (!has(n.accountId)) {
      if (n.targetKind === 'remainder') continue // the left over itself: it stays in the pay card
      add({ ...n, col: 1, unlinked: true })
      fromIncomes(n.id, n.amount, n.tone)
      continue
    }
    if (deposits.has(n.accountId) || n.accountId === f.payAccountId) continue
    const a = allot(n.accountId)
    a.amount += Math.max(0, n.amount)
    a.targetIds!.push(n.targetId!)
    a.date = n.date
  }
  for (const c of cards)
    if ((c.kind === 'account' || c.kind === 'target') && c.amount > 0)
      fromIncomes(c.id, c.amount, c.tone)
  // what stays in the pay card: what came in less what the targets send to the other cards (the left over, and what
  // leaves the pay account itself — S-31, its outgo cards, the card money off the left over)
  payCard.amount = Math.max(
    0,
    pay.amount -
      incomeOut -
      cards
        .filter((c) => c.kind === 'account' || c.kind === 'target')
        .reduce((a, c) => a + Math.max(0, c.amount), 0),
  )
  fromIncomes('pay', payCard.amount, 'in')
  // the regular transfers: a ribbon from one account card to the other (into a deposit card's account: inside that card)
  for (const { transfer: x, at } of f.transfers) {
    if (deposits.has(x.toAccountId)) continue
    const from = cardOfAccount(x.fromAccountId)
    if (from !== 'pay') allot(x.fromAccountId)
    if (x.toAccountId === f.payAccountId) {
      // back into the pay card (to its left): a card of its own beside the account it leaves, as up to W-19
      add({
        id: `tr:${x.id}`,
        col: 2,
        kind: 'transfer',
        amount: x.amount,
        tone: 'out',
        accountId: x.toAccountId,
        transferId: x.id,
        date: at.date,
        source: from,
      })
      link(from, `tr:${x.id}`, x.amount, 'out')
      continue
    }
    const to = allot(x.toAccountId)
    to.amount += x.amount
    to.date ??= at.date
    to.source ??= from
    link(from, to.id, x.amount, to.tone)
  }
  // the outgo cards, each on the card it hangs off (S-35)
  const inOutgo = (type: OutgoItemType, id: string) =>
    (state.outgoCards ?? []).some(
      (c) => c.kind !== 'deposit' && c.items.some((i) => i.type === type && i.id === id),
    )
  for (const m of f.outgo) {
    const c = m.card
    const from = outgoFrom(c)
    if (from.startsWith('ac:')) allot(c.sourceAccountId!)
    const tone: FlowTone = c.kind === 'deposit' ? 'saving' : 'spend'
    add({
      id: `oc:${c.id}`,
      col: 2,
      kind: 'outgo',
      amount: m.amount,
      tone,
      outgoId: c.id,
      outgoKind: c.kind,
      name: c.name,
      date: m.date,
      accountId: c.kind === 'deposit' ? (c.depositAccountId ?? null) : null,
      source: from,
    })
    link(from, `oc:${c.id}`, m.amount, tone)
  }
  // a card's bill and the subscriptions paid from an account that are in no outgo card: as before, on their account's card
  for (const b of f.plan.cards) {
    if (inOutgo('card', b.cardId)) continue
    // the bill's spendings and subscriptions that are items of an outgo card are drawn there, not here too: each won
    // once (rc2-16c, review rc2-r12 F-1, as `sb:` below)
    const amount = b.items
      .filter(
        (i) => !(i.kind === 'sub' ? inOutgo('subscription', i.id) : inOutgo('spending', i.id)),
      )
      .reduce((a, i) => a + i.amount, 0)
    if (!amount || deposits.has(b.accountId)) continue
    const from = cardOfAccount(b.accountId)
    if (from !== 'pay') allot(b.accountId)
    add({
      id: `cd:${b.cardId}`,
      col: 2,
      kind: 'card',
      amount,
      tone: 'spend',
      accountId: b.accountId,
      cardId: b.cardId,
      date: b.date,
      source: from,
    })
    link(from, `cd:${b.cardId}`, amount, 'spend')
  }
  for (const x of f.plan.subs) {
    const items = x.items.filter((i) => !inOutgo('subscription', i.id))
    const amount = items.reduce((a, i) => a + i.amount, 0)
    if (!amount) continue
    const from = x.accountId && has(x.accountId) ? cardOfAccount(x.accountId) : 'pay'
    if (from !== 'pay') allot(x.accountId!)
    const dates = [...new Set(items.map((i) => i.date))].sort()
    add({
      id: `sb:${x.accountId ?? ''}`,
      col: 2,
      kind: 'subs',
      amount,
      tone: 'spend',
      accountId: x.accountId,
      date: dates[0],
      dates,
      source: from,
    })
    link(from, `sb:${x.accountId ?? ''}`, amount, 'spend')
  }
  // an account card nothing comes into this month (only its own money goes out): its amount is what leaves it, as up to
  // W-19 (rc2-11 item 3, '잔액에서')
  for (const c of cards)
    if (c.kind === 'account' && !links.some((l) => l.to === c.id))
      c.amount = links.filter((l) => l.from === c.id).reduce((a, l) => a + l.amount, 0)
  // the columns: the card it hangs off + 1 (the ribbons into a card; a card with none — an account with only money of its
  // own going out — sits in the allotment column), a few passes so a chain of transfers moves along
  const colOf = new Map<string, number>(cards.map((c) => [c.id, c.kind === 'income' ? 0 : 1]))
  for (let pass = 0; pass < 8; pass++) {
    let moved = false
    for (const c of cards) {
      if (c.kind === 'income') continue
      const ins = links.filter((l) => l.to === c.id).map((l) => (colOf.get(l.from) ?? 0) + 1)
      const src = c.source && byId.has(c.source) ? (colOf.get(c.source) ?? 0) + 1 : 1
      const want = Math.min(8, Math.max(src, ...ins))
      if (want !== colOf.get(c.id)) {
        colOf.set(c.id, want)
        moved = true
      }
    }
    if (!moved) break
  }
  for (const c of cards) c.col = colOf.get(c.id)!
  const byDate = (a: FlowNode, b: FlowNode) =>
    a.col - b.col ||
    ((a.date ?? '') < (b.date ?? '') ? -1 : (a.date ?? '') > (b.date ?? '') ? 1 : 0)
  return { cards: [...cards].sort(byDate), links }
}
