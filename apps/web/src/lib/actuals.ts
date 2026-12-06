import {
  addYm,
  ctxOf,
  flowAt,
  incomeAt,
  monthActuals,
  monthMoney,
  outgoOf,
  roundActual,
  subOffPay,
} from '@allot/core/calc'
import type {
  ActualAmount,
  ActualSource,
  IncomeReceipt,
  Spending,
  SpendingRound,
  Subscription,
} from '@allot/core/data/types'

import { leftHere } from './flow-look'
// The actual-amount dialog's figures (spec 020 R-3): what a line is (a subscription's month, a lump sum, a round, an
// income), what it was expected to be, the record written for it, and what saving another amount would change — the
// month's left over, or the money that stays in the account it leaves (D-3) — worked out by the calc over the store
// with that one amount in place. No sum is made here: monthMoney, monthActuals, outgoOf, flowAt and leftHere do it.
import { store, type State } from './store'

/** What the dialog writes down: a subscription's charge of month `ym`, a spending's round (a lump sum: its only one), an income's receipt. */
export type ActualOf =
  | { kind: 'sub'; sub: Subscription; ym: string }
  | { kind: 'round'; spending: Spending; round: SpendingRound }
  | { kind: 'income'; itemId: string | null; ym: string; receipt: IncomeReceipt | null }

export const SOURCES: readonly ActualSource[] = ['receipt', 'manual', 'agent']

/** The row written for a subscription's month or a round (`actualFor` / `roundActual`), or undefined. */
export function recordOf(
  x: ActualOf,
  st: Pick<State, 'actuals'> = store,
): ActualAmount | undefined {
  if (x.kind === 'sub')
    return (st.actuals ?? []).find(
      (a) => a.subject === 'sub' && a.subId === x.sub.id && a.ym === x.ym,
    )
  if (x.kind === 'round') return roundActual(st.actuals, x.spending, x.round)
  return undefined
}

/** The month a line counts in: a subscription's and an income's own month, a round's `roundYm` (outgoOf). */
export function monthOf(x: ActualOf, st: State = store): string {
  if (x.kind !== 'round') return x.ym
  return (
    outgoOf(st, ctxOf(st)).find((o) => o.spending.id === x.spending.id && o.round.no === x.round.no)
      ?.ym ?? x.round.date.slice(0, 7)
  )
}

/**
 * The expected amount of the line: a subscription's charges in the month's period (`monthActuals`), a round's amount, an
 * income's expected amount that month (`incomeAt`); 0 when the month has none.
 */
export function expectedOf(x: ActualOf, st: State = store): number {
  if (x.kind === 'sub')
    return monthActuals(st, x.ym).subs.find((s) => s.sub.id === x.sub.id)?.expected ?? 0
  if (x.kind === 'round') return x.round.amount
  return (
    incomeAt(st, x.ym).rows.find((r) =>
      x.itemId === null ? r.key === 'salary' : r.key === x.itemId,
    )?.expected ?? 0
  )
}

/** An income's other receipts of the month (the ones this dialog does not edit): they add up with this one (spec 014 S-3). */
export const otherReceipts = (
  x: Extract<ActualOf, { kind: 'income' }>,
  st: Pick<State, 'incomeReceipts'> = store,
) =>
  st.incomeReceipts.filter((r) => r.itemId === x.itemId && r.ym === x.ym && r.id !== x.receipt?.id)

/**
 * Where a difference of the line goes (D-3, Q-7): the left over ('left') — an income, a round off the left over, a
 * subscription charged from the account the salary comes into — or the account it leaves ('account': a subscription
 * charged from an account a transfer fills, a round paid from the subscription account).
 */
export function goesTo(
  x: ActualOf,
  st: State = store,
): { kind: 'left' } | { kind: 'account'; accountId: string | null } {
  if (x.kind === 'income') return { kind: 'left' }
  if (x.kind === 'sub') {
    if (subOffPay(st, x.sub, x.ym)) return { kind: 'left' }
    const acc = x.sub.cardId
      ? (st.cards.find((c) => c.id === x.sub.cardId)?.accountId ?? null)
      : (x.sub.accountId ?? null)
    return { kind: 'account', accountId: acc }
  }
  const o = outgoOf(st, ctxOf(st)).find(
    (v) => v.spending.id === x.spending.id && v.round.no === x.round.no,
  )
  return o?.from === 'subs' ? { kind: 'account', accountId: o.accountId } : { kind: 'left' }
}

/** The store with the line's amount set to `amount` (null: nothing written down, back to 예상). */
export function withAmount(x: ActualOf, amount: number | null, st: State = store): State {
  if (x.kind === 'income') {
    const others = otherReceipts(x, st)
    const mine: IncomeReceipt[] =
      amount === null
        ? []
        : [{ ...(x.receipt ?? { id: '~new', itemId: x.itemId, ym: x.ym }), amount }]
    return {
      ...st,
      incomeReceipts: [
        ...st.incomeReceipts.filter((r) => !(r.itemId === x.itemId && r.ym === x.ym)),
        ...others,
        ...mine,
      ],
    }
  }
  const rec = recordOf(x, st)
  // a lump sum reads its 'spend' row first, then round 1's (roundActual): both go, the one written stands alone
  const same = (a: ActualAmount) =>
    a === rec ||
    (x.kind === 'sub'
      ? a.subject === 'sub' && a.subId === x.sub.id && a.ym === x.ym
      : a.spendingId === x.spending.id &&
        (a.subject === 'spend' || (a.subject === 'round' && a.roundNo === x.round.no)))
  const rest = (st.actuals ?? []).filter((a) => !same(a))
  if (amount === null) return { ...st, actuals: rest }
  const row: ActualAmount =
    x.kind === 'sub'
      ? { id: '~new', subject: 'sub', subId: x.sub.id, ym: x.ym, amount, source: 'manual' }
      : x.spending.how === 'lump'
        ? { id: '~new', subject: 'spend', spendingId: x.spending.id, amount, source: 'manual' }
        : {
            id: '~new',
            subject: 'round',
            spendingId: x.spending.id,
            roundNo: x.round.no,
            amount,
            source: 'manual',
          }
  return { ...st, actuals: [...rest, row] }
}

/** What saving `amount` changes, before → after: the left over of the month it moves, or the 남는 돈 of the account. */
export type ActualEffect =
  | { kind: 'left'; ym: string; before: number; after: number }
  | {
      kind: 'account'
      ym: string
      accountId: string | null
      before: number | null
      after: number | null
      diff: number
    }

export function effectOf(x: ActualOf, amount: number | null, st: State = store): ActualEffect {
  const ym = monthOf(x, st)
  const next = withAmount(x, amount, st)
  // a card's charge counts in the month of its bill: the month the number moves in (this one, else the next)
  const months = [ym, addYm(ym, 1)]
  const to = goesTo(x, st)
  if (to.kind === 'left') {
    const rows = months.map((m) => ({
      ym: m,
      before: monthMoney(st, m).dist.remainder,
      after: monthMoney(next, m).dist.remainder,
    }))
    const hit = rows.find((r) => r.before !== r.after) ?? rows[0]!
    return { kind: 'left', ...hit }
  }
  const acc = to.accountId
  const rows = months.map((m) => {
    const f0 = flowAt(st, m)
    const f1 = flowAt(next, m)
    const n0 = acc ? f0.nodes.find((n) => n.kind === 'target' && n.accountId === acc) : undefined
    const n1 = acc ? f1.nodes.find((n) => n.kind === 'target' && n.accountId === acc) : undefined
    const d0 = acc ? (f0.actualDiff[acc] ?? 0) : 0
    const d1 = acc ? (f1.actualDiff[acc] ?? 0) : 0
    return {
      ym: m,
      before: n0 ? leftHere(f0, n0) : null,
      after: n1 ? leftHere(f1, n1) : null,
      diff: d1 - d0,
    }
  })
  const hit = rows.find((r) => r.diff !== 0) ?? rows[0]!
  return { kind: 'account', accountId: acc, ...hit }
}
