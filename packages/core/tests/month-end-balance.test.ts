// spec 026 R-2, D-2: the balance at the end of a month, from the last record up to that month, or from 0 without one.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { monthEndBalance, projectAccount, type AccountState } from '../src/calc.ts'
import type { Account, AllocationTarget, Priced } from '../src/data/types.ts'

const S: Priced = {
  netPay: 3_000_000,
  fxRate: 1400,
  fxBuffer: 0,
  payDay: 25,
  transferDay: 26,
  billingDay: 16,
  subRound: 10_000,
  payShift: 'none',
  transferShift: 'none',
  billingShift: 'none',
  currencies: [],
}
const none: ReadonlySet<string> = new Set()
const acc = (id: string): Account => ({
  id,
  name: id,
  role: '',
  inflow: '',
  outflow: '',
  buffer: 0,
  goal: null,
  annualLimit: null,
  use: 'other',
  amount: 0,
  ratio: null,
  from: null,
  stopFrom: null,
  goalAck: null,
  amounts: {},
})
// 200,000 a month comes into `fixed` on the 26th; a regular transfer takes 500,000 out of it on the 10th
const T: AllocationTarget[] = [
  { id: 'tf', name: 'Fixed', kind: 'fixed', accountId: 'fixed' },
  { id: 'tr', name: 'Rest', kind: 'remainder' },
]
const fixed = acc('fixed')
const other = acc('other')
const state = (balances: AccountState['balances']): AccountState => ({
  settings: S,
  phases: [{ id: 'p', label: '', name: 'p', from: '2026-01', to: null, amounts: { tf: 200_000 } }],
  targets: T,
  living: { food: 0, transit: 0, allowance: 0 },
  livingItems: [],
  subscriptions: [],
  planChanges: [],
  spendings: [],
  accounts: [fixed, other],
  balances,
  cards: [],
  transfers: [
    {
      id: 'x',
      name: 'out',
      fromAccountId: 'fixed',
      toAccountId: 'other',
      amount: 500_000,
      day: 10,
      fromYm: '2026-01',
      stopYm: null,
      shift: 'none',
      note: '',
      icon: null,
    },
  ],
})

test('spec 026 D-2: without a record the month starts at 0 — in 200,000, out 500,000: −300,000', () => {
  assert.equal(monthEndBalance(fixed, state([]), none, '2026-12'), -300_000)
})

test('spec 026 D-2: with a record in the month, the same as the account sheet’s forecast', () => {
  const st = state([{ id: 'b', accountId: 'fixed', date: '2026-12-05', amount: 800_000 }])
  const sheet = projectAccount(fixed, st, none, '2026-12', 1)![0]!.end
  // 800,000 on the 5th, −500,000 on the 10th, +200,000 on the 26th
  assert.equal(sheet, 500_000)
  assert.equal(monthEndBalance(fixed, st, none, '2026-12'), sheet)
  // a later month counts on from it: −300,000 a month
  assert.equal(monthEndBalance(fixed, st, none, '2027-02'), -100_000)
})

test('spec 026 D-2: a record written after the month does not reach back; the month counts from 0', () => {
  const st = state([{ id: 'b', accountId: 'fixed', date: '2027-01-05', amount: 800_000 }])
  assert.equal(monthEndBalance(fixed, st, none, '2026-12'), -300_000)
  // the sheet's forecast for that month would have held the later record's amount
  assert.equal(projectAccount(fixed, st, none, '2026-12', 1)![0]!.end, 800_000)
})

test('spec 026 R-1: a record below zero counts on as it is', () => {
  const st = state([{ id: 'b', accountId: 'fixed', date: '2026-12-01', amount: -50_000 }])
  assert.equal(monthEndBalance(fixed, st, none, '2026-12'), -350_000)
})

test('spec 026 D-2: of two records the last one up to the month counts; the account the transfer reaches gets it', () => {
  const st = state([
    { id: 'a', accountId: 'fixed', date: '2026-11-01', amount: 9_000_000 },
    { id: 'b', accountId: 'fixed', date: '2026-12-11', amount: 100_000 },
  ])
  assert.equal(monthEndBalance(fixed, st, none, '2026-12'), 300_000)
  assert.equal(monthEndBalance(other, st, none, '2026-12'), 500_000)
})
