import type {
  Account,
  AccountUse,
  AllocationKind,
  AllocationTarget,
  BudgetGroup,
  LivingItem,
  MonthAdjust,
  Phase,
  Settings,
  SplitMode,
} from '../data/types.ts'
import type { MonthState } from '../money/state.ts'
import { phaseAt } from './phases.ts'

/** An item's amount in `phase`: the phase's own amount when it has one, else the item's (S-4). */
const amountIn = (base: number, amounts: Record<string, number> | undefined, phase: Phase | null) =>
  phase && amounts && Object.hasOwn(amounts, phase.id) ? amounts[phase.id]! : base

/** Living items in month `ym` (S-2, S-4): an item counts from its `from` month on. */
export function livingAt(items: LivingItem[], phases: Phase[], ym: string) {
  const phase = phaseAt(phases, ym)
  const rows = items.map((item) => ({
    item,
    amount: item.from && ym < item.from ? 0 : amountIn(item.amount, item.amounts, phase),
  }))
  return { rows, sum: rows.reduce((a, r) => a + r.amount, 0) }
}

/** Is a Savings / Investment account sending in month `ym` (from its `from` month, until `stopFrom`, S-3, S-7)? */
export const accountSends = (a: Account, ym: string) =>
  (!a.from || ym >= a.from) && (!a.stopFrom || ym < a.stopFrom)

/**
 * What a Savings / Investment target gets in a month: its items added up, in both splits (`groupAt` spreads a month
 * adjustment over the items; S-14, review rc2-1 F-2). The one exception: an amount split whose items send nothing that
 * month has no item to carry an adjustment, so the target gets the adjustment itself.
 */
export const groupValue = (g: GroupMonth, _adjust?: MonthAdjust) =>
  g.target ? Object.values(g.byTarget).reduce((a, x) => a + x, 0) : g.sum

/**
 * `total` spread over `amounts` in proportion to them (review rc2-1 F-2): each gets ⌊amount × total ÷ sum⌋ and the last
 * non-zero one takes the rest, so the parts add up to `total`. With a sum of 0 nothing is spread (all stay 0).
 */
export function spreadOver(amounts: number[], total: number): number[] {
  const sum = amounts.reduce((a, x) => a + x, 0)
  if (sum <= 0) return [...amounts]
  const exact = Number.isInteger(sum) && Number.isInteger(total) && amounts.every(Number.isInteger)
  const share = (x: number) =>
    exact ? Number((BigInt(x) * BigInt(total)) / BigInt(sum)) : Math.floor((x * total) / sum)
  const last = amounts.reduce((at, x, i) => (x > 0 ? i : at), -1)
  const parts = amounts.map((x, i) => (i === last || x <= 0 ? 0 : share(x)))
  parts[last] = total - parts.reduce((a, x) => a + x, 0)
  return parts
}

/** Every account use, in the order the account dialog shows them (spec 023 R-1). */
export const ACCOUNT_USES: readonly AccountUse[] = ['living', 'subs', 'saving', 'invest', 'other']
/** The Savings or Investment menu an account is an item of (spec 023 R-1: its `use`; up to 0.1.10 its `group`), or null. */
export const groupOf = (a: Pick<Account, 'use'> | null | undefined): BudgetGroup | null =>
  a?.use === 'saving' || a?.use === 'invest' ? a.use : null

const USE_OF_LABEL: Record<AllocationKind, AccountUse> = {
  living: 'living',
  subscriptions: 'subs',
  saving: 'saving',
  invest: 'invest',
  fixed: 'other',
  remainder: 'other',
}
/**
 * An account written up to 0.1.10 (`group`, no `use`) as it is now (spec 023 R-3; migration 0068 moves the saved rows the
 * same way, the seed reads a data file with it): an account that has a `use` stays as it is; else its `group` (saving or
 * invest) is its use; else the label of the first target that sends to it, a target that is not Savings or Investment
 * first; else other. An account with no group was no menu item, so the monthly amount, ratio and phase amounts it may
 * still hold counted nowhere: when its targets make it a Savings or Investment item they go back to none (0, null, none),
 * so no figure moves (review PR #81 R-1). The `group` key goes.
 */
export function accountFromGroup(
  { group, ...a }: Account & { group?: string | null },
  targets: readonly Pick<AllocationTarget, 'kind' | 'accountId'>[],
): Account {
  if (a.use) return a
  if (group === 'saving' || group === 'invest') return { ...a, use: group }
  const mine = targets.filter((x) => x.accountId === a.id)
  const first = mine.find((x) => x.kind !== 'saving' && x.kind !== 'invest') ?? mine[0]
  const use = first ? USE_OF_LABEL[first.kind] : 'other'
  return groupOf({ use }) ? { ...a, use, amount: 0, ratio: null, amounts: {} } : { ...a, use }
}

/** The split of a menu (S-3): saving defaults to amount, invest to ratio. */
export const splitOf = (
  group: BudgetGroup,
  s: Pick<Settings, 'savingSplit' | 'investSplit'>,
): SplitMode => (group === 'saving' ? (s.savingSplit ?? 'amount') : (s.investSplit ?? 'ratio'))

export interface GroupMonth {
  group: BudgetGroup
  mode: SplitMode
  /** the menu's target (at most one per user), if there is one */
  target: AllocationTarget | null
  /** ratio split: the phase's total for the target; amount split: the sum of the items */
  total: number
  rows: { account: Account; amount: number }[]
  /** what the target gets: the items added up */
  sum: number
  /** ratio split: the ratios added up (1 = 100%) */
  ratioSum: number
  /**
   * What each 저축 / 투자 target of the menu sends (spec 019 S-25, rc2-15b): the items it covers added up — a target on an
   * item's account covers that item; every item no such target covers goes with the menu's first target (`target`). One
   * target (as up to W-20) covers every item. By target id.
   */
  byTarget: Record<string, number>
}

/**
 * The Savings or Investment menu in month `ym` (S-3, S-4): amount split = each item's monthly amount (its
 * phase amount when it has one); ratio split = the phase's total for the target × the item's ratio,
 * rounded to the nearest 1,000. The target gets the items added up, so a ratio sum under 100% leaves
 * the rest in the remainder. An item counts from `from` until `stopFrom`.
 */
export function groupAt(
  group: BudgetGroup,
  accounts: Account[],
  phases: Phase[],
  targets: AllocationTarget[],
  s: Pick<Settings, 'savingSplit' | 'investSplit'>,
  ym: string,
  adjusts: MonthAdjust[] = [],
): GroupMonth {
  const phase = phaseAt(phases, ym)
  const mode = splitOf(group, s)
  // the menu's targets (spec 019 S-25, rc2-15b: one per item account allowed); the first is the menu's own — its phase
  // amount is a ratio split's total and it takes the items no other target covers
  const gTargets = targets.filter((t) => t.kind === group)
  const target = gTargets[0] ?? null
  const items = accounts.filter((a) => groupOf(a) === group)
  const coverOf = (a: Account) => gTargets.find((t) => t.accountId === a.id) ?? target
  const adjustOf = (t: AllocationTarget) => adjusts.find((a) => a.ym === ym && a.targetId === t.id)
  // a ratio split's month adjustment of the menu's target is that month's total (S-14); any other month adjustment of a
  // target is spread over the items it covers in proportion to their amounts, so every view of the items follows it
  // (review rc2-1 F-2)
  const adjust = target ? adjustOf(target) : undefined
  const ratioTotal =
    mode === 'ratio' && adjust
      ? adjust.amount
      : target && phase
        ? (phase.amounts[target.id] ?? 0)
        : 0
  const amounts = items.map((account) =>
    !accountSends(account, ym)
      ? 0
      : mode === 'ratio'
        ? Math.round((ratioTotal * (account.ratio ?? 0)) / 1000) * 1000
        : amountIn(account.amount ?? 0, account.amounts, phase),
  )
  const spread = [...amounts]
  const byTarget: Record<string, number> = {}
  for (const t of gTargets) {
    const idx = items.map((a, i) => (coverOf(a) === t ? i : -1)).filter((i) => i >= 0)
    const adj = adjustOf(t)
    const own = idx.reduce((a, i) => a + amounts[i]!, 0)
    if (adj && !(mode === 'ratio' && t === target)) {
      // an amount split's adjustment whose items send nothing that month has no item to carry it: the target gets it itself
      if (own <= 0) {
        byTarget[t.id] = adj.amount
        continue
      }
      const parts = spreadOver(
        idx.map((i) => amounts[i]!),
        adj.amount,
      )
      idx.forEach((i, k) => {
        spread[i] = parts[k]!
      })
    }
    byTarget[t.id] = idx.reduce((a, i) => a + spread[i]!, 0)
  }
  const rows = items.map((account, i) => ({ account, amount: spread[i]! }))
  const sum = rows.reduce((a, r) => a + r.amount, 0)
  const ratioSum = Math.round(items.reduce((a, x) => a + (x.ratio ?? 0), 0) * 10_000) / 10_000
  return {
    group,
    mode,
    target,
    total: mode === 'ratio' ? ratioTotal : sum,
    rows,
    sum,
    ratioSum,
    byTarget,
  }
}

/**
 * What a Savings / Investment item really gets in month `ym`: its item amount, but only while the menu has its
 * target — without one, the salary split sends nothing to the items (the remainder keeps it; review 1 F-4).
 */
export function itemSent(
  acc: Account,
  st: Pick<MonthState, 'phases' | 'targets' | 'settings' | 'monthAdjusts'> & {
    accounts?: Account[]
  },
  ym: string,
): number {
  const group = groupOf(acc)
  if (!group) return 0
  const g = groupAt(
    group,
    st.accounts ?? [acc],
    st.phases,
    st.targets,
    st.settings,
    ym,
    st.monthAdjusts ?? [],
  )
  return g.target ? (g.rows.find((r) => r.account.id === acc.id)?.amount ?? 0) : 0
}
