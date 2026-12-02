// Review rc2-r4 (rc2-7c): the reviewer's probes, made-up values. F-1 여유로 합치기 keeps the months before the month it
// is done in; F-2 새로 보내기 from the pay account starts at the month looked at; F-5 나가는 만큼 also brings the
// subscriptions paid from its account when the subscriptions target sends elsewhere. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Balance, Phase, Settings, Subscription } from '../../src/data/types'
import { flowAt, monthMoney, projectAccount, type AccountState } from '../../src/lib/calc'
import { mergeKept, newTargetOps } from '../../src/lib/send-change'
import type { BatchOp } from '../../src/lib/store'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 4_000_000, payDay: 25, transferDay: 26, payAccountId: 'salary', subRound: 10_000 }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS = [acc('salary'), acc('hub'), acc('house'), acc('rest'), acc('other')]
const SUBS: Subscription[] = [{ id: 's1', name: 'Video', plan: 'basic', amount: 13_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: '2026-11-03', verified: false, accountId: 'hub' }]
const XF: AccountTransfer[] = [{ id: 'x', name: 'Housing', fromAccountId: 'hub', toAccountId: 'house', amount: 100_000, day: 27, fromYm: '2026-01', stopYm: null, shift: 'none' }]
const PH: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-keep': 300_000 } }]
const base = (targets: AllocationTarget[], over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PH, targets, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [], subscriptions: SUBS, planChanges: [], spendings: [], cards: [],
  accounts: ACCS, balances: [{ id: 'b', accountId: 'hub', date: '2026-10-31', amount: 500_000 } as Balance], transfers: XF, ...over,
})
/** Apply operations to a copy of the state's targets and phases, as the API does (`$new:0` = the first create's id). */
function apply(s: AccountState, ops: BatchOp[]): AccountState {
  const n = structuredClone(s)
  const made: string[] = []
  ops.forEach((op, i) => {
    const data = op.data as Record<string, unknown> | undefined
    if (op.key === 'targets') {
      if (op.action === 'create') { made[i] = `new-${i}`; n.targets.push({ ...(data as object), id: made[i] } as AllocationTarget) }
      if (op.action === 'update') n.targets = n.targets.map((x) => (x.id === op.id ? { ...(data as object), id: x.id } as AllocationTarget : x))
      if (op.action === 'delete') n.targets = n.targets.filter((x) => x.id !== op.id)
    } else if (op.key === 'phases' && op.action === 'update') {
      const amounts = Object.fromEntries(Object.entries((data as { amounts: Record<string, number> }).amounts).map(([k, v]) => [/^\$new:\d+$/.test(k) ? made[Number(k.slice(5))]! : k, v]))
      n.phases = n.phases.map((p) => (p.id === op.id ? { ...(data as object), amounts, id: p.id } as Phase : p))
    }
  })
  return n
}

test('F-1: 여유로 합치기 in 2026-11 keeps every earlier month; from 2026-11 the kept money is left over', () => {
  const T: AllocationTarget[] = [{ id: 't-keep', name: 'Keep', kind: 'fixed', accountId: 'salary' }, { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest' }]
  const before = base(T)
  const op = mergeKept(T[0]!, '2026-11')!
  assert.deepEqual(op, { key: 'targets', action: 'update', id: 't-keep', data: { name: 'Keep', kind: 'fixed', accountId: 'salary', stopYm: '2026-11' } })
  const after = apply(before, [op])
  for (const ym of ['2026-01', '2026-08', '2026-10']) assert.equal(monthMoney(after, ym).dist.remainder, monthMoney(before, ym).dist.remainder, ym)
  for (const ym of ['2026-11', '2026-12', '2027-06']) assert.equal(monthMoney(after, ym).dist.remainder, monthMoney(before, ym).dist.remainder + 300_000, ym)
  // the remainder account's projection: the months before the merge as they were
  const balR = [{ id: 'r', accountId: 'rest', date: '2026-07-31', amount: 0 } as Balance]
  const pr = (s: AccountState) => projectAccount(ACCS[3]!, { ...s, balances: balR }, new Set(), '2026-08', 5)!
  const [b, a] = [pr(before), pr(after)]
  for (const i of [0, 1, 2]) assert.deepEqual(a[i], b[i], b[i]!.ym) // 2026-08 … 2026-10
  assert.equal(a[3]!.end, b[3]!.end + 300_000) // 2026-11
  // a target that starts in the merge month or later goes; one stopped already is left as it is
  assert.deepEqual(mergeKept({ ...T[0]!, fromYm: '2026-11' }, '2026-11'), { key: 'targets', action: 'delete', id: 't-keep' })
  assert.equal(mergeKept({ ...T[0]!, stopYm: '2026-10' }, '2026-11'), null)
})

test('F-2: 새로 보내기 from the pay account in 2026-11 into the open phase (from 2026-01): earlier months as they were', () => {
  const T: AllocationTarget[] = [{ id: 't-rest', name: 'Rest', kind: 'remainder' }]
  const before = base(T)
  const ops = newTargetOps(before.phases, { name: 'New', accountId: 'house', amountMode: 'amount', amount: 50_000, note: '' }, '2026-11')
  assert.equal(ops.length, 2)
  assert.deepEqual(ops[0], { key: 'targets', action: 'create', data: { name: 'New', kind: 'fixed', accountId: 'house', amountMode: 'amount', note: '', fromYm: '2026-11' } })
  const after = apply(before, ops)
  for (const ym of ['2026-01', '2026-03', '2026-10']) assert.equal(monthMoney(after, ym).dist.remainder, monthMoney(before, ym).dist.remainder, ym)
  for (const ym of ['2026-11', '2027-04']) assert.equal(monthMoney(after, ym).dist.remainder, monthMoney(before, ym).dist.remainder - 50_000, ym)
  // 나가는 만큼: the target alone, from the month looked at — earlier months do not count the account's past transfers
  const out = newTargetOps(before.phases, { name: 'Hub', accountId: 'hub', amountMode: 'outgo', amount: 0, note: '' }, '2026-11')
  assert.equal(out.length, 1)
  const after2 = apply(before, out)
  assert.equal(monthMoney(after2, '2026-10').dist.remainder, monthMoney(before, '2026-10').dist.remainder)
  // the transfer and the subscription paid from the hub (no subscriptions target) — W-18 (S-26): the subscription at
  // its round-up, 20,000 (was − 113,000)
  assert.equal(monthMoney(after2, '2026-11').dist.remainder, monthMoney(before, '2026-11').dist.remainder - 120_000)
  // no phase that month: the target alone, still from that month
  assert.deepEqual(newTargetOps([], { name: 'N', accountId: 'house', amountMode: 'amount', amount: 9, note: '' }, '2026-11').map((o) => [o.key, (o.data as { fromYm?: string }).fromYm]), [['targets', '2026-11']])
})

// W-18 (S-26) rewrote this: 나가는 만큼 sends what leaves its account, the subscription paid from it at its round-up, and
// the subscriptions target no longer sends that one (one account, one sender) — was `outgoAmount` 113,000 and 100,000,
// `subscriptionsOut` 13,000 and 0
test('F-5: 나가는 만큼 also brings the subscription paid from its account when the subscriptions target sends elsewhere', () => {
  const T: AllocationTarget[] = [
    { id: 't-hub', name: 'Hub', kind: 'fixed', accountId: 'hub', amountMode: 'outgo' },
    { id: 't-sub', name: 'Subs', kind: 'subscriptions', accountId: 'other' },
    { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest' },
  ]
  const got = (s: AccountState, id: string) => monthMoney(s, '2026-12').dist.rows.find((r) => r.key === id)?.amount ?? 0
  assert.equal(got(base(T), 't-hub'), 120_000)
  assert.equal(got(base(T), 't-sub'), 0) // its one subscription leaves the hub: the hub's target sends it
  // the box lists it among what leaves the hub
  assert.deepEqual(flowAt(base(T), '2026-12').plan.subs.map((x) => [x.accountId, x.carrier, x.amount]), [['hub', 't-hub', 13_000]])
  // the hub keeps the round-up: 120,000 in, 113,000 out (it lost 13,000 a month before F-5)
  projectAccount(ACCS[1]!, base(T), new Set(), '2026-11', 4)!.forEach((r, i) => assert.equal(r.end, 500_000 + 7_000 * (i + 1), r.ym))
  // the subscriptions target sending to the hub itself: the first 나가는 만큼 target of the hub (Hub) sends it all
  const here = T.map((t) => (t.id === 't-sub' ? { ...t, accountId: 'hub' } : t))
  assert.equal(got(base(here), 't-hub'), 120_000)
  assert.equal(got(base(here), 't-sub'), 0)
  // a subscriptions target with no account: the subscription still leaves the hub, so the hub's target sends it
  assert.equal(got(base(T.map((t) => (t.id === 't-sub' ? { ...t, accountId: null } : t))), 't-hub'), 120_000)
})
