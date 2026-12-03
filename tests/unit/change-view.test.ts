// spec 022 R-4: how a change reads in a line of 대기 중인 변경 and 변경 내역 — its area, its one before → after pair, when a
// proposal applies, what it does to 여유, and the search over what is loaded. Synthetic.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyWhen, areaOfTable, areasOf, changePair, inArea, matchesQuery, remainderEffect } from '../../src/lib/change-view'

const HIDDEN = new Set(['userId', 'seq', 'id'])

test('areas: a table belongs to one area; a set is under every area it touches; an unknown table is other', () => {
  assert.equal(areaOfTable('subscription'), 'spend')
  assert.equal(areaOfTable('allocation_target'), 'flow')
  assert.equal(areaOfTable('income_receipt'), 'income')
  assert.equal(areaOfTable('bank_account'), 'saving')
  assert.equal(areaOfTable('schedule_item'), 'events')
  assert.equal(areaOfTable('preference'), 'settings')
  assert.equal(areaOfTable('something_new'), 'other')
  assert.deepEqual(areasOf(['subscription', 'plan_change', 'bank_account']), ['spend', 'saving'])
  assert.equal(inArea(['subscription', 'bank_account'], 'saving'), true)
  assert.equal(inArea(['subscription'], 'saving'), false)
  assert.equal(inArea(['something_new'], 'all'), true)
})

test('pair: one field of one row before → after; several fields or rows are counted, not paired', () => {
  const up = { op: 'update' as const, before: { id: 'a', name: 'X', amount: 100 }, after: { id: 'a', name: 'X', amount: 200 } }
  assert.deepEqual(changePair([up], HIDDEN), { kind: 'pair', field: 'amount', b: 100, a: 200 })
  const two = { op: 'update' as const, before: { name: 'X', amount: 100 }, after: { name: 'Y', amount: 200 } }
  assert.deepEqual(changePair([two], HIDDEN), { kind: 'fields', n: 2 })
  assert.deepEqual(changePair([up, two], HIDDEN), { kind: 'rows', n: 2 })
  assert.equal(changePair([], HIDDEN), null)
  // a hidden field that moved (seq) does not count
  const seq = { op: 'update' as const, before: { seq: 1, amount: 1 }, after: { seq: 2, amount: 3 } }
  assert.deepEqual(changePair([seq], HIDDEN), { kind: 'pair', field: 'amount', b: 1, a: 3 })
})

test('pair: an added or removed row is told by its amount when it has one', () => {
  assert.deepEqual(changePair([{ op: 'insert', before: null, after: { name: 'X', amount: 50 } }], HIDDEN), { kind: 'insert', field: 'amount', a: 50 })
  assert.deepEqual(changePair([{ op: 'delete', before: { name: 'X', goal: 9 }, after: null }], HIDDEN), { kind: 'delete', field: 'goal', b: 9 })
  assert.deepEqual(changePair([{ op: 'insert', before: null, after: { text: 'call' } }], HIDDEN), { kind: 'insert' })
})

test('apply: a date or a month from the rows, else null (applies when confirmed)', () => {
  assert.deepEqual(applyWhen([{ table: 'plan_change', op: 'insert', before: null, after: { effective: '2027-01-15' } }]), { kind: 'from', at: '2027-01-15' })
  assert.deepEqual(applyWhen([{ table: 'account_transfer', op: 'update', before: {}, after: { fromYm: '2027-02' } }]), { kind: 'from', at: '2027-02' })
  assert.deepEqual(applyWhen([{ table: 'phase', op: 'insert', before: null, after: { from: '2027-03' } }]), { kind: 'from', at: '2027-03' })
  assert.deepEqual(applyWhen([{ table: 'month_adjust', op: 'delete', before: { ym: '2026-12' }, after: null }]), { kind: 'month', at: '2026-12' })
  assert.equal(applyWhen([{ table: 'subscription', op: 'update', before: { amount: 1 }, after: { amount: 2 } }]), null)
})

test('effect: the first month whose 여유 moves', () => {
  const m = (month: string, before: number, after: number) => ({ month, remainderKrw: { before, after } })
  assert.deepEqual(remainderEffect([m('2026-12', 10, 10), m('2027-01', 10, -5)]), { month: '2027-01', d: -15 })
  assert.equal(remainderEffect([m('2026-12', 10, 10)]), null)
})

test('search: text in any case, or digits without the money signs and commas', () => {
  assert.equal(matchesQuery(['구독 수정 · Music', '₩10,900'], 'music'), true)
  assert.equal(matchesQuery(['₩50,000'], '50000'), true)
  assert.equal(matchesQuery(['₩50,000'], '50,000'), true)
  assert.equal(matchesQuery(['₩50,000'], '60000'), false)
  assert.equal(matchesQuery(['anything'], '  '), true)
  assert.equal(matchesQuery(['a b'], 'zz'), false)
})
