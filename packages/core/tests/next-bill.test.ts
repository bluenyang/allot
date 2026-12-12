// spec 027 R-2, D-2: the next bill of the cards an account pays — its date, what it takes, what the account holds.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { nextBill, type AccountState } from '../src/calc.ts'
import type { Account, Card, Priced, Spending } from '../src/data/types.ts'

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
const bills = acc('bills')
const CARD: Card = { id: 'c1', name: 'Card', last4: '', accountId: 'bills', billingDay: 12 }
// 300,000 on the card, billed on 12-12 (the bill counts with November's pay, so its money comes in on 11-26)
const tv: Spending = {
  id: 's1',
  name: 'TV',
  category: 'home',
  bought: '2026-11-20',
  amount: 300_000,
  currency: 'KRW',
  fxRate: null,
  fxBuffer: null,
  how: 'lump',
  payBy: 'card',
  count: 1,
  fee: 0,
  interval: null,
  cancelled: false,
  cardId: 'c1',
  refillFrom: null,
  rounds: [{ no: 1, date: '2026-12-12', amount: 300_000, state: 'left', edited: false }],
}
const state = (balances: AccountState['balances'], cards: Card[] = [CARD]): AccountState => ({
  settings: S,
  phases: [{ id: 'p', label: '', name: 'p', from: '2026-01', to: null, amounts: {} }],
  targets: [{ id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'bills' }],
  living: { food: 0, transit: 0, allowance: 0 },
  livingItems: [],
  subscriptions: [],
  planChanges: [],
  spendings: [tv],
  accounts: [bills],
  balances,
  cards,
})

test('spec 027 D-2: an account paying no card has no next bill', () => {
  assert.equal(nextBill(bills, state([], []), none, '2026-12-01'), null)
})

test('spec 027 D-2: the next bill is the card’s billing day on or after today; need = the card bills that day', () => {
  const b = nextBill(bills, state([]), none, '2026-12-01')!
  assert.equal(b.date, '2026-12-12')
  assert.equal(b.need, 300_000)
  // on the bill's day itself it is still the next one; the day after, the next month's
  assert.equal(nextBill(bills, state([]), none, '2026-12-12')!.date, '2026-12-12')
  assert.deepEqual(nextBill(bills, state([]), none, '2026-12-13'), {
    date: '2027-01-12',
    need: 0,
    have: nextBill(bills, state([]), none, '2026-12-13')!.have,
  })
})

test('spec 027 D-2: have counts from the last record before the bill, money in that day included, the bill not', () => {
  // a record on 12-05: nothing moves between it and the bill but the bill itself
  assert.equal(
    nextBill(
      bills,
      state([{ id: 'b', accountId: 'bills', date: '2026-12-05', amount: 500_000 }]),
      none,
      '2026-12-01',
    )!.have,
    500_000,
  )
  // a record before November's transfer: what came in on 11-26 counts
  const early = nextBill(
    bills,
    state([{ id: 'b', accountId: 'bills', date: '2026-11-20', amount: 0 }]),
    none,
    '2026-12-01',
  )!
  // the remainder of November (3,000,000, the bill's money with it) came in on 11-26
  assert.equal(early.have, 3_000_000)
  // a record written on the bill's day or later does not count for it
  assert.equal(
    nextBill(
      bills,
      state([{ id: 'b', accountId: 'bills', date: '2026-12-12', amount: 9_000_000 }]),
      none,
      '2026-12-01',
    )!.have,
    0,
  )
})

test('spec 027 D-2: with no record the bill’s month starts at 0 (spec 026’s rule)', () => {
  // December's own money comes on 12-26, after the bill: nothing before it in December
  assert.equal(nextBill(bills, state([]), none, '2026-12-01')!.have, 0)
})

test('spec 027 D-2: the billing rule moves the date — a Saturday bill moves to the Friday before', () => {
  const st = { ...state([]), settings: { ...S, billingShift: 'before' as const } }
  assert.equal(nextBill(bills, st, none, '2026-12-01')!.date, '2026-12-11')
})
