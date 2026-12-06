import type { Account, AllocationTarget, BudgetGroup, MonthAdjust, Phase } from '../data/types.ts'
import { groupAt, splitOf } from '../distribution/groups.ts'
import { phaseAt } from '../distribution/phases.ts'
import { monthMoney } from '../money/month.ts'
import type { MonthState } from '../money/state.ts'

export interface TotalPreview {
  phase: Phase
  /** the remainder (or what stays in the pay account) of month `ym` before and after */
  before: number
  after: number
  rows: { account: Account; before: number; after: number }[]
}

/** The phases with `phase`'s amount for `targetId` set to `value`: what saving the total writes. */
export function withTotal(
  phases: Phase[],
  phaseId: string,
  targetId: string,
  value: number,
): Phase[] {
  return phases.map((p) =>
    p.id === phaseId ? { ...p, amounts: { ...p.amounts, [targetId]: value } } : p,
  )
}

/**
 * What changing the menu's total of month `ym`'s phase to `value` does (S-3, "구간 끝까지"): the remainder of
 * that month before → after (`monthMoney` with the changed phases) and each item's amount. null without a
 * phase that month or without the menu's target.
 */
export function totalPreview(
  state: MonthState & { accounts: Account[] },
  group: BudgetGroup,
  ym: string,
  value: number,
): TotalPreview | null {
  const phase = phaseAt(state.phases, ym)
  const target = state.targets.find((t) => t.kind === group)
  if (!phase || !target) return null
  const next = withTotal(state.phases, phase.id, target.id, value)
  const was = groupAt(group, state.accounts, state.phases, state.targets, state.settings, ym)
  const now = groupAt(group, state.accounts, next, state.targets, state.settings, ym)
  return {
    phase,
    before: monthMoney(state, ym).dist.remainder,
    after: monthMoney(state, ym, { phases: next }).dist.remainder,
    rows: now.rows.map((r, i) => ({
      account: r.account,
      before: was.rows[i]?.amount ?? 0,
      after: r.amount,
    })),
  }
}

/** The month adjustment of a target in month `ym`, if there is one. */
export const adjustOf = (
  adjusts: readonly MonthAdjust[] | undefined,
  ym: string,
  targetId: string,
) => (adjusts ?? []).find((a) => a.ym === ym && a.targetId === targetId)
/** The adjustments with the one of (`ym`, `targetId`) set to `amount` (replaced, or added with no id yet). */
export function withAdjust(
  adjusts: readonly MonthAdjust[] | undefined,
  ym: string,
  targetId: string,
  amount: number,
): MonthAdjust[] {
  const list = adjusts ?? []
  const old = adjustOf(list, ym, targetId)
  return old
    ? list.map((a) => (a === old ? { ...a, amount } : a))
    : [...list, { id: '', ym, targetId, amount }]
}
/** The adjustments without the one of (`ym`, `targetId`). */
export const withoutAdjust = (
  adjusts: readonly MonthAdjust[] | undefined,
  ym: string,
  targetId: string,
) => (adjusts ?? []).filter((a) => !(a.ym === ym && a.targetId === targetId))

/** A target kind the "조정" button is for (S-26: fixed, Savings total, Investment total). */
// every kind but the remainder (spec 019 S-25: a living or subscriptions target may be 고정 or 나가는 만큼, both adjustable)
export const adjustable = (kind: string) => kind !== 'remainder'

/**
 * Whether "이 구간 끝까지" can change target `t` in month `ym`: it writes the amount of that month's phase, so it needs a
 * phase, and a Savings / Investment total needs the ratio split (an amount split has no phase amount: its value is the
 * items' sum). The reason when it cannot.
 */
export function phaseScope(
  t: AllocationTarget,
  st: Pick<MonthState, 'phases' | 'settings'>,
  ym: string,
): { phase: Phase } | { reason: 'amountSplit' | 'noPhase' } {
  if ((t.kind === 'saving' || t.kind === 'invest') && splitOf(t.kind, st.settings) === 'amount')
    return { reason: 'amountSplit' }
  const phase = phaseAt(st.phases, ym)
  return phase ? { phase } : { reason: 'noPhase' }
}

export type AdjustScope = 'month' | 'phase'
export interface AdjustPreview {
  /** the target's value that month without its adjustment (the phase amount, or the items' sum) */
  base: number
  /** its value now (with the adjustment, if any) */
  current: number
  /** the remainder (or what stays in the pay account) now and after the change */
  before: number
  after: number
  /** the target's value after the change */
  value: number
  /**
   * What the target also sends to its account that month (spec 019 S-23: the card bills and transfers it carries, the
   * row's `along`), beside its own value: `base`, `current` and `value` are its own (what an adjustment or a phase amount
   * stores); this is shown next to them and never typed into them (review rc2-r5 F-1). Left out when it is 0.
   */
  parts?: number
}
/**
 * What adjusting target `targetId` in month `ym` to `value` does (S-14): "이번 달만" = a month adjustment of that month;
 * "이 구간 끝까지" = the amount of that month's phase (and the month's adjustment, if any, goes: it would hide the new
 * amount). `pay` is the take-home the simulation shows.
 */
export function adjustPreview(
  st: MonthState,
  ym: string,
  targetId: string,
  value: number,
  scope: AdjustScope,
  pay?: number,
): AdjustPreview {
  // the row's own part (S-23: without what it also sends, which comes on top of an adjustment or a phase amount)
  const row = (s: MonthState, phases?: Phase[]) => {
    const d = monthMoney(s, ym, { pay, phases }).dist
    const r = d.rows.find((x) => x.key === targetId)
    return {
      amount: r ? (r.along ? r.along.base : r.amount) : 0,
      parts: r?.along ? r.along.card : 0,
      rest: d.remainder,
    }
  }
  const now = row(st)
  const bare = { ...st, monthAdjusts: withoutAdjust(st.monthAdjusts, ym, targetId) }
  const base = row(bare).amount
  const phase = phaseAt(st.phases, ym)
  const next =
    scope === 'month'
      ? row({ ...st, monthAdjusts: withAdjust(st.monthAdjusts, ym, targetId, value) })
      : phase
        ? row(bare, withTotal(st.phases, phase.id, targetId, value))
        : now
  return {
    base,
    current: now.amount,
    before: now.rest,
    after: next.rest,
    value: next.amount,
    ...(now.parts ? { parts: now.parts } : {}),
  }
}

/**
 * What the "조정" dialog of target `t` in month `ym` starts from, in the units a month adjustment stores (S-14; review rc2-1
 * F-1): a Savings / Investment total in the ratio split stores that month's total, which its items share, so `base` is the
 * phase's total for the target (0 without a phase) and `current` the month's adjustment or that total; every other target
 * stores its own value, so both are the target's distribution amount without and with the adjustment (`adjustPreview`).
 * `total` says which of the two it is.
 */
export function adjustStart(
  st: MonthState,
  ym: string,
  t: AllocationTarget,
  pay?: number,
): { base: number; current: number; total: boolean } {
  if ((t.kind === 'saving' || t.kind === 'invest') && splitOf(t.kind, st.settings) === 'ratio') {
    const phase = phaseAt(st.phases, ym)
    const base = phase ? (phase.amounts[t.id] ?? 0) : 0
    return { base, current: adjustOf(st.monthAdjusts, ym, t.id)?.amount ?? base, total: true }
  }
  const p = adjustPreview(st, ym, t.id, 0, 'month', pay)
  return { base: p.base, current: p.current, total: false }
}
