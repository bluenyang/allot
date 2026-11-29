// spec 019 S-8, S-9 (W-7, V-3): regular transfers between two accounts — the request body with exactly the limits S-9
// states. Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { transfer as body } from '../../server/validation'

const T = { name: 'Rent pot', fromAccountId: 'a1', toAccountId: 'a2', amount: 100_000, day: 10, fromYm: '2026-12', stopYm: null }

test('transfer body: the shape S-8 names passes; shift and note are optional', () => {
  const ok = body.safeParse(T)
  assert.equal(ok.success, true)
  assert.equal('shift' in ok.data!, false) // left out: the saved rule stays on an update
  for (const extra of [{ shift: 'before' }, { shift: 'after' }, { shift: 'none' }, { note: '' }, { note: null }, { note: 'x'.repeat(500) }, { stopYm: '2027-01' }, { day: 1 }, { day: 31 }, { amount: 1 }, { name: 'x'.repeat(60) }]) {
    assert.equal(body.safeParse({ ...T, ...extra }).success, true, JSON.stringify(extra))
  }
})

test('transfer body: S-9 refuses what it lists, and nothing else of the shape', () => {
  const bad: Record<string, unknown>[] = [
    { amount: 0 }, { amount: 0.5 }, { amount: 1000.5 }, { amount: -1 },
    { day: 0 }, { day: 32 }, { day: 1.5 },
    { toAccountId: 'a1' }, // the same account
    { stopYm: '2026-12' }, { stopYm: '2026-11' }, // a stop month on or before the start
    { fromYm: '' }, { fromYm: '2026-13' }, { fromYm: undefined }, // a start month is required
    { name: '' }, { name: '   ' }, { name: 'x'.repeat(61) },
    { note: 'x'.repeat(501) },
    { shift: 'sideways' },
    { fromAccountId: '' }, { toAccountId: '' },
  ]
  for (const b of bad) assert.equal(body.safeParse({ ...T, ...b }).success, false, JSON.stringify(b))
  const same = body.safeParse({ ...T, toAccountId: 'a1' })
  assert.equal(same.error!.issues[0]!.message, 'transferSameAccount')
  const early = body.safeParse({ ...T, stopYm: '2026-12' })
  assert.equal(early.error!.issues[0]!.message, 'transferStopEarly')
})
