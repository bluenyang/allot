// spec 020 D-3: the spending sums of a calendar month, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { spendingIn } from '@allot/core/calc'
import type { Spending, SpendingRound } from '@allot/core/data/types'

function spending(over: Partial<Spending>): Spending {
  return {
    id: 'x',
    name: 'n',
    category: 'life',
    bought: '2026-11-18',
    amount: 0,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'lump',
    payBy: 'salary',
    count: 1,
    fee: 0,
    interval: null,
    cancelled: false,
    rounds: [],
    ...over,
  }
}
const round = (
  no: number,
  date: string,
  amount: number,
  state: SpendingRound['state'] = 'left',
): SpendingRound => ({ no, date, amount, state, edited: false })

test('spendingIn: calendar month, split by account and kind, merged and cancelled-left leave out', () => {
  const lump = spending({
    id: 'a',
    how: 'lump',
    payBy: 'card',
    rounds: [round(1, '2026-12-16', 100_000)],
  })
  const inst = spending({
    id: 'b',
    how: 'installment',
    payBy: 'card',
    count: 3,
    rounds: [
      round(1, '2026-12-16', 30_000),
      round(2, '2027-01-16', 30_000),
      round(3, '2027-02-16', 30_000),
    ],
  })
  const sub = spending({
    id: 'c',
    how: 'lump',
    payBy: 'subs',
    rounds: [round(1, '2026-12-31', 67_620)],
  })
  const sal = spending({
    id: 'd',
    how: 'split',
    payBy: 'salary',
    count: 2,
    rounds: [round(1, '2026-12-01', 5_000), round(2, '2026-12-15', 7_000)],
  })
  const merged = spending({
    id: 'e',
    how: 'installment',
    payBy: 'card',
    count: 2,
    rounds: [round(1, '2026-12-16', 999, 'merged'), round(2, '2026-12-16', 888)],
  })
  const dec = spendingIn([lump, inst, sub, sal, merged], '2026-12')
  assert.equal(dec.subs, 67_620)
  assert.equal(dec.general, 100_000)
  assert.equal(dec.installment, 30_000 + 5_000 + 7_000 + 888)
  assert.equal(dec.remainder, 100_000 + 30_000 + 12_000 + 888)
  assert.equal(dec.items.length, 6)
  assert.equal(spendingIn([lump, inst, sub, sal, merged], '2027-01').remainder, 30_000)
  assert.equal(spendingIn([lump, inst, sub, sal, merged], '2026-11').items.length, 0)
})

test('spendingIn: a cancelled spending keeps its paid rounds and drops its left ones', () => {
  const c = spending({
    cancelled: true,
    how: 'installment',
    payBy: 'card',
    count: 3,
    rounds: [
      round(1, '2026-12-16', 40_000, 'paid'),
      round(2, '2027-01-16', 40_000),
      round(3, '2027-02-16', 40_000),
    ],
  })
  assert.equal(spendingIn([c], '2026-12').remainder, 40_000)
  assert.equal(spendingIn([c], '2027-01').remainder, 0)
  assert.equal(spendingIn([c], '2027-02').items.length, 0)
  const subsC = spending({
    cancelled: true,
    payBy: 'subs',
    rounds: [round(1, '2026-12-05', 9_000)],
  })
  assert.equal(spendingIn([subsC], '2026-12').subs, 0)
})
