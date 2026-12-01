// spec 019 S-30 (W-19): no money into the account it comes from. Made-up data shaped like the user's case at the fourth
// screen check: a regular transfer whose sending account is the account the salary comes into, with a remainder target
// and a fixed target that pointed at that account. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Card, LivingItem, Phase, Settings, Spending, Subscription } from '../../src/data/types'
import { sendsToPayAccount } from '../../server/validation'
import { flowAt, monthMoney, projectAccount, type AccountState } from '../../src/lib/calc'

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

test('S-30: a target body that would send to the pay account — the link it names, or the saved one it leaves out', () => {
  assert.equal(sendsToPayAccount('salary', null, 'salary'), true)
  assert.equal(sendsToPayAccount(undefined, 'salary', 'salary'), true) // left out: the saved link stays
  assert.equal(sendsToPayAccount(null, 'salary', 'salary'), false) // unlinked by the body
  assert.equal(sendsToPayAccount('rent', 'salary', 'salary'), false)
  assert.equal(sendsToPayAccount('salary', null, null), false) // no pay account named: the unnamed one
  assert.equal(sendsToPayAccount(undefined, null, 'salary'), false)
})

// ---- migration 0059: what unlinking a target from the pay account changes ----

const ACCS2: Account[] = [acc('salary'), acc('rent'), acc('save', { group: 'saving', amount: 300_000 }), acc('subs')]
const PH2: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-rent': 700_000, 't-keep': 200_000, 't-live': 400_000 } }]
const FOOD = { id: 'food', name: 'Food', kind: 'food', payMethod: '', amount: 500_000, from: null, code: null, amounts: {} } as LivingItem
const SUB: Subscription = { id: 's1', name: 'Video', plan: 'p', amount: 13_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: '2026-11-03', verified: false, accountId: 'salary' } as Subscription
const full = (targets: AllocationTarget[]): AccountState => ({
  settings: S, phases: PH2, targets, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [FOOD], monthAdjusts: [], subscriptions: [SUB], planChanges: [], spendings: [LAMP], cards: [CARD],
  accounts: ACCS2, transfers: [xf('x-save', 'salary', 'save', 100_000), xf('x-rent', 'rent', 'save', 50_000)],
  balances: ACCS2.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-09-30', amount: 1_000_000 })),
})
const unlinked = (ts: AllocationTarget[]) => ts.map((t) => (t.accountId === 'salary' ? { ...t, accountId: null } : t))
/** every number the screens read for three months: the split, the left over, the map's bar and nodes, every balance projected */
function numbers(s: AccountState) {
  return ['2026-10', '2026-11', '2026-12'].map((ym) => {
    const m = monthMoney(s, ym)
    const f = flowAt(s, ym)
    return {
      ym, rows: m.dist.rows.map((r) => [r.key, r.amount]), remainder: m.dist.remainder, parts: f.parts,
      nodes: f.nodes.filter((n) => n.kind !== 'target').map((n) => [n.id, n.amount]).sort(),
      targets: f.nodes.filter((n) => n.kind === 'target').map((n) => [n.id, n.amount, !!n.kept]).sort(),
    }
  }).concat(ACCS2.map((a) => ({ ym: a.id, rows: projectAccount(a, s, new Set(), '2026-10', 3)!.map((p) => [p.ym, p.inflow, p.outflow, p.end]) } as never)))
}

test('S-30, migration 0059: a fixed target and the remainder target on the pay account are kept money — unlinked, every number stays', () => {
  const base: AllocationTarget[] = [
    { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: 'rent', amountMode: 'amount' },
    { id: 't-keep', name: 'Keep', kind: 'fixed', accountId: 'salary', amountMode: 'amount' },
    { id: 't-live', name: 'Living', kind: 'living', accountId: 'salary', amountMode: 'amount' },
    { id: 't-save', name: 'Saving', kind: 'saving', accountId: 'salary' },
    { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
    { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'salary' },
  ]
  assert.deepEqual(numbers(full(unlinked(base))), numbers(full(base)))
})

test('S-30, migration 0059: a 나가는 만큼 target that carried the pay account — what changes when it is unlinked (recorded, A-line)', () => {
  const live = (accountId: string | null): AllocationTarget[] => [
    { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: 'rent', amountMode: 'amount' },
    { id: 't-live', name: 'Living', kind: 'living', accountId, amountMode: 'outgo' },
    { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
    { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: null },
  ]
  const s = (a: string | null) => ({ ...full(live(a)), transfers: [xf('x-save', 'salary', 'save', 100_000)] })
  const rows = (x: AccountState, ym: string) => Object.fromEntries(monthMoney(x, ym).dist.rows.map((r) => [r.key, r.amount]))
  // carried: the living target sends what leaves the pay account — the living items 500,000, the subscription paid from it
  // (13,000 → 20,000 with the round-up), the transfer 100,000 and (October) the card's 50,000
  assert.deepEqual(rows(s('salary'), '2026-10'), { 't-rent': 700_000, 't-live': 670_000, 't-rest': 1_630_000 })
  // unlinked: it sends its own items; the subscription goes with the subscriptions target; the card money is off the left
  // over as before; the transfer out of the pay account no target sends is not off the left over — the left over grows by it
  assert.deepEqual(rows(s(null), '2026-10'), { 't-rent': 700_000, 't-live': 500_000, 't-subs': 20_000, 't-rest': 1_730_000 })
  assert.deepEqual(rows(s(null), '2026-11'), { 't-rent': 700_000, 't-live': 500_000, 't-subs': 20_000, 't-rest': 1_780_000 })
  // the pay account's projection: the subscriptions target's 20,000 now leaves it each month
  const end = (a: string | null) => projectAccount(ACCS2[0]!, s(a), new Set(), '2026-10', 3)!.map((p) => p.end)
  assert.deepEqual(end('salary'), [3_187_000, 5_324_000, 7_511_000])
  assert.deepEqual(end(null), [3_167_000, 5_284_000, 7_451_000])
})
