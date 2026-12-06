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
import type {
  Account,
  AllocationKind,
  AllocationTarget,
  BudgetGroup,
  OutgoCard,
  OutgoItemType,
} from '../data/types'
import {
  chargeKrw,
  ctxOf,
  groupAt,
  modeOf,
  monthMoney,
  outgoCardSource,
  outgoPlan,
  outgoSourceOf,
  parseDate,
  paymentDates,
  periodOf,
  planAt,
  planOn,
  priced,
  rateOf,
  sendKind,
  transfersIn,
  ymd,
  livingAt,
  dayIn,
  dayOn,
  type MonthCtx,
  type MonthState,
  type OutgoPlan,
} from './calc'

/** What an account is for (R-2): the label of the targets that send to it; 'pay' = the account the salary comes into. */
export type FlowKind = 'pay' | 'living' | 'subs' | 'saving' | 'invest' | 'other'
export const KIND_OF_LABEL: Record<AllocationKind, FlowKind> = {
  living: 'living',
  subscriptions: 'subs',
  saving: 'saving',
  invest: 'invest',
  fixed: 'other',
  remainder: 'other',
}

/** One line of an account card: money that comes in or goes out, with the card at the other end (`peer`). */
export interface MfLine {
  key: string
  /**
   * income: an income card; try: a take-home tried on the screen (never saved); target: a target's amount; group: a
   * Savings / Investment target's item; card: the card money of an account nobody carries, sent from the pay account;
   * transfer: a regular transfer; pool: an income that comes into another account and is split in the pay account;
   * rest: the left over a 여유 전부 target takes; outgo: an outgo card of the account
   */
  kind: 'income' | 'try' | 'target' | 'group' | 'card' | 'transfer' | 'pool' | 'rest' | 'outgo'
  amount: number
  /** the card at the other end: an account card (`ac:`), an outgo card or an income card; none = stays here */
  peer?: string
  date?: string
  targetId?: string
  transferId?: string
  incomeKey?: string
  /** a target whose account is the pay account or none: its money stays in the pay account */
  kept?: true
  /** money into the pay account that is not the month's income (a regular transfer back): not in its 여유 */
  apart?: true
}

export interface MfIncome {
  id: string
  /** 'salary', an income's id, or 'x:<id>' for money that came in once */
  key: string
  name: string | null
  amount: number
  expected: number | null
  received: number | null
  date: string
  /** the account card it comes into */
  to: string
  extra: boolean
}

export interface MfAccount {
  /** `ac:<account id>`; the unnamed pay account is `ac:` */
  id: string
  accountId: string | null
  pay: boolean
  kind: FlowKind
  in: MfLine[]
  out: MfLine[]
  inSum: number
  outSum: number
  /** in − out (the pay account: the month's 여유) */
  left: number
  /** the 예적금 outgo cards (spec 019 S-36) that name this account */
  deposits: string[]
  /** the 나가는 만큼 of the target that carries this account (R-4) */
  needed?: MfNeeded
}

export type MfItemType = 'subscription' | 'living' | 'spending' | 'refill'
export interface MfItem {
  type: MfItemType
  id: string
  name: string
  amount: number
  date: string
  /** what was really charged for a subscription charge, when written down (the amount stays the expected one, except on the pay account) */
  actual?: number
  /** a spending paid with a card that has no paying account */
  noAccount?: true
}
/** An item the user put in an outgo card that is counted in another one (R-3): `where` is that card. */
export interface MfMoved {
  type: OutgoItemType
  id: string
  where: string
  amount: number
}

export interface MfOutgo {
  /** `oc:<id>` a user's card; `bill:<card>` a credit card's bill; `subs:<acc>`, `living:<acc>`, `spend:<acc>` the items in no user card */
  id: string
  kind: 'user' | 'bill' | 'subs' | 'living' | 'spend'
  userKind?: 'regular' | 'general'
  outgoId?: string
  cardId?: string
  /** the account card it leaves */
  account: string
  accountId: string | null
  name: string
  date: string
  amount: number
  items: MfItem[]
  moved: MfMoved[]
}

export interface MfNeededLine {
  key: string
  /** outgo: an outgo card of the account; transfer / transferIn: a regular transfer out / in; fx: the currency margin; round: the round-up; adjust: this month's adjustment or what is outside the target's months */
  kind: 'outgo' | 'transfer' | 'transferIn' | 'fx' | 'round' | 'adjust'
  amount: number
  outgo?: string
  transferId?: string
  /** an item in no outgo card this month (a yearly subscription's share in a month it is not charged): its name */
  name?: string
}
export interface MfNeeded {
  targetId: string
  account: string
  lines: MfNeededLine[]
  total: number
}

export interface MfLink {
  from: string
  to: string
  amount: number
  kind: MfLine['kind']
}

export interface MoneyFlow {
  ym: string
  payAccountId: string | null
  /** the pay account's card id */
  pay: string
  incomes: MfIncome[]
  accounts: MfAccount[]
  outgo: MfOutgo[]
  needed: MfNeeded[]
  links: MfLink[]
  /** the left over and where it goes: a 여유 전부 target's account card, else it stays in the pay account */
  rest: { amount: number; to: string | null; targetId: string | null }
  /** what came in, what the targets send (보냄), the spendings no target sends (빠짐), the left over (여유) — 현황's four numbers */
  totals: { in: number; sent: number; spend: number; rest: number }
  money: ReturnType<typeof monthMoney>
  plan: OutgoPlan
  period: { start: string; end: string }
  transferDate: string
}

/**
 * The kind of every account (R-2), whatever the month: its `use` (spec 023 R-1: the one value, set in the account dialog;
 * the targets that send to it no longer decide it). The pay account is 'pay'.
 */
export function accountKinds(
  state: Pick<MonthState, 'targets' | 'settings' | 'accounts'>,
): Record<string, FlowKind> {
  const out: Record<string, FlowKind> = {}
  for (const a of state.accounts ?? []) {
    out[a.id] = a.id === state.settings.payAccountId ? 'pay' : (a.use ?? 'other')
  }
  return out
}

/** The account cards of one kind (생활·저축·투자 read this; R-2, R-5). */
export const accountsOfKind = (f: Pick<MoneyFlow, 'accounts'>, kind: FlowKind) =>
  f.accounts.filter((a) => a.kind === kind)

const ac = (id: string | null | undefined) => `ac:${id ?? ''}`

/** The month's money as income, account and outgo cards (spec 021). `pay`: a take-home tried on the screen (never saved). */
export function moneyFlow(
  state: MonthState,
  ym: string,
  opt: { pay?: number; ctx?: MonthCtx } = {},
): MoneyFlow {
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

  // ---------- the targets, out of the pay account ----------
  const rowOf = (id: string) => dist.rows.find((r) => r.key === id)?.amount ?? 0
  for (const t of state.targets) {
    if (t.kind === 'remainder') continue
    const amount = rowOf(t.id)
    if (!amount) continue
    if (t.kind === 'saving' || t.kind === 'invest') {
      const g = groupAt(
        t.kind,
        accounts,
        state.phases,
        state.targets,
        state.settings,
        ym,
        state.monthAdjusts ?? [],
      )
      const gt = state.targets.filter((x) => x.kind === t.kind)
      const covers = (a: Account) => (gt.find((x) => x.accountId === a.id) ?? g.target)?.id === t.id
      let placed = 0
      for (const r of g.rows) {
        if (!covers(r.account) || !r.amount) continue
        placed += r.amount
        if (r.account.id === payId)
          cards.get(pay)!.out.push({
            key: `g:${t.id}:${r.account.id}`,
            kind: 'group',
            amount: r.amount,
            targetId: t.id,
            date: transferDate,
            kept: true,
          })
        else
          move(pay, card(r.account.id).id, {
            key: `g:${t.id}:${r.account.id}`,
            kind: 'group',
            amount: r.amount,
            targetId: t.id,
            date: transferDate,
          })
      }
      // an adjustment whose items send nothing that month: the target gets it itself (`groupAt`)
      const rest = amount - placed
      if (Math.abs(rest) >= 0.5) {
        if (has(t.accountId) && !onPay(t.accountId))
          move(pay, card(t.accountId).id, {
            key: `t:${t.id}`,
            kind: 'target',
            amount: rest,
            targetId: t.id,
            date: transferDate,
          })
        else
          cards.get(pay)!.out.push({
            key: `t:${t.id}`,
            kind: 'target',
            amount: rest,
            targetId: t.id,
            date: transferDate,
            kept: true,
          })
      }
      continue
    }
    if (has(t.accountId) && !onPay(t.accountId))
      move(pay, card(t.accountId).id, {
        key: `t:${t.id}`,
        kind: 'target',
        amount,
        targetId: t.id,
        date: transferDate,
      })
    else
      cards.get(pay)!.out.push({
        key: `t:${t.id}`,
        kind: 'target',
        amount,
        targetId: t.id,
        date: transferDate,
        kept: true,
      })
  }

  // ---------- R-3 outgo cards ----------
  const outgo: MfOutgo[] = []
  const outgoById = new Map<string, MfOutgo>()
  /** where each item is counted: `${type}:${id}` → outgo card ids */
  const placed = new Map<string, Set<string>>()
  const userCards = (state.outgoCards ?? []).filter(
    (c): c is OutgoCard & { kind: 'regular' | 'general' } => c.kind !== 'deposit',
  )
  const sourceOf = (c: OutgoCard) => {
    const s = outgoCardSource(state, c)
    return s === '' ? payId : s
  }
  const accountOfCard = (accountId: string | null) => card(onPay(accountId) ? payId : accountId).id
  const userCard = (type: OutgoItemType, id: string, accountId: string | null) => {
    const c = userCards.find((x) => x.items.some((i) => i.type === type && i.id === id))
    return c && accountOfCard(sourceOf(c)) === accountOfCard(accountId) ? c : undefined
  }
  const box = (id: string, make: () => Omit<MfOutgo, 'id' | 'amount' | 'items' | 'moved'>) => {
    let o = outgoById.get(id)
    if (!o) {
      o = { id, amount: 0, items: [], moved: [], ...make() }
      outgoById.set(id, o)
      outgo.push(o)
    }
    return o
  }
  const put = (o: MfOutgo, it: MfItem, ref: { type: OutgoItemType; id: string }) => {
    o.items.push(it)
    o.amount += it.amount
    if (!o.date || it.date < o.date) o.date = it.date
    const k = `${ref.type}:${ref.id}`
    placed.set(k, (placed.get(k) ?? new Set()).add(o.id))
  }
  const userBox = (c: OutgoCard & { kind: 'regular' | 'general' }) =>
    box(`oc:${c.id}`, () => ({
      kind: 'user',
      userKind: c.kind,
      outgoId: c.id,
      account: accountOfCard(sourceOf(c)),
      accountId: onPay(sourceOf(c)) ? payId : sourceOf(c),
      name: c.name,
      date: '',
    }))
  const ownBox = (kind: 'subs' | 'living' | 'spend', accountId: string | null) =>
    box(`${kind}:${onPay(accountId) ? (payId ?? '') : accountId}`, () => ({
      kind,
      account: accountOfCard(accountId),
      accountId: onPay(accountId) ? payId : accountId,
      name: '',
      date: '',
    }))
  const billBox = (cardId: string, accountId: string, date: string) =>
    box(`bill:${cardId}`, () => ({
      kind: 'bill',
      cardId,
      account: accountOfCard(accountId),
      accountId: onPay(accountId) ? payId : accountId,
      name: (state.cards ?? []).find((c) => c.id === cardId)?.name ?? '',
      date,
    }))
  /** an item that is not a card's: the user's card that holds it on the same account, else the card of its kind */
  const placeLoose = (
    kind: 'subs' | 'living' | 'spend',
    type: OutgoItemType,
    accountId: string | null,
    it: MfItem,
  ) =>
    put(
      userCard(type, it.id, accountId)
        ? userBox(userCard(type, it.id, accountId)!)
        : ownBox(kind, accountId),
      it,
      { type, id: it.id },
    )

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
  const subsAcc =
    state.targets.find((t) => t.kind === 'subscriptions' && has(t.accountId))?.accountId ?? null
  const s = priced(state.settings, state.currencies)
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

  // ---------- R-4 나가는 만큼 ----------
  const needed: MfNeeded[] = []
  for (const t of state.targets) {
    const o = plan.byTarget[t.id]
    if (!o || !sendKind(t) || modeOf(t) !== 'outgo') continue
    const total = rowOf(t.id)
    const account = has(t.accountId) ? accountOfCard(t.accountId) : pay
    const lines: MfNeededLine[] = []
    const add = (l: MfNeededLine) => {
      const have = lines.find((x) => x.key === l.key)
      if (have) have.amount += l.amount
      else lines.push(l)
    }
    const whereOf = (type: OutgoItemType, id: string) => [...(placed.get(`${type}:${id}`) ?? [])][0]
    let fx = 0
    let round = 0
    for (const i of o.items) {
      if (i.kind === 'sub') {
        const w = i.cardId ? `bill:${i.cardId}` : whereOf('subscription', i.id)
        add({
          key: `o:${w ?? `sub:${i.id}`}`,
          kind: 'outgo',
          amount: i.amount,
          ...(w ? { outgo: w } : { name: i.name }),
        })
        const base = state.subscriptions.find((x) => x.id === i.id)
        const p = base ? planAt(base, state.planChanges, ym, ctx) : null
        if (p && p.currency !== 'KRW') fx += (i.amount * rateOf(p.currency, s).buffer) / 100
      } else if (i.kind === 'card')
        add({ key: `o:bill:${i.id}`, kind: 'outgo', amount: i.amount, outgo: `bill:${i.id}` })
      else if (i.kind === 'living') {
        const w = whereOf('living', i.id)
        add({
          key: `o:${w ?? `living:${i.id}`}`,
          kind: 'outgo',
          amount: i.amount,
          ...(w ? { outgo: w } : { name: i.name }),
        })
      } else if (i.kind === 'spendSubs') {
        // the spendings paid from the subscription account, by the card each is in
        const items = spend.items.filter((x) => x.from === 'subs')
        let left = i.amount
        for (const x of items) {
          const w = whereOf('spending', x.spending.id)
          const amount = Math.min(left, x.amount)
          left -= amount
          add({ key: `o:${w ?? 'spend'}`, kind: 'outgo', amount, ...(w ? { outgo: w } : {}) })
        }
        if (Math.abs(left) >= 0.5) add({ key: 'o:spend', kind: 'outgo', amount: left })
      } else if (i.kind === 'round') round += i.amount
      else if (i.kind === 'transfer')
        add({ key: `x:${i.id}`, kind: 'transfer', amount: i.amount, transferId: i.id })
      else if (i.kind === 'transferIn')
        add({ key: `xi:${i.id}`, kind: 'transferIn', amount: i.amount, transferId: i.id })
    }
    // the round item is the currency margin and the round-ups together (`transferAt`): the margin is each foreign
    // subscription's share × its buffer %, the rest the round-up
    if (round) {
      const f = Math.min(fx, round)
      if (Math.abs(f) >= 0.5) lines.push({ key: 'fx', kind: 'fx', amount: f })
      if (Math.abs(round - f) >= 0.5) lines.push({ key: 'round', kind: 'round', amount: round - f })
      else if (Math.abs(f) < 0.5) lines.push({ key: 'round', kind: 'round', amount: round })
    }
    const sum = lines.reduce((a, l) => a + l.amount, 0)
    // a month adjustment takes the place of its amount (spec 013 S-14), and outside its months a target sends nothing
    if (Math.abs(total - sum) >= 0.5)
      lines.push({ key: 'adjust', kind: 'adjust', amount: total - sum })
    const n: MfNeeded = { targetId: t.id, account, lines, total }
    needed.push(n)
    const c = cards.get(account)
    if (c && !c.needed) c.needed = n
  }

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

/**
 * What the targets send account `accountId` in the flow's month (spec 021 R-2, R-5): its account card's lines from the
 * pay account that a target sends — a Savings or Investment target's item (`group`) and any target linked to it
 * (`target`). For the pay account itself, the lines that stay in it for that account. Not counted: the money for its card
 * bills, regular transfers, the incomes and the left over (여유 전부).
 */
export function sentTo(
  f: Pick<MoneyFlow, 'accounts' | 'payAccountId'>,
  targets: readonly Pick<AllocationTarget, 'id' | 'accountId'>[],
  accountId: string,
): number {
  const sent = (l: MfLine) => (l.kind === 'group' || l.kind === 'target') && !!l.targetId
  if (accountId === f.payAccountId) {
    const pay = f.accounts.find((a) => a.pay)
    return (pay?.out ?? [])
      .filter(
        (l) =>
          l.kept &&
          sent(l) &&
          (l.kind === 'group'
            ? l.key === `g:${l.targetId}:${accountId}`
            : targets.find((t) => t.id === l.targetId)?.accountId === accountId),
      )
      .reduce((a, l) => a + l.amount, 0)
  }
  const card = f.accounts.find((a) => !a.pay && a.accountId === accountId)
  return (card?.in ?? []).filter(sent).reduce((a, l) => a + l.amount, 0)
}

/** The items of a Savings or Investment menu in month `ym`, each with what really reaches its account (`sentTo`). */
export interface GroupSent {
  /** the menu's items in `groupAt`'s order: `amount` = what the flow sends the account, `own` = the menu's own figure */
  rows: { account: Account; amount: number; own: number }[]
  /** the amounts added up */
  sum: number
}

/**
 * The Savings or Investment menu's items with the money that really reaches each one in month `ym` (spec 021 R-2, R-5:
 * the menus read the flow's figure; review PR #81 F-2). It is the menu's own figure (`groupAt`) wherever the flow
 * agrees: it differs when another target sends to an item's account (a 고정 target per item account), when the menu has
 * no target of its label (the items then get nothing from the menu), or when an adjustment the items cannot carry goes
 * to the target's account. `flow`: the month's `moneyFlow`, when the caller has it.
 */
export function groupSent(
  state: MonthState,
  group: BudgetGroup,
  ym: string,
  flow?: Pick<MoneyFlow, 'accounts' | 'payAccountId'>,
): GroupSent {
  const f = flow ?? moneyFlow(state, ym)
  const g = groupAt(
    group,
    state.accounts ?? [],
    state.phases,
    state.targets,
    state.settings,
    ym,
    state.monthAdjusts ?? [],
  )
  const rows = g.rows.map((r) => ({
    account: r.account,
    amount: sentTo(f, state.targets, r.account.id),
    own: r.amount,
  }))
  return { rows, sum: rows.reduce((a, r) => a + r.amount, 0) }
}

/** The target that sends to an account card this month (its lines' targets, in the user's order). */
export const targetsInto = (
  a: Pick<MfAccount, 'in'>,
  targets: readonly Pick<AllocationTarget, 'id'>[],
) => targets.filter((t) => a.in.some((l) => l.targetId === t.id))
