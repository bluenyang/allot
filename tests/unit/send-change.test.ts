// spec 019 S-16 (rc2-7b): 보내는 통장 바꾸기 keeps every number. A target whose sending account changes keeps its past
// months exactly and its amounts from the change month on (each phase's own amount, a month adjustment's month) as
// regular transfers; a regular transfer moved back to the pay account keeps its past months as a transfer and its
// amount from the change month on as a fixed target. The operations are applied to a copy of the state the way the API
// does (`$new:0` = the row the first create made) and the months are compared. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, MonthAdjust, Phase, Settings } from '../../src/data/types'
import { addYm, monthMoney, targetRuns, targetSends, transfersIn, type AccountState } from '../../src/lib/calc'
import { phasesCovering, targetToTransfers, transferToTarget } from '../../src/lib/send-change'
import type { BatchOp } from '../../src/lib/store'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 4_000_000, payDay: 25, transferDay: 26, transferShift: 'before' }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS = [acc('hub'), acc('trip'), acc('rent'), acc('house')]
const T: AllocationTarget[] = [
  { id: 't-trip', name: 'Trip', kind: 'fixed', accountId: 'trip', note: 'n' },
  { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: 'rent' },
  { id: 't-rest', name: 'Rest', kind: 'remainder' },
]
const PH: Phase[] = [
  { id: 'p1', label: '', name: 'one', from: '2026-01', to: '2026-11', amounts: { 't-trip': 150_000, 't-rent': 700_000 } },
  { id: 'p2', label: '', name: 'two', from: '2026-12', to: '2027-05', amounts: { 't-trip': 100_000, 't-rent': 750_000 } },
  { id: 'p3', label: '', name: 'three', from: '2027-06', to: null, amounts: { 't-trip': 0, 't-rent': 800_000 } },
]
const ADJ: MonthAdjust[] = [{ id: 'a', ym: '2027-02', targetId: 't-trip', amount: 40_000 }]
const st = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PH, targets: T, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [], monthAdjusts: ADJ,
  subscriptions: [], planChanges: [], spendings: [], cards: [], accounts: ACCS, balances: [], transfers: [], ...over,
})
const MONTHS = Array.from({ length: 30 }, (_, i) => addYm('2026-06', i))

/** Apply a list of operations to a copy of the state, as the API does (`$new:0` = the first create's id). */
function apply(s: AccountState, ops: BatchOp[]): AccountState {
  const n = structuredClone(s)
  const made: string[] = []
  const fill = (v: unknown) => (typeof v === 'string' && /^\$new:\d+$/.test(v) ? made[Number(v.slice(5))]! : v)
  ops.forEach((op, i) => {
    const data = op.data as Record<string, unknown> | undefined
    if (op.key === 'targets') {
      if (op.action === 'create') { const id = `new-${i}`; made[i] = id; n.targets.push({ ...(data as object), id } as AllocationTarget) }
      if (op.action === 'update') n.targets = n.targets.map((x) => (x.id === op.id ? { ...(data as object), id: x.id } as AllocationTarget : x))
      if (op.action === 'delete') n.targets = n.targets.filter((x) => x.id !== op.id)
    } else if (op.key === 'transfers') {
      if (op.action === 'create') { const id = `x-${i}`; made[i] = id; n.transfers!.push({ ...(data as object), id } as AccountTransfer) }
      if (op.action === 'update') n.transfers = n.transfers!.map((x) => (x.id === op.id ? { ...(data as object), id: x.id } as AccountTransfer : x))
      if (op.action === 'delete') n.transfers = n.transfers!.filter((x) => x.id !== op.id)
    } else if (op.key === 'phases' && op.action === 'update') {
      const amounts = Object.fromEntries(Object.entries((data as { amounts: Record<string, number> }).amounts).map(([k, v]) => [fill(k) as string, v]))
      n.phases = n.phases.map((p) => (p.id === op.id ? { ...(data as object), amounts, id: p.id } as Phase : p))
    }
  })
  return n
}
/** The month's numbers: every row sent, the left over, the paying accounts (the phase object itself holds the new key) */
const nums = (s: AccountState, ym: string) => { const d = monthMoney(s, ym).dist; return { rows: d.rows, remainder: d.remainder, payouts: d.payouts } }
const rowOf = (s: AccountState, ym: string, id: string) => monthMoney(s, ym).dist.rows.find((r) => r.key === id)?.amount ?? 0
/** What regular transfers bring into account `to` in month `ym`. */
const xferInto = (s: AccountState, ym: string, to: string) => transfersIn(s.transfers ?? [], s.accounts, ym).filter((x) => x.transfer.toAccountId === to).reduce((a, x) => a + x.transfer.amount, 0)

test('targetSends and targetRuns: each phase\'s amount and an adjustment\'s month as runs from the change month', () => {
  assert.equal(targetSends({ fromYm: '2026-03', stopYm: '2026-05' }, '2026-02'), false)
  assert.equal(targetSends({ fromYm: '2026-03', stopYm: '2026-05' }, '2026-04'), true)
  assert.equal(targetSends({ fromYm: '2026-03', stopYm: '2026-05' }, '2026-05'), false)
  assert.equal(targetSends({}, '1999-01'), true)
  assert.deepEqual(targetRuns(st(), 't-trip', '2026-10'), [
    { fromYm: '2026-10', stopYm: '2026-12', amount: 150_000 },
    { fromYm: '2026-12', stopYm: '2027-02', amount: 100_000 },
    { fromYm: '2027-02', stopYm: '2027-03', amount: 40_000 },
    { fromYm: '2027-03', stopYm: '2027-06', amount: 100_000 },
  ]) // phase three has 0: nothing from 2027-06 on
  assert.deepEqual(targetRuns(st(), 't-rent', '2027-08'), [{ fromYm: '2027-08', stopYm: null, amount: 800_000 }])
  // a stopped account ends the runs; a 나가는 만큼 target has none
  assert.deepEqual(targetRuns(st({ accounts: ACCS.map((a) => (a.id === 'rent' ? { ...a, stopFrom: '2027-01' } : a)) }), 't-rent', '2026-11'), [
    { fromYm: '2026-11', stopYm: '2026-12', amount: 700_000 }, { fromYm: '2026-12', stopYm: '2027-01', amount: 750_000 },
  ])
  assert.deepEqual(targetRuns(st({ targets: T.map((t) => (t.id === 't-rent' ? { ...t, amountMode: 'outgo' as const } : t)) }), 't-rent', '2026-11'), [])
})

test('a target → regular transfers: past months identical, every later month\'s amount kept, one list of changes', () => {
  const before = st()
  const plan = targetToTransfers(before, T[0]!, 'hub', '2026-10')
  assert.equal(plan.why, undefined)
  assert.equal(plan.old, 'stops')
  const after = apply(before, plan.ops)
  // the target stays, stopped at the change month, every other field as it was
  assert.deepEqual(after.targets.find((t) => t.id === 't-trip'), { ...T[0], stopYm: '2026-10' })
  for (const ym of MONTHS) {
    const was = rowOf(before, ym, 't-trip')
    if (ym < '2026-10') {
      // months before the change: the whole distribution exactly as it was
      assert.deepEqual(nums(after, ym), nums(before, ym), ym)
      assert.equal(xferInto(after, ym, 'trip'), 0, ym)
    } else {
      // from the change month: the target gets nothing, the transfers from the hub bring exactly what it got
      assert.equal(rowOf(after, ym, 't-trip'), 0, ym)
      assert.equal(xferInto(after, ym, 'trip'), was, ym)
      assert.equal(rowOf(after, ym, 't-rent'), rowOf(before, ym, 't-rent'), ym)
      assert.equal(monthMoney(after, ym).dist.remainder, monthMoney(before, ym).dist.remainder + was, ym)
    }
  }
  // every transfer: from the hub to the target's account, the transfer day and its rule, the target's name and memo
  for (const op of plan.ops.filter((o) => o.key === 'transfers')) assert.deepEqual({ ...(op.data as object), amount: 0, fromYm: '', stopYm: null }, { name: 'Trip', fromAccountId: 'hub', toAccountId: 'trip', amount: 0, day: 26, fromYm: '', stopYm: null, shift: 'before', note: 'n' })
})

test('a target that starts at or after the change month goes; the reasons a target cannot move', () => {
  const late = { ...T[1]!, fromYm: '2027-01' }
  const p = targetToTransfers(st({ targets: [T[0]!, late, T[2]!] }), late, 'hub', '2026-12')
  assert.equal(p.old, 'goes')
  assert.deepEqual(p.ops.at(-1), { key: 'targets', action: 'delete', id: 't-rent' })
  assert.equal(targetToTransfers(st(), T[2]!, 'hub', '2026-12').why, 'notFixed')
  assert.equal(targetToTransfers(st(), { ...T[0]!, accountId: null }, 'hub', '2026-12').why, 'noAccount')
  assert.equal(targetToTransfers(st(), { ...T[0]!, amountMode: 'outgo' }, 'hub', '2026-12').why, 'outgo')
  assert.equal(targetToTransfers(st(), T[0]!, 'hub', '2027-07').why, 'noAmount')
})

test('a regular transfer → the pay account: past months a transfer as before, later months a target with the same amount', () => {
  const x: AccountTransfer = { id: 'xh', name: 'Housing', fromAccountId: 'hub', toAccountId: 'house', amount: 120_000, day: 27, fromYm: '2026-03', stopYm: '2027-09', shift: 'none', note: 'h' }
  const before = st({ transfers: [x] })
  const plan = transferToTarget(before, x, '2026-11')
  assert.equal(plan.why, undefined)
  assert.deepEqual(plan.phases!.map((p) => p.id), ['p1', 'p2', 'p3'])
  const after = apply(before, plan.ops)
  const tg = after.targets.find((t) => t.name === 'Housing')!
  assert.deepEqual({ ...tg, id: '' }, { id: '', name: 'Housing', kind: 'fixed', accountId: 'house', amountMode: 'amount', note: 'h', fromYm: '2026-11', stopYm: '2027-09' })
  assert.equal(after.transfers!.find((t) => t.id === 'xh')!.stopYm, '2026-11')
  for (const ym of MONTHS) {
    if (ym < '2026-11') {
      assert.deepEqual(nums(after, ym), nums(before, ym), ym)
      assert.equal(xferInto(after, ym, 'house'), xferInto(before, ym, 'house'), ym)
    } else {
      // what came as a transfer now comes from the pay account: the same amount, the same months
      assert.equal(xferInto(after, ym, 'house'), 0, ym)
      assert.equal(rowOf(after, ym, tg.id), xferInto(before, ym, 'house'), ym)
      assert.equal(rowOf(after, ym, 't-trip'), rowOf(before, ym, 't-trip'), ym)
    }
  }
  // one that starts at the change month or later goes; nothing left after the change month; a month with no phase
  assert.deepEqual(transferToTarget(before, { ...x, fromYm: '2026-12' }, '2026-11').ops.at(-1), { key: 'transfers', action: 'delete', id: 'xh' })
  assert.equal(transferToTarget(before, { ...x, stopYm: '2026-11' }, '2026-11').why, 'nothingLeft')
  assert.equal(transferToTarget(st({ phases: [PH[0]!, PH[2]!] }), x, '2026-11').why, 'noPhase')
  assert.deepEqual(phasesCovering(PH, '2027-07', null)!.map((p) => p.id), ['p3'])
  assert.equal(phasesCovering([PH[0]!], '2026-11', null), null)
  assert.deepEqual(phasesCovering([PH[0]!], '2026-02', '2026-06')!.map((p) => p.id), ['p1'])
})

test('rc2-10 item 5: a 구독- or 생활-labelled target in the 고정 mode moves too, every number kept; 저축 · 투자 · 여유 and 나가는 만큼 do not', () => {
  for (const kind of ['subscriptions', 'living'] as const) {
    const t = { ...T[0]!, kind, amountMode: 'amount' as const }
    const before = st({ targets: [t, T[1]!, T[2]!] })
    const plan = targetToTransfers(before, t, 'hub', '2026-10')
    assert.equal(plan.why, undefined, kind)
    const after = apply(before, plan.ops)
    for (const ym of MONTHS) {
      const was = rowOf(before, ym, 't-trip')
      if (ym < '2026-10') assert.deepEqual(nums(after, ym), nums(before, ym), `${kind} ${ym}`)
      else {
        assert.equal(rowOf(after, ym, 't-trip'), 0, `${kind} ${ym}`)
        assert.equal(xferInto(after, ym, 'trip'), was, `${kind} ${ym}`)
        assert.equal(monthMoney(after, ym).dist.remainder, monthMoney(before, ym).dist.remainder + was, `${kind} ${ym}`)
      }
    }
    // 나가는 만큼 is what leaves the account: it cannot become fixed transfers
    assert.equal(targetToTransfers(before, { ...t, amountMode: 'outgo' }, 'hub', '2026-10').why, 'outgo', kind)
  }
  for (const kind of ['saving', 'invest', 'remainder'] as const) assert.equal(targetToTransfers(st(), { ...T[0]!, kind }, 'hub', '2026-10').why, 'notFixed', kind)
})
