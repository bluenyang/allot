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

test('spec 027 D-2: the next bill is the earliest day on or after today a card bill leaves; need = those bills', () => {
  const b = nextBill(bills, state([]), none, '2026-12-01')!
  assert.equal(b.date, '2026-12-12')
  assert.equal(b.need, 300_000)
  // on the bill's day itself it is still the next one; after it nothing is billed to the account in the window
  assert.equal(nextBill(bills, state([]), none, '2026-12-12')!.date, '2026-12-12')
  assert.equal(nextBill(bills, state([]), none, '2026-12-13'), null)
})

test('spec 027 D-2: a card with nothing billed does not hide another card’s bill (the user, 2026-12-13)', () => {
  const c2: Card = { id: 'c2', name: 'Other', last4: '', accountId: 'bills', billingDay: 5 }
  const b = nextBill(bills, state([], [CARD, c2]), none, '2026-12-01')!
  assert.deepEqual([b.date, b.need], ['2026-12-12', 300_000])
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

test('spec 027 D-2: with no record the bill’s month starts at 0 (spec 026’s rule) and it is not recorded', () => {
  // December's own money comes on 12-26, after the bill: nothing before it in December
  const b = nextBill(bills, state([]), none, '2026-12-01')!
  assert.deepEqual([b.have, b.recorded], [0, false])
  const r = nextBill(
    bills,
    state([{ id: 'b', accountId: 'bills', date: '2026-12-05', amount: 1 }]),
    none,
    '2026-12-01',
  )!
  assert.equal(r.recorded, true)
})

test('spec 027 D-2: a buffer use’s payment is a bill on its card’s bill date, moved by the billing rule', () => {
  const buf: Spending = {
    ...tv,
    id: 's2',
    how: 'buffer',
    count: 2,
    bought: '2026-11-18',
    refillFrom: '2026-12-25',
    rounds: [
      { no: 1, date: '2026-12-25', amount: 200_000, state: 'left', edited: false },
      { no: 2, date: '2027-01-25', amount: 200_000, state: 'left', edited: false },
    ],
  }
  // 12-12 is a Saturday: with the rule 'before' the payment (and so the bill) is on 12-11
  const st = { ...state([]), spendings: [buf], settings: { ...S, billingShift: 'before' as const } }
  assert.deepEqual(
    (({ date, need }) => ({ date, need }))(nextBill(bills, st, none, '2026-12-01')!),
    { date: '2026-12-11', need: 400_000 },
  )
})
