// spec 018 S-2 (W-2, V-4): a card's usage period. With a first day, a purchase is billed on the first billing date after
// the usage period that holds it has ended; without one, on the billing day of the month after the purchase, as before.
// Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { planRounds, projectAccount, type AccountState } from '@allot/core/calc'
import { DEFAULT_SETTINGS } from '@allot/core/data/defaults'
import type { Account, AllocationTarget, Card, Settings, Spending } from '@allot/core/data/types'

const none: ReadonlySet<string> = new Set()
const S: Settings = {
  ...DEFAULT_SETTINGS,
  netPay: 3_000_000,
  payDay: 25,
  transferDay: 26,
  billingDay: 14,
}

test("projection: the bill of a buffer use leaves the account on the bill date of the card's usage period", () => {
  const acc = (id: string, over: Partial<Account> = {}): Account => ({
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
    ...over,
  })
  const pay = acc('pay', { buffer: 1_000_000 })
  const targets: AllocationTarget[] = [{ id: 'tr', name: 'Rest', kind: 'remainder' }]
  const use: Spending = {
    id: 's1',
    name: 'Desk',
    category: 'home',
    bought: '2026-11-05',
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
    refillFrom: '2027-01-25',
    rounds: planRounds(
      {
        bought: '2026-11-05',
        how: 'buffer',
        payBy: 'card',
        count: 2,
        principal: 400_000,
        refillFrom: '2027-01-25',
      },
      S,
      none,
    ),
  }
  const st = (c: Card): AccountState => ({
    settings: S,
    phases: [],
    targets,
    living: { food: 0, transit: 0, allowance: 0 },
    livingItems: [],
    subscriptions: [],
    planChanges: [],
    spendings: [use],
    accounts: [pay],
    cards: [c],
    balances: [{ id: 'b1', accountId: 'pay', date: '2026-11-01', amount: 1_000_000 }],
  })
  const out = (c: Card) =>
    projectAccount(pay, st(c), none, '2026-11', 3)!.map((x) => [x.ym, x.outflow])
  const c1: Card = {
    id: 'c1',
    name: 'Card',
    last4: '',
    accountId: 'pay',
    billingDay: 25,
    usageFrom: null,
  }
  // no first day: bought in November, billed on December 25th
  assert.deepEqual(out(c1), [
    ['2026-11', 0],
    ['2026-12', 400_000],
    ['2027-01', 0],
  ])
  assert.deepEqual(out({ ...c1, usageFrom: undefined }), [
    ['2026-11', 0],
    ['2026-12', 400_000],
    ['2027-01', 0],
  ])
  // first day 12: November 5th is in the period that ends on November 11th, billed on November 25th
  assert.deepEqual(out({ ...c1, usageFrom: 12 }), [
    ['2026-11', 400_000],
    ['2026-12', 0],
    ['2027-01', 0],
  ])
  // first day 28: the period October 28th … November 27th is billed on December 25th
  assert.deepEqual(out({ ...c1, usageFrom: 28 }), [
    ['2026-11', 0],
    ['2026-12', 400_000],
    ['2027-01', 0],
  ])
})
