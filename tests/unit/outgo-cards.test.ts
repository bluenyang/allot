// spec 019 S-35 (W-20): the outgo card's request body — its kinds, one source, a deposit card's account, the items as
// they are kept (each once; none for a deposit card). The user's two rules (one item in one card, an item with its own
// paying account only in a card of that account) are checked against the database: tests/api/w20.mjs.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { outgoCard as body, outgoItemsOf } from '../../server/validation'

const R = { kind: 'regular', name: 'Monthly bills', sourceAccountId: 'acc-1', items: [{ type: 'subscription', id: 's1' }, { type: 'living', id: 'l1' }] }

test('outgo card body: each kind with one source passes', () => {
  assert.equal(body.safeParse(R).success, true)
  assert.equal(body.safeParse({ ...R, kind: 'general', items: [{ type: 'card', id: 'c1' }, { type: 'spending', id: 'sp1' }] }).success, true)
  assert.equal(body.safeParse({ kind: 'deposit', name: 'Term savings', sourceAccountId: 'acc-1', depositAccountId: 'acc-2' }).success, true)
  const { sourceAccountId: _a, ...noAcc } = R
  assert.equal(body.safeParse({ ...noAcc, sourceIncome: 'salary' }).success, true)
  assert.equal(body.safeParse({ ...noAcc, sourceIncome: 'income-1', icon: 'k-home' }).success, true)
  assert.equal(body.safeParse({ ...R, items: [] }).success, true)
  const { items: _i, ...noItems } = R
  assert.equal(body.safeParse(noItems).success, true, 'items left out: an update keeps the saved ones')
})

test('outgo card body: it hangs off exactly one card; a deposit card names its account', () => {
  const { sourceAccountId: _a, ...none } = R
  assert.equal(body.safeParse(none).error?.issues[0]?.message, 'outgoOneSource')
  assert.equal(body.safeParse({ ...R, sourceIncome: 'salary' }).error?.issues[0]?.message, 'outgoOneSource')
  assert.equal(body.safeParse({ kind: 'deposit', name: 'Term savings', sourceAccountId: 'acc-1' }).error?.issues[0]?.message, 'outgoDepositAccount')
  for (const bad of [{ kind: 'other' }, { name: '' }, { items: [{ type: 'transfer', id: 'x' }] }]) assert.equal(body.safeParse({ ...R, ...bad }).success, false, JSON.stringify(bad))
})

test('outgo card items as kept: each once, in order; a deposit card keeps none', () => {
  assert.deepEqual(outgoItemsOf({ kind: 'regular', items: [{ type: 'living', id: 'a' }, { type: 'subscription', id: 'b' }, { type: 'living', id: 'a' }] }),
    [{ type: 'living', id: 'a' }, { type: 'subscription', id: 'b' }])
  assert.deepEqual(outgoItemsOf({ kind: 'deposit', items: [{ type: 'living', id: 'a' }] }), [])
  assert.deepEqual(outgoItemsOf({ kind: 'general' }), [])
})
