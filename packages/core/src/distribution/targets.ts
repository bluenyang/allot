import { addYm } from '../calendar/dates.ts'
import type { Account, AllocationTarget, TargetAmountMode } from '../data/types.ts'
import type { MonthState } from '../money/state.ts'
import { phaseAt } from './phases.ts'

/**
 * How a target's amount is found (spec 019 S-26): 'amount' = the phase's amount (고정), 'outgo' = what leaves its account
 * that month (나가는 만큼), 'remainder' = the left over (여유 전부; the remainder target). The saved mode; without one, the
 * mode its kind had up to 0.1.10-rc.2 — the mapping migration 0058 wrote (S-29): living and subscriptions 'outgo', the
 * remainder 'remainder', the others 'amount'. Savings and Investment are their items' sum whatever it says (S-25).
 */
export function modeOf(t: Pick<AllocationTarget, 'kind' | 'amountMode'>): TargetAmountMode {
  if (t.kind === 'remainder') return 'remainder'
  if (t.amountMode === 'amount' || t.amountMode === 'outgo') return t.amountMode
  return t.kind === 'living' || t.kind === 'subscriptions' ? 'outgo' : 'amount'
}

/** A target that sends to an account by an amount mode (spec 019 S-25, S-26): the labels 생활, 구독 and 기타 (fixed). */
export const sendKind = (t: Pick<AllocationTarget, 'kind'>) =>
  t.kind === 'living' || t.kind === 'subscriptions' || t.kind === 'fixed'

/**
 * Does a target of a sending kind send in month `ym`: inside its own months (`targetSends`), and — a 고정 target — while
 * its account is not stopped (spec 019 S-16, S-17). The label does not decide it (S-25). An account's stop (a goal's
 * 멈추기, `stopFrom`) ends only what a 고정 target sends it, as up to rc.1 it ended only the fixed targets' (review rc2-r6
 * F-2): a 나가는 만큼 target keeps sending what leaves its account (the living and subscription money is still spent).
 */
export function targetLive(
  t: AllocationTarget,
  accounts: readonly Pick<Account, 'id' | 'stopFrom'>[],
  ym: string,
): boolean {
  if (!sendKind(t) || !targetSends(t, ym)) return false
  if (modeOf(t) !== 'amount') return true
  const a = t.accountId ? accounts.find((x) => x.id === t.accountId) : undefined
  return !(a?.stopFrom && ym >= a.stopFrom)
}

/**
 * Who sends what leaves each account in month `ym` (spec 019 S-26), by account id: the first target in the user's order
 * that is linked to it, is in the 나가는 만큼 mode and sends that month. One target per account, so no money is sent
 * twice: a second 나가는 만큼 target of the same account gets nothing (W-18, the rule asked of the PM).
 */
export function outgoCarriers(
  targets: readonly AllocationTarget[],
  accounts: readonly Pick<Account, 'id' | 'stopFrom'>[],
  ym: string,
): Map<string, string> {
  const out = new Map<string, string>()
  for (const t of targets) {
    const acc = t.accountId
    if (
      !acc ||
      out.has(acc) ||
      modeOf(t) !== 'outgo' ||
      !accounts.some((a) => a.id === acc) ||
      !targetLive(t, accounts, ym)
    )
      continue
    out.set(acc, t.id)
  }
  return out
}

/**
 * A target that wants an account to send its money to (the one rule of the to-do '받을 통장이 없어요', the accounts tab's
 * 'not linked' note and the map's dashed card): every label that sends — 생활, 구독 and 기타 (spec 019 S-34, W-20: every
 * target sends to an account; up to W-20 a fixed target with no account was money kept in the pay account, S-18's 남김,
 * gone). The remainder target is the left over, and the Savings / Investment totals go to their items.
 */
export const needsAccount = (t: Pick<AllocationTarget, 'kind'>) =>
  t.kind === 'living' || t.kind === 'subscriptions' || t.kind === 'fixed'

/**
 * Does a fixed target send in month `ym` (spec 019 S-16, rc2-7b): from its `fromYm` (none = from the start) until the
 * month before its `stopYm` (none = no end). Outside them it gets nothing; other kinds do not read them.
 */
export const targetSends = (t: Pick<AllocationTarget, 'fromYm' | 'stopYm'>, ym: string) =>
  (!t.fromYm || ym >= t.fromYm) && (!t.stopYm || ym < t.stopYm)

/** A run of months in which a 고정 target (any label that sends, rc2-10 item 5) gets one amount: from `fromYm` until the month before `stopYm` (null = no end). */
export interface TargetRun {
  fromYm: string
  stopYm: string | null
  amount: number
}

/**
 * What a fixed target gets from month `from` on (spec 019 S-16, rc2-7b: a target whose sending account changes keeps
 * every amount as regular transfers), as runs of months with one amount, the months of 0 left out, in order. The amount
 * is the distribution's (`distributionAt`: a month adjustment, else the phase's amount; nothing while its account is
 * stopped or outside the target's own months), so it can only change where a phase starts or ends, an adjustment is, the
 * account stops or the target's months start or stop: those months are looked at, and the last run lasts as long as the
 * last phase does (no end when that phase has none). A target in the 나가는 만큼 mode follows what leaves its account
 * month by month: it has no runs.
 */
export function targetRuns(
  state: Pick<MonthState, 'phases' | 'targets' | 'monthAdjusts' | 'accounts'>,
  targetId: string,
  from: string,
): TargetRun[] {
  const t = state.targets.find((x) => x.id === targetId)
  if (!t || !sendKind(t) || modeOf(t) !== 'amount') return []
  const accounts = state.accounts ?? []
  const adjusts = (state.monthAdjusts ?? []).filter((a) => a.targetId === t.id)
  const acc = t.accountId ? accounts.find((a) => a.id === t.accountId) : undefined
  const amountAt = (ym: string) => {
    if (!targetSends(t, ym) || (acc?.stopFrom && ym >= acc.stopFrom)) return 0
    const adj = adjusts.find((a) => a.ym === ym)
    if (adj) return adj.amount
    return phaseAt(state.phases, ym)?.amounts[t.id] ?? 0
  }
  const marks = new Set<string>([from])
  const mark = (ym: string | null | undefined) => {
    if (ym && ym > from) marks.add(ym)
  }
  for (const p of state.phases) {
    mark(p.from)
    if (p.to) mark(addYm(p.to, 1))
  }
  for (const a of adjusts) {
    mark(a.ym)
    mark(addYm(a.ym, 1))
  }
  mark(acc?.stopFrom)
  mark(t.fromYm)
  mark(t.stopYm)
  const points = [...marks].sort()
  const runs: TargetRun[] = []
  for (const [i, ym] of points.entries()) {
    const amount = amountAt(ym)
    const stop = points[i + 1] ?? null
    const last = runs.at(-1)
    if (last && last.stopYm === ym && last.amount === amount) last.stopYm = stop
    else runs.push({ fromYm: ym, stopYm: stop, amount })
  }
  return runs.filter((r) => r.amount > 0)
}

/** Targets whose money a linked account receives as a transfer: not the Savings / Investment totals, whose money goes to their items (review 1 F-9). */
export const sendsToLinked = (t: AllocationTarget) => t.kind !== 'saving' && t.kind !== 'invest'
