// The accounts table of 월급 분배 (spec 013 S-5, S-8, S-13): pure helpers, no store, so the unit tests can
// call them. What goes into an account this month mirrors the inflows of the projection (calc.ts movesIn).
import {
  coverInto,
  ctxOf,
  groupOf,
  itemSent,
  monthMoney,
  monthPlan,
  needsAccount,
  sendsToLinked,
  spendingIn,
  transfersIn,
  type AccountState,
  type Distribution,
} from './calc.ts'
import type { Account, AccountTransfer, AllocationTarget } from './data/types.ts'

/** The regular transfers that leave or reach account `accountId` (spec 019 S-8): its sheet lists them; its delete takes them (S-9). */
export const transfersOf = (transfers: readonly AccountTransfer[], accountId: string) =>
  transfers.filter((x) => x.fromAccountId === accountId || x.toAccountId === accountId)

/** The targets whose money goes to account `accountId` (shown read-only on the account). */
export const targetsOf = (targets: AllocationTarget[], accountId: string) =>
  targets.filter((t) => t.accountId === accountId)

/**
 * The targets that should name an account and do not (or name one that is gone): the ones `needsAccount` names —
 * living and subscriptions. Not the remainder (what is left stays in the pay account), the Savings / Investment totals
 * (their money goes to their own item accounts, S-5) or a fixed target (with no account it is money kept in the pay
 * account, spec 019 S-18). The map's to-do and dashed cards use the same rule (`flowAt`'s `unlinked`).
 */
export function unlinkedTargets(
  targets: AllocationTarget[],
  accounts: Pick<Account, 'id'>[],
): AllocationTarget[] {
  const ids = new Set(accounts.map((a) => a.id))
  return targets.filter((t) => needsAccount(t) && !(t.accountId && ids.has(t.accountId)))
}

/**
 * The money sent into account `acc` in month `ym` (the 이번 달 column): a Savings / Investment item gets its
 * item amount; any other account the month's amounts of the targets linked to it (positive ones, as the
 * projection counts them). Both also get what the month sends through the cards the account pays: the month's buffer
 * refills (S-8) and the card rounds the month counts (spec 018 S-6) — the card and refill parts of the allocation
 * table's paying-account block, for the account that takes the left over too (review 3 F-1) — and the regular transfers
 * that come into it (spec 019 S-8). The account the salary comes into gets what the month's incomes bring instead — the
 * salary and every other income the distribution splits (spec 019 S-10, review rc2-r2 F-1).
 * `dist` may be passed when the caller has the month's distribution already.
 * `ym` is a month of the state's basis (spec 018 S-3): a refill counts in the month whose period holds its date, a
 * card bill in the month of the last pay date before it (S-5).
 */
export function accountMonthIn(
  acc: Account,
  st: AccountState,
  ym: string,
  dist?: Distribution,
): number {
  const ctx = ctxOf(st)
  let sum = 0
  // the account the salary comes into (spec 019 S-10): the month's incomes come in; the distribution's money is that total
  const isPay = !!st.settings.payAccountId && st.settings.payAccountId === acc.id
  if (isPay) {
    sum += monthMoney(st, ym, { ctx }).income.total
  } else {
    // a Savings / Investment item: its item amount, and what targets linked to it send (spec 019 S-37), as any account
    if (groupOf(acc)) sum += itemSent(acc, st, ym)
    const d = dist ?? monthMoney(st, ym, { ctx }).dist
    for (const r of d.rows) {
      const t = st.targets.find((x) => x.id === r.key)
      // the card part a target carries (spec 019 S-23) is the card money added below
      if (t?.accountId === acc.id && sendsToLinked(t) && r.amount > 0)
        sum += Math.max(0, r.amount - (r.along?.card ?? 0))
    }
  }
  const paid = isPay
    ? undefined
    : spendingIn(st.spendings ?? [], ym, ctx, st).byAccount.find((x) => x.accountId === acc.id)
  if (paid) sum += paid.refill + paid.card
  // of it, the card money a regular transfer into this account pays (review rc2-r6 F-1) is that transfer, counted below
  if (paid && !groupOf(acc))
    sum -= coverInto(monthPlan(st, ym, ctx), st.targets, (id) => id === acc.id)
  // the regular transfers that come into it that month (spec 019 S-8); what it sends on is not money in
  for (const { transfer: x } of transfersIn(st.transfers ?? [], st.accounts, ym, ctx))
    if (x.toAccountId === acc.id) sum += x.amount
  return sum
}

/** "bank …1234", "bank", "…1234" or '' — the line under an account's name. */
export function bankLine(a: Pick<Account, 'bank' | 'last4'>): string {
  return [a.bank?.trim() ?? '', a.last4 ? `…${a.last4}` : ''].filter(Boolean).join(' ')
}
