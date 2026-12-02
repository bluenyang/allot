// spec 019 S-15, S-17, S-18 (W-12): a fixed target's '나가는 만큼' mode (`outgoAmount`), the targets with nothing this month
// (`absent`) and the money kept in the pay account (`kept`), and V-2's rule for them: the data a user has today (every
// target on the old fixed amount) keeps every number after migration 0053, which only adds `amountMode: 'amount'`.
// Made-up data shaped like a real user's: a salary account, seven fixed targets with other amounts in two phases, a
// saving target with nothing in the current phase, one fixed target kept in the salary account, a hub account that
// forwards to a housing-subscription account, subscriptions paid from an account. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Balance, Phase, Settings, Subscription } from '../../src/data/types'
import { drawnOf, flowAt, modeOf, monthMoney, projectAccount, type AccountState } from '../../src/lib/calc'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 4_000_000, payDay: 25, transferDay: 26, payAccountId: 'salary', subRound: 10_000 }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS: Account[] = [
  acc('salary'), acc('hub'), acc('house'), acc('rent'), acc('trip'), acc('emg'), acc('car'), acc('gift'),
  acc('box', { group: 'saving', amount: 0, amounts: { p2: 0, p1: 200_000 } }),
]
const T: AllocationTarget[] = [
  { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: 'rent' },
  { id: 't-hub', name: 'Hub', kind: 'fixed', accountId: 'hub' },
  { id: 't-trip', name: 'Trip', kind: 'fixed', accountId: 'trip' },
  { id: 't-emg', name: 'Emergency', kind: 'fixed', accountId: 'emg' },
  { id: 't-car', name: 'Car', kind: 'fixed', accountId: 'car' },
  { id: 't-gift', name: 'Gifts', kind: 'fixed', accountId: 'gift' },
  { id: 't-keep', name: 'Keep', kind: 'fixed', accountId: 'salary' },
  { id: 't-save', name: 'Saving', kind: 'saving' },
  { id: 't-sub', name: 'Subs', kind: 'subscriptions', accountId: 'hub' },
  { id: 't-rest', name: 'Rest', kind: 'remainder' },
]
const PH: Phase[] = [
  { id: 'p1', label: '', name: 'one', from: '2026-01', to: '2026-11', amounts: { 't-rent': 700_000, 't-hub': 100_000, 't-trip': 150_000, 't-emg': 200_000, 't-car': 120_000, 't-gift': 50_000, 't-keep': 300_000 } },
  { id: 'p2', label: '', name: 'two', from: '2026-12', to: null, amounts: { 't-rent': 750_000, 't-hub': 100_000, 't-trip': 0, 't-emg': 250_000, 't-car': 130_000, 't-gift': 60_000, 't-keep': 200_000 } },
]
const SUBS: Subscription[] = [{
  id: 's1', name: 'Video', plan: 'basic', amount: 13_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: '2026-11-03', verified: false, accountId: 'hub',
}]
const XF: AccountTransfer[] = [{ id: 'x-house', name: 'Housing', fromAccountId: 'hub', toAccountId: 'house', amount: 100_000, day: 27, fromYm: '2026-01', stopYm: null, shift: 'none' }]
const BAL: Balance[] = [{ id: 'b', accountId: 'hub', date: '2026-10-31', amount: 500_000 } as Balance]
const st = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PH, targets: T, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [],
  subscriptions: SUBS, planChanges: [], spendings: [], cards: [], accounts: ACCS, balances: BAL, transfers: XF, ...over,
})
const MONTHS = ['2026-10', '2026-11', '2026-12', '2027-01']

/** What target `id` gets in month `ym` (0 when it has no row). */
const got = (s: AccountState, ym: string, id: string) => monthMoney(s, ym).dist.rows.find((r) => r.key === id)?.amount ?? 0

// W-18: migration 0053 gave every target 'amount'; 0058 then gives each the mode its kind meant (`modeOf` of the old
// shape: the subscriptions target 'outgo'), so the two migrations together are this test's `migrated` (was: 'amount' on all)
test('V-2: the old shape (no amountMode) and migrations 0053 + 0058 give the same numbers', () => {
  const migrated = T.map((t) => ({ ...t, amountMode: modeOf(t), icon: null }))
  const accs = ACCS.map((a) => ({ ...a, icon: null }))
  for (const ym of MONTHS) {
    const a = monthMoney(st(), ym)
    const b = monthMoney(st({ targets: migrated, accounts: accs }), ym)
    assert.deepEqual(b.dist.rows, a.dist.rows, ym)
    assert.equal(b.dist.remainder, a.dist.remainder, ym)
    assert.deepEqual(flowAt(st({ targets: migrated, accounts: accs }), ym).totals, flowAt(st(), ym).totals, ym)
  }
  for (const id of ['salary', 'hub', 'house', 'rent']) {
    const before = projectAccount(ACCS.find((x) => x.id === id)!, { ...st(), balances: [{ id: 'z', accountId: id, date: '2026-09-30', amount: 1_000_000 } as Balance] }, new Set(), '2026-10', 4)
    const after = projectAccount(accs.find((x) => x.id === id)!, { ...st({ targets: migrated, accounts: accs }), balances: [{ id: 'z', accountId: id, date: '2026-09-30', amount: 1_000_000 } as Balance] }, new Set(), '2026-10', 4)
    assert.deepEqual(after, before, id)
  }
  // the numbers themselves (phase two): 4,000,000 − (750 + 100 + 0 + 250 + 130 + 60 + 200)k − the subscriptions target
  // 120,000 = 2,390,000. W-18 (S-26, S-29): the subscriptions target is 나가는 만큼 of the hub, which also sends the
  // housing transfer 100,000 — it gets the subscription transfer 20,000 and that transfer (was 20,000 and 2,490,000)
  const d = monthMoney(st(), '2026-12').dist
  assert.equal(d.rows.find((r) => r.key === 't-sub')!.amount, 120_000)
  assert.equal(d.remainder, 2_390_000)
})

// W-18 (S-26): 나가는 만큼 is what leaves the account — its regular transfers out and the subscriptions paid from it (at
// the month's share with the round-up) — and one target of an account sends it (was `outgoAmount`: the transfers, and
// the subscription charges only when no subscriptions target sent its transfer there)
test('S-15, S-26: 나가는 만큼 = what leaves its account that month: the transfers out and the subscriptions paid from it', () => {
  const outgo = T.map((t) => (t.id === 't-hub' ? { ...t, amountMode: 'outgo' as const } : t))
  // the first 나가는 만큼 target of the hub (Hub, before Subs) sends it all: the transfer 100,000 + the subscription
  // 13,000 rounded up to the unit 10,000 = 20,000; Subs, the second, gets nothing (no money sent twice)
  assert.equal(got(st({ targets: outgo }), '2026-12', 't-hub'), 120_000)
  assert.equal(got(st({ targets: outgo }), '2026-12', 't-sub'), 0)
  // a second transfer out from 2027-01, one that stops before 2027-01, one into the hub — review rc2-r6 F-1: the transfer
  // into the hub pays 9,000 of what leaves it (was 'not counted': 127,000 and 150,000)
  const more: AccountTransfer[] = [...XF,
    { id: 'x2', name: 'B', fromAccountId: 'hub', toAccountId: 'gift', amount: 30_000, day: 5, fromYm: '2027-01', stopYm: null, shift: 'none' },
    { id: 'x3', name: 'C', fromAccountId: 'hub', toAccountId: 'car', amount: 7_000, day: 5, fromYm: '2026-01', stopYm: '2027-01', shift: 'none' },
    { id: 'x4', name: 'D', fromAccountId: 'rent', toAccountId: 'hub', amount: 9_000, day: 5, fromYm: '2026-01', stopYm: null, shift: 'none' },
  ]
  assert.equal(got(st({ targets: outgo, transfers: more }), '2026-12', 't-hub'), 118_000)
  assert.equal(got(st({ targets: outgo, transfers: more }), '2027-01', 't-hub'), 141_000)
  // the distribution: it takes the place of the phase amount (100,000), and the remainder follows; the same money
  // left the remainder with Subs before, so only the phase amount comes back
  const a = monthMoney(st({ targets: outgo, transfers: more }), '2027-01').dist
  assert.equal(a.remainder, monthMoney(st({ transfers: more }), '2027-01').dist.remainder + 100_000)
  // a month adjustment still wins; a stopped account, a target with no account: nothing
  const adj = monthMoney(st({ targets: outgo, monthAdjusts: [{ id: 'm', ym: '2027-01', targetId: 't-hub', amount: 55_000 }] }), '2027-01').dist
  assert.equal(adj.rows.find((r) => r.key === 't-hub')!.amount, 55_000)
  // review rc2-r6 F-2: an account's stop ends only what a 고정 target sends it — a 나가는 만큼 target keeps sending what
  // still leaves it (was: no row). The stopped hub sends no transfer (`transfersIn`); its subscription still leaves it
  const stopped = ACCS.map((x) => (x.id === 'hub' ? { ...x, stopFrom: '2027-01' } : x))
  assert.equal(got(st({ targets: outgo, accounts: stopped }), '2027-01', 't-hub'), 20_000)
  assert.equal(monthMoney(st({ accounts: stopped }), '2027-01').dist.rows.some((r) => r.key === 't-hub'), false) // 고정: stopped
  const loose = outgo.map((t) => (t.id === 't-hub' ? { ...t, accountId: null } : t))
  assert.equal(got(st({ targets: loose }), '2026-12', 't-hub'), 0)
  const gone = outgo.map((t) => (t.id === 't-hub' ? { ...t, accountId: 'gone' } : t))
  assert.equal(got(st({ targets: gone }), '2026-12', 't-hub'), 0)
})

test('S-26: without a subscriptions target, 나가는 만큼 brings the subscription paid from the account — once', () => {
  const noSub = T.filter((t) => t.id !== 't-sub').map((t) => (t.id === 't-hub' ? { ...t, amountMode: 'outgo' as const } : t))
  assert.equal(got(st({ targets: noSub }), '2026-12', 't-hub'), 120_000) // was 113,000: the subscription now at its round-up
  // with one, it is the same money once: the first 나가는 만큼 target of the hub has it
  const both = T.map((t) => (t.id === 't-hub' ? { ...t, amountMode: 'outgo' as const } : t))
  assert.equal(got(st({ targets: both }), '2026-12', 't-hub') + got(st({ targets: both }), '2026-12', 't-sub'), 120_000)
})

test('S-26: with 나가는 만큼, what comes into the hub is what leaves it and the round-up stays in it', () => {
  const outgo = T.map((t) => (t.id === 't-hub' ? { ...t, amountMode: 'outgo' as const } : t))
  const noSub = outgo.filter((t) => t.id !== 't-sub')
  const rows = projectAccount(ACCS.find((x) => x.id === 'hub')!, st({ targets: noSub }), new Set(), '2026-11', 3)!
  // 120,000 in, 100,000 + 13,000 out: the round-up 7,000 a month stays (was: the balance stayed at 500,000)
  rows.forEach((r, i) => assert.equal(r.end, 500_000 + 7_000 * (i + 1), r.ym))
})

test('S-17, S-18: a target with nothing this month is absent; a fixed target of the pay account (or of none) is kept', () => {
  const f = flowAt(st(), '2026-12')
  const absent = f.nodes.filter((n) => n.absent).map((n) => n.targetId)
  // the saving target has no item amount in phase two; Trip has 0 in phase two
  assert.deepEqual(absent, ['t-trip', 't-save'])
  assert.deepEqual(f.nodes.filter((n) => n.kept).map((n) => n.targetId), ['t-keep'])
  // in phase one Trip and Saving have money
  assert.deepEqual(flowAt(st(), '2026-11').nodes.filter((n) => n.absent).map((n) => n.targetId), [])
  // rc2-11 item 3: a target with 0 is not what funds its account's transfer — was: 'a target with 0 but a card of column 2
  // after it is not absent: the hub with 0 still sends the housing transfer' (absent undefined); now the hub is absent and
  // the housing transfer leaves the hub account itself (its own balance)
  const zeroHub = PH.map((p) => ({ ...p, amounts: { ...p.amounts, 't-hub': 0 } }))
  const noSubT = T.filter((t) => t.id !== 't-sub')
  const zf = flowAt(st({ phases: zeroHub, targets: noSubT }), '2026-12')
  assert.equal(zf.nodes.find((n) => n.targetId === 't-hub')!.absent, true)
  assert.ok(zf.links.some((l) => l.from === 'ac:hub' && l.to.startsWith('tr:')))
  // a fixed target with no account is kept too; the remainder target never is absent
  const loose = T.map((t) => (t.id === 't-gift' ? { ...t, accountId: null } : t))
  assert.deepEqual(flowAt(st({ targets: loose }), '2026-12').nodes.filter((n) => n.kept).map((n) => n.targetId), ['t-gift', 't-keep'])
  // the numbers do not change: drawn ribbons out of the pay card + the kept money = what the targets get + the left over
  const d = drawnOf(f)
  assert.equal(d.nodes.some((n) => n.absent || n.kept), false)
  const out = d.links.filter((l) => l.from === 'pay').reduce((a, l) => a + l.amount, 0) + d.kept.reduce((a, n) => a + n.amount, 0)
  assert.equal(out, f.totals.sent + f.totals.rest)
  assert.deepEqual(d.absent.map((n) => n.targetId), ['t-trip', 't-save'])
  // a ribbon of column 2 never leaves a kept card: the pay account's own transfers leave the pay card
  const fromPay: AccountTransfer = { id: 'x-pay', name: 'P', fromAccountId: 'salary', toAccountId: 'car', amount: 5_000, day: 2, fromYm: '2026-01', stopYm: null, shift: 'none' }
  const g = flowAt(st({ transfers: [...XF, fromPay] }), '2026-12')
  assert.equal(g.links.find((l) => l.to === 'tr:x-pay')!.from, 'pay')
})
