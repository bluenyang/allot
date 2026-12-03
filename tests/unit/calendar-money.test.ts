// spec 022 R-7 (일정): the calendar's events carry the money the 일정 screen shows — the salary and the regular incomes
// with what came in, money that came in once, the split with what the month sends, the subscription charges and spending
// rounds with their actual amounts, and what starts or stops sending. Made-up names and amounts only.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test, beforeEach } from 'node:test'
import { store } from '../../src/lib/store'
import { calendarCsvRows, calendarEvents, calTone } from '../../src/lib/calendar-events'
import { monthMoney } from '../../src/lib/calc'
import { homeFigures } from '../../src/lib/home'
import type { Spending, Subscription } from '../../src/data/types'

const SEP = ['2026-09-01', '2026-10-01'] as const

beforeEach(() => {
  Object.assign(store, {
    holidaySets: [{ id: 'kr', name: 'kr', enabled: false, builtin: 'kr', rules: [] }],
    incomes: [], incomeReceipts: [], incomeExtras: [], subscriptions: [], planChanges: [], spendings: [], actuals: [],
    targets: [], phases: [], accounts: [], cards: [], transfers: [], schedules: [], monthAdjusts: [], outgoCards: [],
  })
  Object.assign(store.settings, { netPay: 3000000, payDay: 10, transferDay: 11, billingDay: 14, payShift: 'none', transferShift: 'none', billingShift: 'none', monthBasis: 'calendar' })
})

test('the salary shows its expected amount, then what came in for it', () => {
  const pay = () => calendarEvents(...SEP).find((e) => e.kind === 'pay')!
  assert.deepEqual([pay().date, pay().krw, pay().state, pay().ym], ['2026-09-10', 3000000, 'expected', '2026-09'])
  store.incomeReceipts = [{ id: 'r1', itemId: null, ym: '2026-09', amount: 2900000 }]
  assert.deepEqual([pay().krw, pay().expected, pay().state], [2900000, 3000000, 'received'])
  assert.equal(calTone('pay'), 'in')
})

test('a regular income on its day (a yearly one in its month only) and money that came in once', () => {
  store.incomes = [
    { id: 'm', name: 'Side job', cycle: 'monthly', day: 20, amount: 100000 },
    { id: 'y', name: 'Bonus', cycle: 'yearly', month: 10, day: 5, amount: 500000 },
  ]
  store.incomeExtras = [{ id: 'x', date: '2026-09-15', name: 'Refund', amount: 30000 }]
  store.incomeReceipts = [{ id: 'r', itemId: 'm', ym: '2026-09', amount: 120000 }]
  const sep = calendarEvents(...SEP).filter((e) => e.kind === 'income' || e.kind === 'extra')
  assert.deepEqual(sep.map((e) => [e.date, e.kind, e.name, e.krw, e.state]), [['2026-09-15', 'extra', 'Refund', 30000, 'received'], ['2026-09-20', 'income', 'Side job', 120000, 'received']])
  const oct = calendarEvents('2026-10-01', '2026-11-01').filter((e) => e.kind === 'income')
  assert.deepEqual(oct.map((e) => [e.date, e.name, e.krw, e.state]), [['2026-10-05', 'Bonus', 500000, 'expected'], ['2026-10-20', 'Side job', 100000, 'expected']])
  assert.deepEqual(oct.map((e) => e.ref), [{ list: 'incomes', id: 'y' }, { list: 'incomes', id: 'm' }])
})

test("the split carries what the month sends: 현황's 보냄, the same number", () => {
  store.accounts = [{ id: 'a1', name: 'Savings box', role: '', inflow: '', outflow: '' }]
  store.targets = [{ id: 't1', name: 'Fixed', kind: 'fixed', accountId: 'a1' }]
  store.phases = [{ id: 'p1', label: '1', name: 'Phase', from: '2026-01', to: null, amounts: { t1: 400000 } }]
  const split = calendarEvents(...SEP).find((e) => e.kind === 'transfer')!
  const send = homeFigures(monthMoney(store, '2026-09')).send
  assert.ok(send > 0)
  assert.deepEqual([split.date, split.krw, split.ref], ['2026-09-11', send, { list: 'split', id: '2026-09' }])
  assert.equal(calTone('transfer'), 'send')
})

test('what starts or stops sending is a plan on the transfer date of its month', () => {
  store.phases = [{ id: 'p2', label: '2', name: 'Second', from: '2026-10', to: null, amounts: {} }]
  store.targets = [{ id: 't', name: 'Trip', kind: 'fixed', fromYm: '2026-10', stopYm: '2027-01' }]
  store.accounts = [{ id: 'a', name: 'Deposit', role: '', inflow: '', outflow: '', group: 'saving', amount: 100000, from: '2026-10', stopFrom: '2026-12' }]
  const plans = (from: string, to: string) => calendarEvents(from, to).filter((e) => e.kind === 'plan').map((e) => [e.date, e.name, e.state, e.ref?.list])
  assert.deepEqual(plans('2026-10-01', '2026-11-01'), [
    ['2026-10-11', 'Second 시작', 'starts', 'phases'], ['2026-10-11', 'Trip 보내기 시작', 'starts', 'targets'], ['2026-10-11', 'Deposit 보내기 시작', 'starts', 'accounts'],
  ])
  assert.deepEqual(plans('2026-12-01', '2027-02-01'), [['2026-12-11', 'Deposit 보내기 멈춤', 'stops', 'accounts'], ['2027-01-11', 'Trip 보내기 멈춤', 'stops', 'targets']])
  assert.equal(calTone('plan'), 'plan')
})

const sub = (): Subscription => ({
  id: 's', name: 'Music', category: 'content', nextDate: '2026-09-05', path: 'direct', verified: false,
  plan: 'basic', amount: 10000, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active',
})

test("a charge shows its actual amount when one is written down, and 'due' once its day passed with none", () => {
  store.subscriptions = [sub()]
  store.actuals = [{ id: 'x', subject: 'sub', subId: 's', ym: '2026-09', amount: 11000, source: 'manual' }]
  const at = (from: string, to: string, today?: string) => calendarEvents(from, to, today).filter((e) => e.kind === 'sub').map((e) => [e.date, e.krw, e.expected, e.state])
  assert.deepEqual(at(...SEP), [['2026-09-05', 11000, 10000, 'actual']])
  assert.deepEqual(at('2026-10-01', '2026-11-01', '2026-10-20'), [['2026-10-05', 10000, undefined, 'due']])
  assert.deepEqual(at('2026-10-01', '2026-11-01'), [['2026-10-05', 10000, undefined, 'expected']])
})

test('a paid round stays on the calendar as paid; a round with an actual shows it', () => {
  const sp: Spending = {
    id: 'sp', name: 'Laptop', category: 'tool', bought: '2026-08-20', amount: 300000, currency: 'KRW', fxRate: null, fxBuffer: null,
    how: 'split', payBy: 'card', count: 3, fee: 0, interval: 'monthly', cancelled: false,
    rounds: [
      { no: 1, date: '2026-09-14', amount: 100000, state: 'paid', edited: false },
      { no: 2, date: '2026-10-14', amount: 100000, state: 'left', edited: false },
      { no: 3, date: '2026-11-14', amount: 100000, state: 'left', edited: false },
    ],
  }
  store.spendings = [sp]
  store.actuals = [{ id: 'y', subject: 'round', spendingId: 'sp', roundNo: 2, amount: 99000, source: 'manual' }]
  const rounds = calendarEvents('2026-09-01', '2026-12-01', '2026-11-20').filter((e) => e.kind === 'spend').map((e) => [e.date, e.krw, e.state])
  assert.deepEqual(rounds, [['2026-09-14', 100000, 'paid'], ['2026-10-14', 99000, 'actual'], ['2026-11-14', 100000, 'due']])
})

test('the CSV has one row per event, amounts as whole won', () => {
  const rows = calendarCsvRows(
    { date: 'date', kind: 'kind', name: 'name', amount: 'amount', expected: 'expected', state: 'state' },
    [{ date: '2026-09-10', title: 'Pay', kind: 'pay', krw: 2900000.4, expected: 3000000, state: 'received' }, { date: '2026-09-21', title: 'Holiday', kind: 'holiday' }],
    { kind: (k) => k, state: (s) => s },
  )
  assert.deepEqual(rows, [['date', 'kind', 'name', 'amount', 'expected', 'state'], ['2026-09-10', 'pay', 'Pay', 2900000, 3000000, 'received'], ['2026-09-21', 'holiday', 'Holiday', '', '', '']])
})
