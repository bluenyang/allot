import {
  addYm,
  modeOf,
  phaseAt,
  sendKind,
  targetRuns,
  type MonthState,
  type TargetRun,
} from '@allot/core/calc'
// 보내는 통장 바꾸기 (spec 019 S-16; rc2-7b, PM: "must not lose data"): the changes that move a fixed target's money to
// another sending account, and a regular transfer's back to the pay account, as one list of operations (one change set,
// one revert, `saveBatch`). Pure: it reads a store-shaped state and returns the operations and what to tell the user;
// the screen sends them. Nothing before the change month moves, and every amount from it on is kept:
// - a target → regular transfers from account X: the target stops at the change month (`stopYm`, its past months as
//   they were) and one regular transfer per run of months with one amount (`targetRuns`: each phase's amount, a month
//   adjustment's own month) carries its money from X to its account, on the transfer day with the transfer day's rule;
// - a regular transfer → the pay account: the transfer stops at the change month (or goes, when it starts there or
//   later) and a fixed target with the same name, account and memo sends from the change month to the transfer's stop
//   month, with the transfer's amount in every phase of those months (each phase must cover them: a month with no phase
//   has nowhere to keep a fixed target's amount);
// - a regular transfer → another account: only its sending account changes.
import type { AccountTransfer, AllocationTarget, Phase, Settings } from '@allot/core/data/types'

import type { BatchOp } from './store'

export interface ChangePlan {
  /** why the change cannot be made (nothing is sent) */
  why?: 'notFixed' | 'outgo' | 'noAccount' | 'noAmount' | 'noPhase' | 'same' | 'nothingLeft'
  ops: BatchOp[]
  /** a target → transfers: the transfers it makes */
  runs?: TargetRun[]
  /** a transfer → a target: the phases that get the amount, and the target's months */
  phases?: Phase[]
  fromYm?: string
  stopYm?: string | null
  /** what happens to the old row: a target stops at the change month or goes; a transfer stops or goes */
  old?: 'stops' | 'goes'
}

type State = Pick<MonthState, 'phases' | 'targets' | 'monthAdjusts' | 'accounts' | 'transfers'> & {
  settings: Pick<Settings, 'transferDay' | 'transferShift'>
}

/** The body a target is saved with (the API's shape: no id). */
const targetBody = (t: AllocationTarget) => {
  const { id: _id, ...rest } = t
  return rest
}

/**
 * 새로 보내기 from the pay account (spec 019 S-15; rc2-7c, review rc2-r4 F-1/F-2): a fixed target to account `accountId`
 * that sends from the month looked at (`fromYm` = `ym`), so the months before keep their numbers — also the earlier months
 * of the phase its amount goes into. In the 고정 금액 mode with an amount, the amount goes into the phase of `ym` in the
 * same change set (`$new:0`); with no phase that month, or in the 나가는 만큼 mode, it is the target alone.
 */
export function newTargetOps(
  phases: readonly Phase[],
  t: {
    name: string
    accountId: string
    amountMode: 'amount' | 'outgo'
    amount: number
    note: string
  },
  ym: string,
): BatchOp[] {
  const create: BatchOp = {
    key: 'targets',
    action: 'create',
    data: {
      name: t.name,
      kind: 'fixed',
      accountId: t.accountId,
      amountMode: t.amountMode,
      note: t.note,
      fromYm: ym,
    },
  }
  const p = phaseAt([...phases], ym)
  if (t.amountMode !== 'amount' || !p || !(t.amount > 0)) return [create]
  const { id: _id, ...body } = p
  return [
    create,
    {
      key: 'phases',
      action: 'update',
      id: p.id,
      data: { ...body, amounts: { ...p.amounts, '$new:0': t.amount } },
    },
  ]
}

/**
 * 여유로 합치기 (spec 019 S-18; rc2-7c, review rc2-r4 F-1): money kept in the pay account becomes the left over from
 * month `ym` on, and the months before keep their numbers — the target stops at `ym` (`stopYm`) instead of going; only a
 * target that starts in `ym` or later goes (it has no earlier month to keep). One operation; one revert brings it back.
 * Null when there is nothing to change (the target stops at `ym` or earlier already).
 */
export function mergeKept(target: AllocationTarget, ym: string): BatchOp | null {
  if (target.fromYm && target.fromYm >= ym)
    return { key: 'targets', action: 'delete', id: target.id }
  if (target.stopYm && target.stopYm <= ym) return null
  return {
    key: 'targets',
    action: 'update',
    id: target.id,
    data: { ...targetBody(target), stopYm: ym },
  }
}

/**
 * A 고정 target's money from month `ym` on, sent from account `fromId` as regular transfers instead. Any label that sends
 * by an amount mode (생활 · 구독 · 기타, `sendKind`) in the 고정 mode (rc2-10 item 5: the label no longer decides the
 * amount, S-25); 저축 · 투자 are their items' sum and the left over is what is left ('notFixed').
 */
export function targetToTransfers(
  state: State,
  target: AllocationTarget,
  fromId: string,
  ym: string,
): ChangePlan {
  if (!sendKind(target)) return { why: 'notFixed', ops: [] }
  if (modeOf(target) !== 'amount') return { why: 'outgo', ops: [] }
  if (!target.accountId || !(state.accounts ?? []).some((a) => a.id === target.accountId))
    return { why: 'noAccount', ops: [] }
  // a 고정 target sends only its own amount (spec 019 S-26: what leaves its account is a 나가는 만큼 target's)
  const runs = targetRuns(state, target.id, ym)
  if (!runs.length) return { why: 'noAmount', ops: [] }
  const goes = !!target.fromYm && target.fromYm >= ym
  const ops: BatchOp[] = [
    ...runs.map((r): BatchOp => ({
      key: 'transfers',
      action: 'create',
      data: {
        name: target.name.slice(0, 60),
        fromAccountId: fromId,
        toAccountId: target.accountId,
        amount: r.amount,
        day: state.settings.transferDay,
        fromYm: r.fromYm,
        stopYm: r.stopYm,
        shift: state.settings.transferShift ?? 'none',
        note: (target.note ?? '').slice(0, 500),
      },
    })),
    goes
      ? { key: 'targets', action: 'delete', id: target.id }
      : {
          key: 'targets',
          action: 'update',
          id: target.id,
          data: { ...targetBody(target), stopYm: ym },
        },
  ]
  return { ops, runs, old: goes ? 'goes' : 'stops' }
}

/**
 * The phases that cover months `from` .. the month before `stop` (null = no end), in order, or null when a month there
 * has no phase.
 */
export function phasesCovering(
  phases: readonly Phase[],
  from: string,
  stop: string | null,
): Phase[] | null {
  const sorted = [...phases].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
  const out: Phase[] = []
  let cur = from
  for (;;) {
    if (stop && cur >= stop) return out
    const p = sorted.find((x) => x.from <= cur && (x.to === null || x.to >= cur))
    if (!p) return null
    out.push(p)
    if (p.to === null) return out
    cur = addYm(p.to, 1)
  }
}

/** A regular transfer's money from month `ym` on, sent by the pay account as a fixed target instead. */
export function transferToTarget(state: State, x: AccountTransfer, ym: string): ChangePlan {
  const from = x.fromYm > ym ? x.fromYm : ym
  if (x.stopYm && x.stopYm <= from) return { why: 'nothingLeft', ops: [] }
  const covering = phasesCovering(state.phases, from, x.stopYm)
  if (!covering) return { why: 'noPhase', ops: [] }
  const goes = x.fromYm >= from
  const { id: _id, ...xBody } = x
  const ops: BatchOp[] = [
    {
      key: 'targets',
      action: 'create',
      data: {
        name: x.name,
        kind: 'fixed',
        accountId: x.toAccountId,
        amountMode: 'amount',
        note: x.note ?? '',
        fromYm: from,
        stopYm: x.stopYm,
      },
    },
    ...covering.map((p): BatchOp => {
      const { id: _pid, ...body } = p
      return {
        key: 'phases',
        action: 'update',
        id: p.id,
        data: { ...body, amounts: { ...p.amounts, '$new:0': x.amount } },
      }
    }),
    goes
      ? { key: 'transfers', action: 'delete', id: x.id }
      : { key: 'transfers', action: 'update', id: x.id, data: { ...xBody, stopYm: from } },
  ]
  return { ops, phases: covering, fromYm: from, stopYm: x.stopYm, old: goes ? 'goes' : 'stops' }
}
