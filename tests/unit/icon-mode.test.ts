// spec 019 S-15, S-19, S-22 (W-11): an account's and a target's icon, and a fixed target's amount mode. The one new limit
// is the icon's length (1..40); a name outside the kit's list is taken (the screens draw the default icon for it), and a
// body without the new keys (every client up to rc.2) passes as before. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as v from '../../server/validation'

const ACC = { name: 'A', role: '', inflow: '', outflow: '' }
const TG = { name: 'T', kind: 'fixed' as const }

test('an old body without the new keys passes and carries none of them', () => {
  const a = v.account.parse(ACC)
  assert.equal('icon' in a, false)
  const t = v.target.parse({ ...TG, note: '', accountId: null })
  assert.equal('icon' in t, false)
  assert.equal('amountMode' in t, false)
})

test('the icon: a kit name, any other name of 1..40 characters, or null', () => {
  for (const icon of ['piggy', 'k-home', 'no-such-icon', 'x'.repeat(40)]) {
    assert.equal(v.account.parse({ ...ACC, icon }).icon, icon)
    assert.equal(v.target.parse({ ...TG, icon }).icon, icon)
  }
  assert.equal(v.account.parse({ ...ACC, icon: null }).icon, null)
  assert.equal(v.target.parse({ ...TG, icon: null }).icon, null)
  // S-22: the length only
  for (const icon of ['', '   ', 'x'.repeat(41)]) {
    assert.equal(v.account.safeParse({ ...ACC, icon }).success, false, JSON.stringify(icon))
    assert.equal(v.target.safeParse({ ...TG, icon }).success, false, JSON.stringify(icon))
  }
})

test('the amount mode: amount or outgo, on any kind (only a fixed target reads it)', () => {
  assert.equal(v.target.parse({ ...TG, amountMode: 'outgo' }).amountMode, 'outgo')
  assert.equal(v.target.parse({ ...TG, amountMode: 'amount' }).amountMode, 'amount')
  assert.equal(v.target.parse({ name: 'L', kind: 'living', amountMode: 'outgo' }).amountMode, 'outgo')
})

// spec 019 S-23 (W-17): what a target also sends to its account — two booleans, left out = the saved choice
test('the also-send choices: booleans, absent from an old body, nothing else taken', () => {
  const t = v.target.parse({ ...TG, accountId: 'a' })
  assert.equal('sendsCardBills' in t, false)
  assert.equal('sendsTransfers' in t, false)
  const both = v.target.parse({ name: 'S', kind: 'subscriptions', accountId: 'a', sendsCardBills: true, sendsTransfers: false })
  assert.equal(both.sendsCardBills, true)
  assert.equal(both.sendsTransfers, false)
  for (const bad of ['yes', 1, null]) assert.equal(v.target.safeParse({ ...TG, sendsCardBills: bad }).success, false, JSON.stringify(bad))
})
