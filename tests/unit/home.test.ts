// spec 019 S-13, S-14 (W-10): the 현황's four numbers come from monthMoney alone — 들어옴 − 보냄 − 빠짐 = 여유, 보내고 남음
// = 들어옴 − 보냄, the subscription-account spendings are in the subscription transfer ('+지출 더함'), and 여유 below
// zero is '여유 부족'. Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { AllocationTarget, Phase, Settings, Spending, SpendingRound, Subscription } from '../../src/data/types'
import { monthMoney, type AccountState } from '../../src/lib/calc'
import { KIND_ICON, KIND_TONE, homeBar, homeFigures } from '../../src/lib/home'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 14, subRound: 10_000 }
const TARGETS: AllocationTarget[] = [
  { id: 't-l', name: 'Living', kind: 'living' },
  { id: 't-s', name: 'Subs', kind: 'subscriptions' },
  { id: 't-f', name: 'Fixed', kind: 'fixed' },
  { id: 't-r', name: 'Rest', kind: 'remainder' },
]
const PHASES: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-f': 1_000_000 } }]
const sub = (id: string, amount: number): Subscription =>
  ({ id, name: id, category: 'tool', plan: 'Basic', amount, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', nextDate: '2026-11-05', path: 'direct', verified: false })
const round = (date: string, amount: number): SpendingRound => ({ no: 1, date, amount, state: 'left', edited: false })
const lump = (id: string, payBy: Spending['payBy'], date: string, amount: number): Spending => ({
  id, name: id, category: '', bought: date, amount, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy, count: 1, fee: 0,
  interval: null, cancelled: false, rounds: [round(date, amount)],
})
const state = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PHASES, targets: TARGETS, living: { food: 500_000, transit: 100_000, allowance: 0 }, livingItems: undefined as never,
  subscriptions: [sub('s1', 25_000)], planChanges: [], spendings: [], accounts: [], balances: [], cards: [], ...over,
})

test('in − send − out = rest, and 보내고 남음 = in − send = rest + out', () => {
  for (const spendings of [[], [lump('salary', 'salary', '2026-11-10', 300_000)], [lump('big', 'salary', '2026-11-10', 2_000_000)]]) {
    const m = monthMoney(state({ spendings }), '2026-11')
    const f = homeFigures(m)
    assert.equal(f.in, m.income.total)
    assert.equal(f.in - f.send - f.out, f.rest)
    assert.equal(f.rest, m.dist.remainder, 'the screen shows the app\'s one 여유')
    assert.equal(f.left, f.in - f.send)
    assert.equal(f.out, m.spend.remainder)
    assert.equal(f.short, f.rest < 0)
  }
  // 3,000,000 − (600,000 living + 30,000 subs + 1,000,000 fixed) = 1,370,000 left; − 2,000,000 spent = −630,000 short
  const f = homeFigures(monthMoney(state({ spendings: [lump('big', 'salary', '2026-11-10', 2_000_000)] }), '2026-11'))
  assert.deepEqual([f.send, f.left, f.out, f.rest, f.short], [1_630_000, 1_370_000, 2_000_000, -630_000, true])
})

test('a spending paid from the subscription account is in the subscription transfer, not in 빠짐 (S-14 "+지출 더함")', () => {
  const plain = monthMoney(state(), '2026-11')
  const withSubs = monthMoney(state({ spendings: [lump('hub', 'subs', '2026-11-10', 40_000)] }), '2026-11')
  const [a, b] = [homeFigures(plain), homeFigures(withSubs)]
  assert.equal(b.subsSpend, 40_000)
  assert.equal(a.subsSpend, 0)
  assert.equal(b.out, 0, 'not taken off the remainder a second time')
  // the transfer: 25,000 → 30,000 alone, 65,000 → 70,000 with the spending
  assert.equal(b.send - a.send, 40_000)
  assert.equal(b.rest, a.rest - 40_000)
})

test('the bar: one part per label in order, then 지출 and 여유 (only above zero); parts add up to what goes out plus 여유', () => {
  const m = monthMoney(state({ spendings: [lump('salary', 'salary', '2026-11-10', 300_000)] }), '2026-11')
  const parts = homeBar(m)
  // rc2-10 item 3: by label — was ['living', 'spend', 'saving', 'rest'] by meaning (구독 and the month's spendings both 지출, 기타 저축)
  assert.deepEqual(parts.map((p) => p.key), ['living', 'subscriptions', 'other', 'spend', 'rest'])
  assert.deepEqual(parts.map((p) => p.value).slice(0, 4), [600_000, 30_000, 1_000_000, 300_000])
  const f = homeFigures(m)
  assert.equal(parts.reduce((a, p) => a + p.value, 0), f.send + f.out + f.rest)
  const short = homeBar(monthMoney(state({ spendings: [lump('big', 'salary', '2026-11-10', 2_000_000)] }), '2026-11'))
  assert.equal(short.some((p) => p.key === 'rest'), false)
})

test('every allocation kind has a meaning colour and a kit icon', () => {
  for (const k of ['living', 'subscriptions', 'fixed', 'saving', 'invest', 'remainder'] as const) {
    assert.ok(KIND_TONE[k])
    assert.ok(KIND_ICON[k])
  }
})

test('현황 and 돈의 흐름 group the bar and colour a row by one function: the label (rc2-10 item 3; was review rc2-r1 F-1 — a fixed target to an investment account was 투자)', async () => {
  const { flowAt, targetTone } = await import('../../src/lib/calc')
  const { rowTone } = await import('../../src/lib/home')
  // the reviewer's probe: living 500,000, a fixed 1,000,000 to an account in the invest group, net pay 3,000,000
  const accounts = [{ id: 'inv', name: 'Inv', role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: 'invest' as const, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {} }]
  const targets: AllocationTarget[] = [
    { id: 't-l', name: 'Living', kind: 'living' },
    { id: 't-f', name: 'Fixed', kind: 'fixed', accountId: 'inv' },
    { id: 't-r', name: 'Rest', kind: 'remainder' },
  ]
  const s = state({ targets, accounts, subscriptions: [], living: { food: 500_000, transit: 0, allowance: 0 } })
  const m = monthMoney(s, '2026-11')
  const bar: Record<string, number> = Object.fromEntries(homeBar(m).map((p) => [p.key, p.value]))
  const parts = flowAt(s, '2026-11').parts
  for (const k of Object.keys(parts) as (keyof typeof parts)[]) assert.equal(bar[k] ?? 0, parts[k], k)
  // was { living: 500,000, invest: 1,000,000, rest: 1,500,000 }
  assert.deepEqual(bar, { living: 500_000, other: 1_000_000, rest: 1_500_000 })
  // the rows of 이번 달 take the same tone as the map's cards: the label's
  const row = m.dist.rows.find((r) => r.key === 't-f')!
  assert.equal(rowTone(row, targets, accounts), 'out') // was 'invest'
  assert.equal(rowTone(row, targets, accounts), targetTone(targets[1]!, accounts))
  assert.equal(rowTone(row, [{ id: 't-f', accountId: null }], accounts), 'out') // was 'saving'
})
