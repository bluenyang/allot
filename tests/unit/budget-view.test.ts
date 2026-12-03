// spec 022 R-4, R-7 (inventory B G8, G9): the pure helpers of the rebuilt Living, Savings and Investment screens, no
// database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupCsvRows, livingCsvRows, nearestEvent, weightsNow, type GroupCsvHead, type LivingCsvHead } from '../../src/lib/budget-view'
import type { Account, Balance, LivingItem } from '../../src/data/types'

const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: 'invest', amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const bal = (accountId: string, date: string, amount: number): Balance => ({ id: `${accountId}-${date}`, accountId, date, amount })

test('weights now: each last record over the records added up; target = the ratio over the ratios', () => {
  const items = [acc('a', { ratio: 0.6 }), acc('b', { ratio: 0.25 }), acc('c', { ratio: 0.15 })]
  const balances = [bal('a', '2026-10-01', 1_000_000), bal('a', '2026-11-01', 6_200_000), bal('b', '2026-11-01', 2_400_000), bal('c', '2026-11-02', 1_400_000)]
  const w = weightsNow(items, balances, 'ratio')
  assert.deepEqual(w.missing, [])
  assert.deepEqual(w.rows.map((r) => [r.id, r.now, r.target]), [['a', 62, 60], ['b', 24, 25], ['c', 14, 15]])
  assert.deepEqual(w.gap, { id: 'a', pp: 2 })
})

test('weights now: a missing record tells no share; the amount split has no target', () => {
  const items = [acc('a', { ratio: 0.5 }), acc('b', { ratio: 0.5 })]
  const w = weightsNow(items, [bal('a', '2026-11-01', 100)], 'ratio')
  assert.deepEqual(w.missing, ['b'])
  assert.ok(w.rows.every((r) => r.now === null))
  assert.deepEqual(w.rows.map((r) => r.target), [50, 50])
  assert.equal(w.gap, null)
  const amt = weightsNow(items, [bal('a', '2026-11-01', 100), bal('b', '2026-11-01', 300)], 'amount')
  assert.deepEqual(amt.rows.map((r) => [r.now, r.target]), [[25, null], [75, null]])
  assert.equal(amt.gap, null)
})

test('weights now: a ratio sum under 100% is shared among the items; all balances 0 tell nothing', () => {
  const items = [acc('a', { ratio: 0.3 }), acc('b', { ratio: 0.6 })]
  const w = weightsNow(items, [bal('a', '2026-11-01', 0), bal('b', '2026-11-01', 0)], 'ratio')
  assert.deepEqual(w.rows.map((r) => [r.now, r.target]), [[null, 33.3], [null, 66.7]])
  assert.equal(weightsNow([], [], 'ratio').gap, null)
})

test('nearest event: the earliest month from the month shown on', () => {
  const list = [
    { id: 'a', ym: '2026-10', kind: 'goal' as const, amount: 1 },
    { id: 'b', ym: '2027-04', kind: 'maturity' as const, amount: 2 },
    { id: 'c', ym: '2027-02', kind: 'goal' as const, amount: 3 },
  ]
  assert.equal(nearestEvent(list, '2026-12')?.id, 'c')
  assert.equal(nearestEvent(list, '2026-10')?.id, 'a')
  assert.equal(nearestEvent(list, '2027-05'), null)
})

test('group CSV: a head row, the stored fields as they are, the ratio in percent, empty cells for none', () => {
  const head: GroupCsvHead = { name: 'n', kind: 'k', bank: 'b', last4: 'l', amount: 'a', ratio: 'r', month: 'm', from: 'f', stop: 's', rate: 'ra', term: 't', goal: 'g', limit: 'li', afterMaturity: 'am', balance: 'bl', end: 'e', note: 'no' }
  const a = acc('x', { name: 'Item', kind: 'fixed', bank: 'Bank', last4: '1234', amount: 300_000, ratio: 0.3333, from: '2026-01', rate: '3%', term: '12개월', goal: 3_600_000, afterMaturity: 'keep', note: 'memo' })
  const rows = groupCsvRows(head, [{ account: a, amount: 300_000.4, balance: 900_000, end: 1_200_000.6 }, { account: acc('y'), amount: 0, balance: null, end: null }])
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0], ['n', 'k', 'b', 'l', 'a', 'r', 'm', 'f', 's', 'ra', 't', 'g', 'li', 'am', 'bl', 'e', 'no'])
  assert.deepEqual(rows[1], ['Item', 'fixed', 'Bank', '1234', 300_000, 33.33, 300_000, '2026-01', '', '3%', '12개월', 3_600_000, null, 'keep', 900_000, 1_200_001, 'memo'])
  assert.deepEqual(rows[2], ['y', '', '', '', 0, null, 0, '', '', '', '', null, null, '', null, null, ''])
})

test('living CSV: a head row, then each item with what it sends in the month', () => {
  const head: LivingCsvHead = { name: 'n', kind: 'k', method: 'm', amount: 'a', month: 'mo', from: 'f', note: 'no' }
  const item: LivingItem = { id: 'i', name: 'Food', kind: 'food', payMethod: 'card', amount: 400_000, from: null, code: null, amounts: {} }
  assert.deepEqual(livingCsvRows(head, [{ item, amount: 0 }]), [['n', 'k', 'm', 'a', 'mo', 'f', 'no'], ['Food', 'food', 'card', 400_000, 0, '', '']])
})
