// spec 019 S-24 (W-17): a regular transfer's icon, by S-19's rule — a kit name of 1..40 characters or null; a body
// without it (every client up to rc.2) passes and carries none; the map draws its own icon, else the icon of the account
// it goes to (its own, else its kind's). No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as v from '../../server/validation'
import { transferDefault, transferIcon } from '../../src/lib/icon-pick'

const X = { name: 'X', fromAccountId: 'a', toAccountId: 'b', amount: 1000, day: 5, fromYm: '2026-11' }

test('an old transfer body passes without the icon and carries none', () => {
  assert.equal('icon' in v.transfer.parse(X), false)
})

test('the icon: any name of 1..40 characters, or null; nothing else is refused', () => {
  for (const icon of ['plane', 'k-home', 'no-such-icon', 'x'.repeat(40)]) assert.equal(v.transfer.parse({ ...X, icon }).icon, icon)
  assert.equal(v.transfer.parse({ ...X, icon: null }).icon, null)
  for (const icon of ['', '   ', 'x'.repeat(41)]) assert.equal(v.transfer.safeParse({ ...X, icon }).success, false, JSON.stringify(icon))
})

test('drawn: its own icon, else the receiving account\'s own, else that account\'s kind', () => {
  assert.equal(transferIcon({ icon: 'plane' }, { group: null, icon: 'car' }), 'plane')
  assert.equal(transferIcon({ icon: 'home' }, undefined), 'k-home')
  assert.equal(transferIcon({ icon: null }, { group: null, icon: 'car' }), 'car')
  assert.equal(transferIcon({ icon: 'bogus' }, { group: 'saving', icon: null }), 'piggy')
  assert.equal(transferIcon({}, { group: 'invest' }), 'trend')
  assert.equal(transferIcon(undefined, { group: null }), 'wallet')
  assert.equal(transferDefault({ group: null, icon: 'bogus' }), 'wallet')
  assert.equal(transferDefault(undefined), 'wallet')
})
