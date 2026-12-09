import type { Account, AllocationTarget, BudgetGroup } from '../data/types.ts'
import { groupAt } from '../distribution/groups.ts'
import type { MonthState } from '../money/state.ts'
import type { MfAccount, MfLine, MoneyFlow } from './money-flow-types.ts'
import { moneyFlow } from './money-flow.ts'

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
