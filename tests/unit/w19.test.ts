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

test('S-30, migration 0059, S-31: a 나가는 만큼 target that carried the pay account — unlinked, what leaves the pay account is off the left over', () => {
  const live = (accountId: string | null): AllocationTarget[] => [
    { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: 'rent', amountMode: 'amount' },
    { id: 't-live', name: 'Living', kind: 'living', accountId, amountMode: 'outgo' },
    { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
    { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: null },
  ]
  const s = (a: string | null) => ({ ...full(live(a)), transfers: [xf('x-save', 'salary', 'save', 100_000)] })
  const rows = (x: AccountState, ym: string) => Object.fromEntries(monthMoney(x, ym).dist.rows.map((r) => [r.key, r.amount]))
  // carried (data from before S-30): the living target sends what leaves the pay account — the living items 500,000, the
  // subscription paid from it (13,000 → 20,000 with the round-up), the transfer 100,000 and (October) the card's 50,000
  assert.deepEqual(rows(s('salary'), '2026-10'), { 't-rent': 700_000, 't-live': 670_000, 't-rest': 1_630_000 })
  // unlinked (S-31, rc2-13b): it sends its own items; the subscription paid from the pay account and the transfer out of it
  // are off the left over as charged (13,000, no round-up: nobody sends it), the subscriptions target does not send it,
  // the card money is off the left over as before — was 't-subs' 20,000 and 1,730,000 / 1,780,000 (the transfer off nothing)
  assert.deepEqual(rows(s(null), '2026-10'), { 't-rent': 700_000, 't-live': 500_000, 't-rest': 1_637_000 })
  assert.deepEqual(rows(s(null), '2026-11'), { 't-rent': 700_000, 't-live': 500_000, 't-rest': 1_687_000 })
  assert.equal(monthMoney(s(null), '2026-10').dist.payOut, 113_000)
  // the projections: the pay account (the left over stays in it here) ends as before, no account piles up money — was
  // 3,167,000 / 5,284,000 / 7,451,000 (−20,000 a month: the subscriptions target sent the charge to its account)
  const end = (id: string, a: string | null) => projectAccount(ACCS2.find((x) => x.id === id)!, s(a), new Set(), '2026-10', 3)!.map((p) => p.end)
  assert.deepEqual(end('salary', 'salary'), [3_187_000, 5_324_000, 7_511_000])
  assert.deepEqual(end('salary', null), end('salary', 'salary'))
  assert.deepEqual(end('subs', null), end('subs', 'salary'))
})

test('S-31: the reviewer\'s case (rc2-r8) — the left over pays what leaves the pay account, so neither it nor another account drifts', () => {
  const ACC3: Account[] = [acc('salary'), acc('subs'), acc('save'), acc('rest')]
  const state = (restAcc: string | null): AccountState => ({
    settings: S, phases: [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: {} }], living: { food: 0, transit: 0, allowance: 0 }, livingItems: [FOOD],
    monthAdjusts: [], subscriptions: [SUB], planChanges: [], spendings: [], cards: [], accounts: ACC3,
    targets: [
      { id: 't-live', name: 'Living', kind: 'living', accountId: null, amountMode: 'outgo' },
      { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
      { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: restAcc },
    ],
    transfers: [xf('x-save', 'salary', 'save', 100_000)],
    balances: ACC3.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-10-31', amount: 1_000_000 })),
  })
  const end = (s: AccountState, id: string) => projectAccount(ACC3.find((a) => a.id === id)!, s, new Set(), '2026-11', 3)!.map((p) => p.end)
  for (const restAcc of [null, 'rest']) {
    const s = state(restAcc)
    const m = monthMoney(s, '2026-11')
    // the left over: 3,000,000 − living 500,000 − the transfer 100,000 − the subscription 13,000 (was 2,480,000: the
    // transfer off nothing, the subscription sent by the subscriptions target as 20,000)
    assert.equal(m.dist.remainder, 2_387_000, String(restAcc))
    assert.equal(m.dist.rows.find((r) => r.key === 't-subs')?.amount ?? 0, 0)
    // the subscriptions account gets nothing for a charge that leaves the pay account (was +20,000 a month)
    assert.deepEqual(end(s, 'subs'), [1_000_000, 1_000_000, 1_000_000])
  }
  // the pay account keeps the living money only (500,000 a month) whether the left over stays in it or goes to its own
  // account — was −120,000 a month against the case before S-30 when it went to its own account
  assert.deepEqual(end(state('rest'), 'salary'), [1_500_000, 2_000_000, 2_500_000])
  assert.deepEqual(end(state('rest'), 'rest'), [3_387_000, 5_774_000, 8_161_000])
  // the map: the transfer and the subscriptions paid from the pay account leave the pay card
  const f = flowAt(state(null), '2026-11')
  assert.deepEqual(f.links.filter((l) => l.to === 'tr:x-save' || l.to === 'sb:salary').map((l) => [l.from, l.to, l.amount]).sort(), [['pay', 'sb:salary', 13_000], ['pay', 'tr:x-save', 100_000]])
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  assert.equal(f.totals.payOut, 113_000)
  // rc2-13c: the transfer is money sent (보냄, the bar's 기타), the subscription is spending (지출)
  assert.equal(f.totals.spend, 13_000)
  assert.equal(f.totals.sent, 500_000 + 100_000)
  assert.deepEqual([f.parts.other, f.parts.spend], [100_000, 13_000])
})

test('S-31: a subscription on a card the pay account pays — off the left over as charged, no target sends it, the card drawn from the pay card with it', () => {
  const ACC3: Account[] = [acc('salary'), acc('subs')]
  const card: Card = { id: 'c', name: 'Card', last4: '', accountId: 'salary', billingDay: 14 }
  const onCard = { ...SUB, accountId: null, cardId: 'c' } as Subscription
  const s: AccountState = {
    settings: S, phases: [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: {} }], living: { food: 0, transit: 0, allowance: 0 }, livingItems: [],
    monthAdjusts: [], subscriptions: [onCard], planChanges: [], spendings: [], cards: [card], accounts: ACC3, transfers: [], balances: [],
    targets: [{ id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' }, { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: null }],
  }
  const f = flowAt(s, '2026-11')
  const m = monthMoney(s, '2026-11')
  // the charge of 11-03 is billed 12-14, which the November money pays (the calendar month of the pay before it)
  assert.equal(m.dist.payOut, 13_000)
  assert.equal(m.dist.rows.find((r) => r.key === 't-subs')?.amount ?? 0, 0)
  assert.equal(m.dist.remainder, 3_000_000 - 13_000)
  assert.deepEqual(f.links.filter((l) => l.to === 'cd:c').map((l) => [l.from, l.amount]), [['pay', 13_000]])
})
