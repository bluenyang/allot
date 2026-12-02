// 0.1.10 UI rebuild (현황): the lists the old page worked out inline, now pure functions in src/lib/home-lists.ts —
// the payments due by date, the six months of the subscription monthly sum, a plan change's effect on it, and the
// to-dos of the info box. Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { AllocationTarget, Phase, Settings, Spending, SpendingRound, Subscription } from '../../src/data/types'
import { priced, type AccountState } from '../../src/lib/calc'
import { duePays, homeTodos, planChangeDelta, subsTrend } from '../../src/lib/home-lists'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 14, subRound: 1 }
const TARGETS: AllocationTarget[] = [{ id: 't-s', name: 'Subs', kind: 'subscriptions' }, { id: 't-r', name: 'Rest', kind: 'remainder' }]
const PHASES: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: {} }]
const sub = (id: string, amount: number, nextDate: string, cycle: Subscription['cycle'] = 'monthly'): Subscription =>
  ({ id, name: id, category: 'tool', plan: 'Basic', amount, currency: 'KRW', vat: 0, cycle, status: 'active', nextDate, path: 'direct', verified: false })
const round = (no: number, date: string, amount: number): SpendingRound => ({ no, date, amount, state: 'left', edited: false })
const split = (id: string, rounds: SpendingRound[]): Spending => ({
  id, name: id, category: '', bought: rounds[0]!.date, amount: rounds.reduce((a, r) => a + r.amount, 0), currency: 'KRW', fxRate: null, fxBuffer: null,
  how: 'split', payBy: 'salary', count: rounds.length, fee: 0, interval: 'monthly', cancelled: false, rounds,
})
const state = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PHASES, targets: TARGETS, living: { food: 0, transit: 0, allowance: 0 }, livingItems: undefined as never,
  subscriptions: [sub('music', 10_000, '2026-11-20')], planChanges: [], spendings: [], accounts: [], balances: [], cards: [], ...over,
})

test('duePays: charges and rounds within the days, the soonest first, each with its D-day', () => {
  const st = state({ spendings: [split('desk', [round(1, '2026-11-12', 50_000), round(2, '2026-12-12', 50_000)])] })
  const from = new Date(2026, 10, 10)
  const due = duePays(st.subscriptions, st.planChanges, priced(st.settings), st.spendings!, from, 31)
  assert.deepEqual(due.map((d) => [d.kind, d.date.getMonth() + 1, d.date.getDate(), d.dday, d.krw]), [
    ['round', 11, 12, 2, 50_000],
    ['sub', 11, 20, 10, 10_000],
  ])
  // nothing past the window
  assert.ok(due.every((d) => d.dday <= 31))
  assert.equal(new Set(due.map((d) => d.key)).size, due.length, 'each line has its own key')
})

test('subsTrend: six months from the month, a plan change raises the sum from its month on', () => {
  const st = state({ planChanges: [{ id: 'c1', subId: 'music', effective: '2027-01-20', to: { amount: 15_000 }, note: '' }] })
  const tr = subsTrend(st, '2026-11')
  assert.deepEqual(tr.map((x) => x.ym), ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'])
  assert.equal(tr[0]!.v, 10_000)
  assert.equal(tr[1]!.v, 10_000)
  assert.equal(tr[3]!.v, 15_000)
  assert.equal(planChangeDelta(st, 'c1', '2027-02'), 5_000, 'the change adds its difference to the monthly sum')
  assert.equal(planChangeDelta(st, 'c1', '2026-11'), 0, 'before it takes effect it changes nothing')
})

test('homeTodos: the order and when each shows', () => {
  const base = { salaryWaiting: false, ym: '2026-11', thisYm: '2026-11', proposals: 0, openChecks: 0, short: false }
  assert.deepEqual(homeTodos(base), [])
  assert.deepEqual(homeTodos({ ...base, salaryWaiting: true, proposals: 2, openChecks: 1, short: true }), ['salary', 'ai', 'checks', 'short'])
  assert.deepEqual(homeTodos({ ...base, salaryWaiting: true, ym: '2026-12' }), [], 'a month ahead does not ask for its salary yet')
  assert.deepEqual(homeTodos({ ...base, salaryWaiting: true, ym: '2026-10' }), ['salary'], 'an earlier month still does')
})
