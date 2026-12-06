// spec 014 V-2 (W-2): what comes in in a month, and the month's money with it. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { monthMoney, type MonthState } from '@allot/core/calc'
import { DEFAULT_SETTINGS } from '@allot/core/data/defaults'
import type {
  AllocationTarget,
  IncomeExtra,
  IncomeItem,
  IncomeReceipt,
  LivingItem,
  Phase,
  Settings,
  Spending,
  Subscription,
} from '@allot/core/data/types'

const S: Settings = {
  ...DEFAULT_SETTINGS,
  netPay: 3_200_000,
  payDay: 25,
  transferDay: 26,
  subRound: 10_000,
  fxBuffer: 0,
}
const targets: AllocationTarget[] = [
  { id: 't-l', name: 'Living', kind: 'living' },
  { id: 't-s', name: 'Subs', kind: 'subscriptions' },
  { id: 't-f', name: 'Fixed', kind: 'fixed' },
  { id: 't-r', name: 'Rest', kind: 'remainder' },
] as AllocationTarget[]
const phases: Phase[] = [
  {
    id: 'p1',
    label: '1',
    name: 'P',
    from: '2026-01',
    to: null,
    amounts: { 't-f': 1_000_000 },
  } as Phase,
]
const livingItems: LivingItem[] = [
  { id: 'li', name: 'Food', amount: 500_000, code: 'food' } as LivingItem,
]
const subs: Subscription[] = [
  {
    id: 's1',
    name: 'Sub',
    category: 'tool',
    plan: 'Basic',
    amount: 12_000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    nextDate: '2026-11-10',
    path: 'direct',
    verified: false,
  } as Subscription,
]
const spendings: Spending[] = [
  {
    id: 'sp',
    name: 'Thing',
    amount: 300_000,
    currency: 'KRW',
    bought: '2026-11-03',
    how: 'lump',
    payBy: 'salary',
    cancelled: false,
    rounds: [{ no: 1, date: '2026-11-03', amount: 300_000, state: 'left' }],
  } as unknown as Spending,
]
const base = (over: Partial<MonthState> = {}): MonthState => ({
  settings: S,
  phases,
  targets,
  living: { food: 500_000, transit: 0, allowance: 0 },
  livingItems,
  subscriptions: subs,
  planChanges: [],
  spendings,
  currencies: [],
  ...over,
})
const item = (over: Partial<IncomeItem>): IncomeItem => ({
  id: 'i1',
  name: 'Side',
  cycle: 'monthly',
  month: null,
  day: 10,
  amount: 150_000,
  ...over,
})
const rc = (over: Partial<IncomeReceipt>): IncomeReceipt => ({
  id: `r${Math.random()}`,
  itemId: null,
  ym: '2026-11',
  amount: 0,
  ...over,
})

test('the difference goes to the remainder only: the other targets do not move', () => {
  const plain = monthMoney(base(), '2026-11')
  const st = base({
    incomes: [item({})],
    incomeReceipts: [rc({ amount: 3_260_000 }), rc({ itemId: 'i1', amount: 120_000 })],
    incomeExtras: [
      { id: 'x', date: '2026-11-12', name: 'Sold', amount: 45_000 } as IncomeExtra,
      { id: 'y', date: '2026-12-01', name: 'Later', amount: 9 } as IncomeExtra,
    ],
  })
  const m = monthMoney(st, '2026-11')
  assert.equal(m.income.expected, 3_350_000)
  assert.equal(m.income.total, 3_260_000 + 120_000 + 45_000)
  assert.equal(m.income.extraSum, 45_000)
  assert.equal(m.dist.remainder - plain.dist.remainder, 3_260_000 - 3_200_000 + 120_000 + 45_000)
  for (const r of m.dist.rows.filter((x) => x.kind !== 'remainder')) {
    assert.equal(
      r.amount,
      plain.dist.rows.find((p) => p.key === r.key)!.amount,
      `target ${r.key} unchanged`,
    )
  }
  assert.deepEqual(m.spend, plain.spend)
  assert.deepEqual(m.transfer, plain.transfer)
})

test('an income not yet received counts at its expected amount', () => {
  const m = monthMoney(base({ incomes: [item({})] }), '2026-11')
  const side = m.income.rows.find((r) => r.key === 'i1')!
  assert.equal(side.received, null)
  assert.equal(side.used, 150_000)
  assert.equal(side.diff, 0)
  assert.equal(m.income.total, 3_350_000)
  assert.equal(m.income.allReceived, false)
})

test('the what-if pay of the allocation page still wins over the incomes', () => {
  const st = base({ incomes: [item({})], incomeReceipts: [rc({ amount: 1 })] })
  assert.deepEqual(
    monthMoney(st, '2026-11', { pay: 2_000_000 }).dist,
    monthMoney(base(), '2026-11', { pay: 2_000_000 }).dist,
  )
})
