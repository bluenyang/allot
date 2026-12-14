// spec 029 R-1, R-3, D-1, D-3: the balance-record notices — an old last record, and no record since a card bill.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { AccountState } from '../src/calc.ts'
import type { Account, Card, Priced, Subscription } from '../src/data/types.ts'
import { buildNotices, type Notice } from '../src/notices.ts'

const S: Priced = {
  netPay: 3_000_000,
  fxRate: 1400,
  fxBuffer: 0,
  payDay: 25,
  transferDay: 26,
  billingDay: 16,
  subRound: 10_000,
  payShift: 'none',
  transferShift: 'none',
  billingShift: 'none',
  currencies: [],
}
const none: ReadonlySet<string> = new Set()
const NO_PENDING = { proposals: 0, goalAccounts: [] }
const acc = (id: string, extra: Partial<Account> = {}): Account => ({
  id,
  name: id,
  role: '',
  inflow: '',
  outflow: '',
  buffer: 0,
  goal: null,
  annualLimit: null,
  use: 'other',
  amount: 0,
  ratio: null,
  from: null,
  stopFrom: null,
  goalAck: null,
  amounts: {},
  ...extra,
})
const rec = (accountId: string, date: string) => ({
  id: `${accountId}@${date}`,
  accountId,
  date,
  amount: 0,
})
const state = (
  accounts: Account[],
  balances: AccountState['balances'],
  cards: Card[] = [],
  settings: Partial<Priced> = {},
  subscriptions: Subscription[] = [],
): AccountState => ({
  settings: { ...S, ...settings },
  phases: [{ id: 'p', label: '', name: 'p', from: '2026-01', to: null, amounts: {} }],
  targets: [],
  living: { food: 0, transit: 0, allowance: 0 },
  livingItems: [],
  subscriptions,
  planChanges: [],
  spendings: [],
  accounts,
  balances,
  cards,
})
const balanceOnes = (st: AccountState, today: string, off: ReadonlySet<string> = none) =>
  buildNotices(st, today, off, NO_PENDING).filter(
    (n): n is Extract<Notice, { kind: 'balanceStale' | 'balanceAfterBill' }> =>
      n.kind === 'balanceStale' || n.kind === 'balanceAfterBill',
  )
const card = (id: string, accountId: string | null, billingDay: number | null): Card => ({
  id,
  name: id,
  last4: '',
  accountId,
  billingDay,
})

test('spec 029 R-1: a record 35 days old gives the notice, 34 days old does not (default 35)', () => {
  const a = acc('a')
  assert.deepEqual(balanceOnes(state([a], [rec('a', '2026-11-10')]), '2026-12-14'), [])
  const [n] = balanceOnes(state([a], [rec('a', '2026-11-09')]), '2026-12-14')
  assert.deepEqual(n, {
    kind: 'balanceStale',
    id: 'stale:a:2026-11-09',
    group: 'budget',
    path: '/flow?account=a',
    accountId: 'a',
    name: 'a',
    lastDate: '2026-11-09',
    days: 35,
  })
})

test('spec 029 R-2: the settings’ days decide, and 0 turns both notices off', () => {
  const a = acc('a')
  const b = acc('b')
  const cards = [card('c', 'b', 10)]
  const balances = [rec('a', '2026-12-04'), rec('b', '2026-12-01')]
  assert.deepEqual(
    balanceOnes(state([a, b], balances, cards, { balanceStaleDays: 10 }), '2026-12-14').map(
      (n) => n.id,
    ),
    ['stale:a:2026-12-04', 'afterbill:b:2026-12-10'],
  )
  assert.deepEqual(
    balanceOnes(state([a, b], balances, cards, { balanceStaleDays: 0 }), '2026-12-14'),
    [],
  )
})

test('spec 029 R-1 (Q-1): an account with no record gives no notice, nor after a card bill', () => {
  assert.deepEqual(balanceOnes(state([acc('a')], [], [card('c', 'a', 10)]), '2026-12-14'), [])
})

test('spec 029 R-1: the latest record counts, and a record written today with an old date does not clear it', () => {
  const a = acc('a')
  assert.deepEqual(
    balanceOnes(state([a], [rec('a', '2026-10-01'), rec('a', '2026-12-01')]), '2026-12-14'),
    [],
  )
  const [n] = balanceOnes(
    state([a], [rec('a', '2026-10-01'), rec('a', '2026-10-20')]),
    '2026-12-14',
  )
  assert.equal(n?.id, 'stale:a:2026-10-20')
})

test('spec 029 R-1: a stopped account paying no card or subscription is left out; one paying a card stays', () => {
  const quiet = acc('quiet', { stopFrom: '2026-11' })
  const paying = acc('paying', { stopFrom: '2026-11' })
  const later = acc('later', { stopFrom: '2027-01' })
  const balances = [
    rec('quiet', '2026-01-01'),
    rec('paying', '2026-01-01'),
    rec('later', '2026-01-01'),
  ]
  const ids = (st: AccountState) => balanceOnes(st, '2026-12-14').map((n) => n.id)
  assert.deepEqual(ids(state([quiet, paying, later], balances, [card('c', 'paying', 10)])), [
    'afterbill:paying:2026-12-10',
    'stale:later:2026-01-01',
  ])
  // a subscription paid straight from it keeps it too; a cancelled one does not
  const sub = (status: Subscription['status']): Subscription => ({
    id: 's',
    name: 's',
    category: 'other',
    plan: '',
    amount: 1000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status,
    nextDate: '2026-12-20',
    path: 'direct',
    verified: false,
    accountId: 'quiet',
  })
  assert.deepEqual(ids(state([quiet], balances, [], {}, [sub('active')])), [
    'stale:quiet:2026-01-01',
  ])
  assert.deepEqual(ids(state([quiet], balances, [], {}, [sub('cancelled')])), [])
})

test('spec 029 R-3: the day after the billing day asks for a record; one on the billing day clears it', () => {
  const a = acc('a')
  const cards = [card('c', 'a', 10)]
  // on the billing day itself nothing yet (strictly before today)
  assert.deepEqual(balanceOnes(state([a], [rec('a', '2026-12-01')], cards), '2026-12-10'), [])
  const [n] = balanceOnes(state([a], [rec('a', '2026-12-01')], cards), '2026-12-11')
  assert.deepEqual(n, {
    kind: 'balanceAfterBill',
    id: 'afterbill:a:2026-12-10',
    group: 'budget',
    path: '/flow?account=a',
    accountId: 'a',
    name: 'a',
    billDate: '2026-12-10',
    lastDate: '2026-12-01',
  })
  assert.deepEqual(balanceOnes(state([a], [rec('a', '2026-12-10')], cards), '2026-12-11'), [])
})

test('spec 029 D-3: a card without its own billing day uses the settings’; a card with no paying account gives none', () => {
  const a = acc('a')
  const [n] = balanceOnes(
    state([a], [rec('a', '2026-12-01')], [card('c', 'a', null)]),
    '2026-12-20',
  )
  assert.equal(n?.id, 'afterbill:a:2026-12-16')
  assert.deepEqual(
    balanceOnes(state([a], [rec('a', '2026-12-01')], [card('c', null, 10)]), '2026-12-20'),
    [],
  )
})

test('spec 029 D-3: of two cards the latest billing day before today counts', () => {
  const a = acc('a')
  const cards = [card('c1', 'a', 5), card('c2', 'a', 12)]
  assert.equal(
    balanceOnes(state([a], [rec('a', '2026-12-01')], cards), '2026-12-14')[0]?.id,
    'afterbill:a:2026-12-12',
  )
  // a record between the two bills clears the earlier one, not the later
  assert.equal(
    balanceOnes(state([a], [rec('a', '2026-12-08')], cards), '2026-12-14')[0]?.id,
    'afterbill:a:2026-12-12',
  )
  assert.deepEqual(balanceOnes(state([a], [rec('a', '2026-12-12')], cards), '2026-12-14'), [])
  // early in a month the previous month's bill is the latest
  assert.equal(
    balanceOnes(state([a], [rec('a', '2026-11-01')], cards), '2026-12-03')[0]?.id,
    'afterbill:a:2026-11-12',
  )
})

test('spec 029 D-3: a "before" rule that moves next month’s billing day into this month counts (re-review 2 N-9)', () => {
  const a = acc('a')
  // the 1st of January is off and so is the 31st of December: the January bill moves back to 2026-12-30
  const off = new Set(['2026-12-31', '2027-01-01'])
  const st = state([a], [rec('a', '2026-12-15')], [card('c', 'a', 1)], { billingShift: 'before' })
  assert.equal(balanceOnes(st, '2026-12-31', off)[0]?.id, 'afterbill:a:2026-12-30')
})

test('spec 029 D-3: an "after" rule that moves last month’s billing day into this month keeps the bill before it (review I-1)', () => {
  const a = acc('a')
  // billing day 31 with "after": 2026-12-31 stays, 2027-01-31 (a Sunday) moves to 2027-02-01
  const st = state([a], [rec('a', '2026-12-01')], [card('c', 'a', 31)], { billingShift: 'after' })
  assert.equal(balanceOnes(st, '2027-02-01')[0]?.id, 'afterbill:a:2026-12-31')
  assert.equal(balanceOnes(st, '2027-02-02')[0]?.id, 'afterbill:a:2027-02-01')
})

test('spec 029 D-3: the bill notice takes the place of the old-record one for the same account', () => {
  const a = acc('a')
  const list = balanceOnes(state([a], [rec('a', '2026-09-01')], [card('c', 'a', 10)]), '2026-12-14')
  assert.deepEqual(
    list.map((n) => n.id),
    ['afterbill:a:2026-12-10'],
  )
})
