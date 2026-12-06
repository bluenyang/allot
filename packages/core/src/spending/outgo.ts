import { roundActual } from '../actuals/keys.ts'
import { CALENDAR, type MonthCtx } from '../calendar/month-context.ts'
import type {
  ActualAmount,
  AllocationTarget,
  Card,
  Spending,
  SpendingRound,
} from '../data/types.ts'
import { roundYm } from './round-ym.ts'
import { liveRounds } from './rounds.ts'

export interface SpendingItem {
  spending: Spending
  round: SpendingRound
  amount: number
}

/** One outgoing round of a month: what `monthOutgo` lists, and what the left over, the allocation table and the balance projection all read (spec 018 S-6). */
export interface Outgo extends SpendingItem {
  /** the month it counts in (`roundYm`) */
  ym: string
  /**
   * What was really paid for the round, when written down (spec 020 D-1, `roundActual`). A round off the left over
   * counts it: `amount` is this value then. A round paid from the subscription account keeps `amount` at the round's
   * amount (the transfer sends that, D-3); this value leaves the account in the balance projection instead.
   */
  actual?: number
  /** 'remainder': taken off the month's left over; 'subs': added to the month's subscription transfer */
  from: 'remainder' | 'subs'
  /** 'card': paid through a card (a bill, or a split paid by card); 'refill': a buffer use's refill; 'direct': paid from the salary or the subscription account */
  kind: 'card' | 'refill' | 'direct'
  /**
   * The account the money goes through, when there is one: the paying account of the spending's card (a card round,
   * a refill), or the account linked to the subscriptions target (a round paid from the subscription account).
   */
  accountId: string | null
}

/** What `monthOutgo` reads of a state: the spendings, the cards (their paying accounts) and the targets (the subscriptions target's account). */
export interface OutgoState {
  spendings?: readonly Spending[]
  cards?: readonly Pick<Card, 'id' | 'accountId'>[]
  targets?: readonly Pick<AllocationTarget, 'kind' | 'accountId'>[]
  /** what was really paid (spec 020 D-1); missing = nothing written down, every round at its amount */
  actuals?: readonly ActualAmount[]
}

/** Every round that counts (`liveRounds`: not merged, and of a cancelled spending only the paid ones) with the month it counts in and how it is paid. */
export function outgoOf(state: OutgoState, ctx: MonthCtx): Outgo[] {
  const cards = state.cards ?? []
  const subsAccount =
    (state.targets ?? []).find((t) => t.kind === 'subscriptions' && t.accountId)?.accountId ?? null
  return liveRounds(state.spendings ?? []).map(({ spending, round }) => {
    const byCard = spending.payBy === 'card'
    // spec 020 D-3: the actual of a round off the left over takes its place; one paid from the subscription account
    // keeps the round's amount (the transfer's), its actual only moves that account (`movesIn`)
    const actual = roundActual(state.actuals, spending, round)?.amount
    const counted = actual !== undefined && spending.payBy !== 'subs' ? actual : round.amount
    return {
      spending,
      round,
      amount: counted,
      ym: roundYm(spending, round, ctx),
      ...(actual !== undefined ? { actual } : {}),
      from: spending.payBy === 'subs' ? ('subs' as const) : ('remainder' as const),
      kind:
        spending.how === 'buffer'
          ? ('refill' as const)
          : byCard
            ? ('card' as const)
            : ('direct' as const),
      accountId: byCard
        ? spending.cardId
          ? (cards.find((c) => c.id === spending.cardId)?.accountId ?? null)
          : null
        : spending.payBy === 'subs'
          ? subsAccount
          : null,
    }
  })
}

/**
 * The outgoing rounds of month `ym` (spec 018 S-6): every round that counts in it (`roundYm`), each with where it is
 * taken from, its kind and the account it goes through. The one list behind the month's left over (`spendingIn`), the
 * allocation table's paying-account block (`Distribution.payouts`) and the balance projection (`movesIn`).
 */
export function monthOutgo(state: OutgoState, ym: string, ctx: MonthCtx): Outgo[] {
  return outgoOf(state, ctx).filter((o) => o.ym === ym)
}

/** What an account gets in a month for the rounds paid through its cards: the card rounds and the buffer refills. */
export interface PaidThrough {
  accountId: string
  card: number
  refill: number
}

export interface SpendingMonth {
  /** paid from the subscription account: added to the month's subscription transfer */
  subs: number
  /** salary and card: taken off the month's remainder */
  remainder: number
  /** of `remainder`, the lump-sum part and the installment/split part */
  general: number
  installment: number
  items: Outgo[]
  /** of `remainder`, what goes through each paying account: its cards' rounds and its buffer refills (spec 018 S-6). Accounts with nothing are left out. */
  byAccount: PaidThrough[]
}

/**
 * What the spendings put on month `ym` (S-5): the sum of the month's outgoing rounds (`monthOutgo`, spec 018 S-6) —
 * the rounds that count in it by the basis `ctx` (`roundYm`: a card bill by the pay date before it, the others by
 * their date). `links` are the state's cards and targets, for the account each round goes through (`byAccount`).
 */
export function spendingIn(
  spendings: readonly Spending[],
  ym: string,
  ctx: MonthCtx = CALENDAR,
  links: Pick<OutgoState, 'cards' | 'targets' | 'actuals'> = {},
): SpendingMonth {
  const out: SpendingMonth = {
    subs: 0,
    remainder: 0,
    general: 0,
    installment: 0,
    items: [],
    byAccount: [],
  }
  for (const o of monthOutgo(
    { spendings, cards: links.cards, targets: links.targets, actuals: links.actuals },
    ym,
    ctx,
  )) {
    out.items.push(o)
    if (o.from === 'subs') {
      out.subs += o.amount
      continue
    }
    out.remainder += o.amount
    if (o.spending.how === 'lump') out.general += o.amount
    else out.installment += o.amount
    if (!o.accountId) continue
    let a = out.byAccount.find((x) => x.accountId === o.accountId)
    if (!a) out.byAccount.push((a = { accountId: o.accountId, card: 0, refill: 0 }))
    if (o.kind === 'refill') a.refill += o.amount
    else a.card += o.amount
  }
  return out
}
