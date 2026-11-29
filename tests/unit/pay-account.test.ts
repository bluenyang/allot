// spec 019 S-9, S-10 (W-8, V-3): the account the salary comes into — the settings body, the revert of an account's delete,
// and the balance projection of that account. Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { settings as body } from '../../server/validation'
import { isPayAccountDrop } from '../../server/row-compare'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'

const { fxAutoAt: _a, fxAutoError: _e, payAccountId: _p, ...OLD } = DEFAULT_SETTINGS

test('settings body: a body without payAccountId (every client before rc.2) passes and names none, so the saved one stays', () => {
  const r = body.safeParse(OLD)
  assert.equal(r.success, true)
  assert.equal('payAccountId' in r.data!, false)
  assert.equal(body.safeParse({ ...OLD, payAccountId: 'a1' }).data!.payAccountId, 'a1')
  assert.equal(body.safeParse({ ...OLD, payAccountId: null }).data!.payAccountId, null)
  // not an id: refused (an id of another user is refused by the foreign key)
  assert.equal(body.safeParse({ ...OLD, payAccountId: '' }).success, false)
  assert.equal(body.safeParse({ ...OLD, payAccountId: 5 }).success, false)
})

test('revert: the settings change of an account\'s delete is read by its pay account alone', () => {
  const row = { netPay: 1, fxRate: 1400, payAccountId: 'a1' }
  const log = { tableName: 'settings', op: 'update', rowKey: {}, before: row, after: { ...row, payAccountId: null } }
  const del = { tableName: 'bank_account', op: 'delete', rowKey: { id: 'a1' }, before: { id: 'a1' }, after: null }
  assert.equal(isPayAccountDrop(log, [log, del]), true)
  assert.equal(isPayAccountDrop(log, [log]), false) // no account deleted in the set: a plain settings save
  assert.equal(isPayAccountDrop(log, [log, { ...del, rowKey: { id: 'a2' } }]), false)
  assert.equal(isPayAccountDrop({ ...log, after: { ...row, payAccountId: null, netPay: 2 } }, [log, del]), false) // something else changed too
  assert.equal(isPayAccountDrop({ ...log, after: row }, [log, del]), false)
})
