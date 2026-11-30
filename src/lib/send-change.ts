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
import type { AccountTransfer, AllocationTarget, Phase, Settings } from '../data/types'
import { addYm, alongCarriers, canSendAlong, phaseAt, targetRuns, transfersIn, type MonthState, type TargetRun } from './calc'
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
  /** a target → transfers: of the first run, the regular transfers out of its account it carried (S-23) and that the runs carry on */
  carriedTransfers?: number
}

type State = Pick<MonthState, 'phases' | 'targets' | 'monthAdjusts' | 'accounts' | 'transfers'> & { settings: Pick<Settings, 'transferDay' | 'transferShift'> }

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
export function newTargetOps(phases: readonly Phase[], t: { name: string; accountId: string; amountMode: 'amount' | 'outgo'; amount: number; note: string }, ym: string): BatchOp[] {
  const create: BatchOp = { key: 'targets', action: 'create', data: { name: t.name, kind: 'fixed', accountId: t.accountId, amountMode: t.amountMode, note: t.note, fromYm: ym } }
  const p = phaseAt([...phases], ym)
  if (t.amountMode !== 'amount' || !p || !(t.amount > 0)) return [create]
  const { id: _id, ...body } = p
  return [create, { key: 'phases', action: 'update', id: p.id, data: { ...body, amounts: { ...p.amounts, '$new:0': t.amount } } }]
}

/**
 * 여유로 합치기 (spec 019 S-18; rc2-7c, review rc2-r4 F-1): money kept in the pay account becomes the left over from
 * month `ym` on, and the months before keep their numbers — the target stops at `ym` (`stopYm`) instead of going; only a
 * target that starts in `ym` or later goes (it has no earlier month to keep). One operation; one revert brings it back.
 * Null when there is nothing to change (the target stops at `ym` or earlier already).
 */
export function mergeKept(target: AllocationTarget, ym: string): BatchOp | null {
  if (target.fromYm && target.fromYm >= ym) return { key: 'targets', action: 'delete', id: target.id }
  if (target.stopYm && target.stopYm <= ym) return null
  return { key: 'targets', action: 'update', id: target.id, data: { ...targetBody(target), stopYm: ym } }
}

/**
 * What a fixed target sends from month `from` on, as runs of months with one amount (review rc2-r5 F-2): its own amount
 * (`targetRuns`) and the regular transfers out of its account that it carries (spec 019 S-23) in the months nobody else
 * would carry them once it stops — so the account they leave stays funded. The card bills it carries are not in them:
 * once it stops they go from the pay account again (or with the next target that chose them), money already off the left
 * over, so every number stays as it was.
 */
export function carriedRuns(state: State, target: AllocationTarget, from: string): TargetRun[] {
  const own = targetRuns(state, target.id, from)
  const acc = target.accountId
  if (!target.sendsTransfers || !acc) return own
  const accounts = state.accounts ?? []
  const after = state.targets.map((x) => (x.id === target.id ? { ...x, stopYm: from } : x))
  const ownAt = (m: string) => own.find((r) => r.fromYm <= m && (r.stopYm === null || m < r.stopYm))?.amount ?? 0
  const partAt = (m: string) => {
    if (alongCarriers(state.targets, accounts, m).transfers.get(acc) !== target.id) return 0
    if (alongCarriers(after, accounts, m).transfers.has(acc)) return 0
    return transfersIn(state.transfers ?? [], accounts, m).filter((x) => x.transfer.fromAccountId === acc).reduce((a, x) => a + x.transfer.amount, 0)
  }
  // the months where either part can change: the own runs, the account's transfers, the accounts' stops, the other targets' months
  const marks = new Set<string>([from])
  const mark = (m: string | null | undefined) => { if (m && m > from) marks.add(m) }
  for (const r of own) { mark(r.fromYm); mark(r.stopYm) }
  for (const x of state.transfers ?? []) if (x.fromAccountId === acc) { mark(x.fromYm); mark(x.stopYm) }
  for (const a of accounts) mark(a.stopFrom)
  for (const t of state.targets) if (t.accountId === acc) { mark(t.fromYm); mark(t.stopYm) }
  const points = [...marks].sort()
  const runs: TargetRun[] = []
  for (const [i, m] of points.entries()) {
    const amount = ownAt(m) + partAt(m)
    const stop = points[i + 1] ?? null
    const last = runs.at(-1)
    if (last && last.stopYm === m && last.amount === amount) last.stopYm = stop
    else runs.push({ fromYm: m, stopYm: stop, amount })
  }
  return runs.filter((r) => r.amount > 0)
}

/** A fixed target's money from month `ym` on, sent from account `fromId` as regular transfers instead. */
export function targetToTransfers(state: State, target: AllocationTarget, fromId: string, ym: string): ChangePlan {
  if (target.kind !== 'fixed') return { why: 'notFixed', ops: [] }
  if (target.amountMode === 'outgo') return { why: 'outgo', ops: [] }
  if (!target.accountId || !(state.accounts ?? []).some((a) => a.id === target.accountId)) return { why: 'noAccount', ops: [] }
  // review rc2-r5 F-2: the runs carry on what it also sent of its account's transfers
  const runs = carriedRuns(state, target, ym)
  if (!runs.length) return { why: 'noAmount', ops: [] }
  const own = targetRuns(state, target.id, ym)
  const ownFirst = own.find((r) => r.fromYm <= runs[0]!.fromYm && (r.stopYm === null || runs[0]!.fromYm < r.stopYm))?.amount ?? 0
  const goes = !!target.fromYm && target.fromYm >= ym
  const ops: BatchOp[] = [
    ...runs.map((r): BatchOp => ({
      key: 'transfers', action: 'create',
      data: {
        name: target.name.slice(0, 60), fromAccountId: fromId, toAccountId: target.accountId, amount: r.amount, day: state.settings.transferDay,
        fromYm: r.fromYm, stopYm: r.stopYm, shift: state.settings.transferShift ?? 'none', note: (target.note ?? '').slice(0, 500),
      },
    })),
    goes ? { key: 'targets', action: 'delete', id: target.id } : { key: 'targets', action: 'update', id: target.id, data: { ...targetBody(target), stopYm: ym } },
  ]
  return { ops, runs, old: goes ? 'goes' : 'stops', ...(runs[0]!.amount > ownFirst ? { carriedTransfers: runs[0]!.amount - ownFirst } : {}) }
}

/**
 * The phases that cover months `from` .. the month before `stop` (null = no end), in order, or null when a month there
 * has no phase.
 */
export function phasesCovering(phases: readonly Phase[], from: string, stop: string | null): Phase[] | null {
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
    { key: 'targets', action: 'create', data: { name: x.name, kind: 'fixed', accountId: x.toAccountId, amountMode: 'amount', note: x.note ?? '', fromYm: from, stopYm: x.stopYm } },
    ...covering.map((p): BatchOp => { const { id: _pid, ...body } = p; return { key: 'phases', action: 'update', id: p.id, data: { ...body, amounts: { ...p.amounts, '$new:0': x.amount } } } }),
    goes ? { key: 'transfers', action: 'delete', id: x.id } : { key: 'transfers', action: 'update', id: x.id, data: { ...xBody, stopYm: from } },
  ]
  return { ops, phases: covering, fromYm: from, stopYm: x.stopYm, old: goes ? 'goes' : 'stops' }
}

/**
 * 함께 보낼 것 (spec 019 S-23): one target of an account carries its card bills, one its regular transfers
 * (`alongCarriers`). Saving `edited` with a part that another target of the same account has chosen moves it: the others
 * are saved without it, in the same change set (one revert). No other target has it: nothing to add (save it alone).
 */
export function alongOps(targets: readonly AllocationTarget[], edited: AllocationTarget): BatchOp[] {
  const acc = edited.accountId
  if (!acc || !canSendAlong(edited)) return []
  const card = !!edited.sendsCardBills
  const xfer = !!edited.sendsTransfers
  const others = targets.filter((o) => o.id !== edited.id && o.accountId === acc && canSendAlong(o) && ((card && o.sendsCardBills) || (xfer && o.sendsTransfers)))
  if (!others.length) return []
  const self: BatchOp = edited.id ? { key: 'targets', action: 'update', id: edited.id, data: targetBody(edited) } : { key: 'targets', action: 'create', data: targetBody(edited) }
  return [self, ...others.map((o): BatchOp => ({
    key: 'targets', action: 'update', id: o.id,
    data: { ...targetBody(o), ...(card && o.sendsCardBills ? { sendsCardBills: false } : {}), ...(xfer && o.sendsTransfers ? { sendsTransfers: false } : {}) },
  }))]
}

/**
 * 어느 대상에 포함할지 (spec 019 S-23, the card bill's box): the target `carrierId` of account `accountId` carries its card
 * bills and refills, every other target of that account not (`null` = none: they go from the pay account, off the left
 * over). Only the targets whose choice changes are saved.
 */
export function cardCarrierOps(targets: readonly AllocationTarget[], accountId: string, carrierId: string | null): BatchOp[] {
  return targets
    .filter((t) => t.accountId === accountId && canSendAlong(t) && (t.id === carrierId) !== !!t.sendsCardBills)
    .map((t): BatchOp => ({ key: 'targets', action: 'update', id: t.id, data: { ...targetBody(t), sendsCardBills: t.id === carrierId } }))
}
