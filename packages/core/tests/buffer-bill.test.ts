// spec 027 R-1, D-1: a buffer use's one card payment (bufferBill) and the general state it gives (spendState).
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { bufferBill, spendState } from '../src/calc.ts'
import type { Card, Priced, Spending, SpendingRound } from '../src/data/types.ts'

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
  billingShift: 'before',
  currencies: [],
}
const none: ReadonlySet<string> = new Set()
const CARD: Card = { id: 'c1', name: 'Card', last4: '', accountId: 'acc', billingDay: 12 }
const round = (
  no: number,
  date: string,
  amount: number,
  state: SpendingRound['state'] = 'left',
) => ({
  no,
  date,
  amount,
  state,
  edited: false,
})
const buffer = (over: Partial<Spending> = {}): Spending => ({
  id: 's1',
  name: 'PC',
  category: 'home',
  bought: '2026-11-18',
  amount: 400_000,
  currency: 'KRW',
  fxRate: null,
  fxBuffer: null,
  how: 'buffer',
  payBy: 'card',
  count: 2,
  fee: 0,
  interval: null,
  cancelled: false,
  cardId: 'c1',
  refillFrom: '2026-12-25',
  rounds: [round(1, '2026-12-25', 200_000), round(2, '2027-01-25', 200_000)],
  ...over,
})

test('spec 027 D-1: a buffer use is one card payment — the card’s bill date for the day bought, the whole amount', () => {
  // bought 11-18 on a card billed on the 12th: the bill of 12-12 (a Saturday) moves to the business day before
  assert.deepEqual(bufferBill(buffer(), CARD, S, none), { date: '2026-12-11', amount: 400_000 })
  // without the weekend rule it stays on the 12th
  assert.deepEqual(bufferBill(buffer(), CARD, { ...S, billingShift: 'none' }, none), {
    date: '2026-12-12',
    amount: 400_000,
  })
})

test('spec 027 D-1: the payment counts the live rounds — a refill already paid counts, a cancelled one’s left ones not', () => {
  const paidOne = buffer({
    rounds: [round(1, '2026-12-25', 200_000, 'paid'), round(2, '2027-01-25', 200_000)],
  })
  assert.equal(bufferBill(paidOne, CARD, S, none)!.amount, 400_000)
  assert.equal(bufferBill({ ...paidOne, cancelled: true }, CARD, S, none)!.amount, 200_000)
})

test('spec 027 D-1: a spending that is not a buffer use has no buffer payment', () => {
  assert.equal(bufferBill(buffer({ how: 'installment' }), CARD, S, none), null)
  assert.equal(bufferBill(buffer({ how: 'lump' }), CARD, S, none), null)
})

test('spec 027 D-1: a buffer use is "billing" until its card payment, not until its first refill', () => {
  // between the purchase and the card payment (12-11): billing
  assert.equal(spendState(buffer(), '2026-12-01', S, none, CARD), 'billing')
  // after the card payment, before the first refill (12-25): no longer billing (it was, when the first refill counted)
  assert.equal(spendState(buffer(), '2026-12-20', S, none, CARD), 'planned')
})
