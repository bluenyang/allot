// spec 019 S-19, S-22 (W-13, W-15): which icon the screens draw for an account and a target. The picker's 39 kit names
// (the kit's `home` is drawn with the app's `k-home`); a stored name outside them shows the default of its kind; a
// target with none of its own takes its account's. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accountIcon, drawName, knownIcon, ownIcon, PICK_ICONS, targetDefault, targetIcon } from '../../src/lib/icon-pick'
import { KIT_ICONS, OLD_ICONS } from '../../src/lib/icons'

test('the picker has the kit\'s 39 icons, each drawn by the app', () => {
  assert.equal(PICK_ICONS.length, 39)
  assert.equal(new Set(PICK_ICONS).size, 39)
  for (const n of PICK_ICONS) assert.ok(KIT_ICONS[drawName(n)] ?? OLD_ICONS[drawName(n)], n)
  assert.equal(drawName('home'), 'k-home')
})

test('a name outside the list is kept but drawn as the default (S-22)', () => {
  assert.equal(knownIcon('piggy'), 'piggy')
  assert.equal(knownIcon('k-home'), null)
  assert.equal(knownIcon('no-such'), null)
  assert.equal(knownIcon(null), null)
  assert.equal(accountIcon({ group: null, icon: 'no-such' }), 'wallet')
  assert.equal(accountIcon({ group: 'saving', icon: null }), 'piggy')
  assert.equal(accountIcon({ group: 'invest' }), 'trend')
  assert.equal(accountIcon({ group: null, icon: 'home' }), 'k-home')
})

test('a target: its own icon, else its account\'s, else its kind\'s', () => {
  const accounts = [{ id: 'a', icon: 'car' }, { id: 'b', icon: null }]
  assert.equal(ownIcon({ icon: 'plane', accountId: 'a' }, accounts), 'plane')
  assert.equal(ownIcon({ icon: null, accountId: 'a' }, accounts), 'car')
  assert.equal(ownIcon({ icon: null, accountId: 'b' }, accounts), null)
  assert.equal(ownIcon({ icon: 'bogus', accountId: null }, accounts), null)
  assert.equal(ownIcon(undefined, accounts), null)
  assert.deepEqual((['living', 'subscriptions', 'saving', 'invest', 'remainder'] as const).map((kind) => targetDefault({ kind })), ['wallet', 'repeat', 'piggy', 'trend', 'coins'])
  assert.equal(targetDefault({ kind: 'fixed' }, 'invest'), 'trend')
  assert.equal(targetDefault({ kind: 'fixed' }, null), 'piggy')
  assert.equal(targetIcon({ kind: 'fixed', icon: 'home' }), 'k-home')
})
