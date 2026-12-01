// spec 019 S-30 (W-19): no money into the account it comes from. Made-up data shaped like the user's case at the fourth
// screen check: a regular transfer whose sending account is the account the salary comes into, with a remainder target
// and a fixed target that pointed at that account. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Card, Phase, Settings, Spending } from '../../src/data/types'
import { flowAt, type AccountState } from '../../src/lib/calc'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 10, payAccountId: 'salary' }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS: Account[] = [acc('salary'), acc('rent'), acc('save', { group: 'saving' })]
const PH: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-rent': 700_000, 't-keep': 200_000 } }]
const xf = (id: string, from: string, to: string, amount: number, day = 27): AccountTransfer => ({ id, name: id, fromAccountId: from, toAccountId: to, amount, day, fromYm: '2026-01', stopYm: null, shift: 'none' })
const CARD: Card = { id: 'c', name: 'Card', last4: '', accountId: 'salary', billingDay: 14 }
const LAMP: Spending = {
  id: 'lamp', name: 'Lamp', category: '', bought: '2026-10-02', amount: 50_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'card', count: 1, fee: 0,
  interval: null, cancelled: false, cardId: 'c', rounds: [{ no: 1, date: '2026-11-14', amount: 50_000, state: 'left', edited: false }],
} as Spending
const st = (targets: AllocationTarget[], over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PH, targets, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [], monthAdjusts: [], subscriptions: [], planChanges: [], spendings: [LAMP], cards: [CARD],
  accounts: ACCS, balances: [], transfers: [xf('x-save', 'salary', 'save', 100_000)], ...over,
})
const fromOf = (s: AccountState, node: string, ym = '2026-10') => flowAt(s, ym).links.filter((l) => l.to === node).map((l) => l.from)

test('S-30: a transfer and a card bill leaving the pay account are drawn from the pay card, never from a target', () => {
  // the user's case: the remainder target and a fixed target pointed at the pay account (data from before the rule)
  const old: AllocationTarget[] = [
    { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: 'rent', amountMode: 'amount' },
    { id: 't-keep', name: 'Keep', kind: 'fixed', accountId: 'salary', amountMode: 'amount' },
    { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'salary' },
  ]
  for (const targets of [old, old.map((t) => (t.accountId === 'salary' ? { ...t, accountId: null } : t))]) {
    assert.deepEqual(fromOf(st(targets), 'tr:x-save'), ['pay'])
    assert.deepEqual(fromOf(st(targets), 'cd:c'), ['pay'])
  }
  // the same transfer from another account still leaves that account's target
  const fromRent = st(old, { transfers: [xf('x-save', 'rent', 'save', 100_000)] })
  assert.deepEqual(fromOf(fromRent, 'tr:x-save'), ['t:t-rent'])
})

test('S-30: a target body that would send to the pay account — the link it names, or the saved one it leaves out', async () => {
  const { sendsToPayAccount } = await import('../../server/validation')
  assert.equal(sendsToPayAccount('salary', null, 'salary'), true)
  assert.equal(sendsToPayAccount(undefined, 'salary', 'salary'), true) // left out: the saved link stays
  assert.equal(sendsToPayAccount(null, 'salary', 'salary'), false) // unlinked by the body
  assert.equal(sendsToPayAccount('rent', 'salary', 'salary'), false)
  assert.equal(sendsToPayAccount('salary', null, null), false) // no pay account named: the unnamed one
  assert.equal(sendsToPayAccount(undefined, null, 'salary'), false)
})
