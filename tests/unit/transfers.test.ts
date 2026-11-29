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
  // no stop month key at all: no end (review rc2-r2 F-4); the check of the stop against the start still holds
  const { stopYm: _s, ...noStop } = T
  const open = body.safeParse(noStop)
  assert.equal(open.success, true)
  assert.equal(open.data!.stopYm ?? null, null)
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

// ── the balance projection (S-8, V-3) ──
// Calendar months, transfer day 26, no targets linked to the two accounts: only the regular transfers move them.
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, Balance, Settings } from '../../src/data/types'
import { goalMonth, monthMoney, projectAccount, transfersIn, yearContribution, type AccountState } from '../../src/lib/calc'
import { accountMonthIn } from '../../src/lib/accounts'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26 }
const none: ReadonlySet<string> = new Set()
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const tr = (over: Partial<AccountTransfer> = {}): AccountTransfer =>
  ({ id: 't1', name: 'Move', fromAccountId: 'a', toAccountId: 'b', amount: 100_000, day: 10, fromYm: '2026-12', stopYm: null, shift: 'none', ...over })
const bal = (accountId: string, date: string, amount: number): Balance => ({ id: `${accountId}-${date}`, accountId, date, amount })
const st = (transfers: AccountTransfer[], over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: [], targets: [{ id: 'tr', name: 'Rest', kind: 'remainder' }], living: { food: 0, transit: 0, allowance: 0 }, livingItems: [],
  subscriptions: [], planChanges: [], spendings: [], cards: [],
  accounts: [acc('a'), acc('b')], balances: [bal('a', '2026-11-30', 1_000_000), bal('b', '2026-11-30', 0)], transfers, ...over,
})
const ends = (s: AccountState, id: string, from: string, n: number) => projectAccount(s.accounts.find((a) => a.id === id)!, s, none, from, n)!.map((r) => r.end)

test('projectAccount: a transfer leaves the first account and comes into the second on its day, from its first month', () => {
  const s = st([tr()])
  assert.deepEqual(ends(s, 'a', '2026-11', 3), [1_000_000, 900_000, 800_000])
  assert.deepEqual(ends(s, 'b', '2026-11', 3), [0, 100_000, 200_000])
  assert.deepEqual(projectAccount(s.accounts[0]!, s, none, '2026-12', 1), [{ ym: '2026-12', inflow: 0, outflow: 100_000, end: 900_000 }])
  // a record after the transfer's date: that month's transfer is in the record already
  const later = st([tr()], { balances: [bal('a', '2026-12-15', 900_000), bal('b', '2026-12-15', 100_000)] })
  assert.deepEqual(ends(later, 'a', '2026-12', 2), [900_000, 800_000])
})

test('projectAccount: the stop month and later move nothing; a stopped account stops its transfers', () => {
  assert.deepEqual(ends(st([tr({ stopYm: '2027-02' })]), 'b', '2026-12', 4), [100_000, 200_000, 200_000, 200_000])
  // the receiving account stops from 2027-01: nothing moves from that month on, either side
  const stoppedTo = st([tr()], { accounts: [acc('a'), acc('b', { stopFrom: '2027-01' })] })
  assert.deepEqual(ends(stoppedTo, 'a', '2026-12', 3), [900_000, 900_000, 900_000])
  assert.deepEqual(ends(stoppedTo, 'b', '2026-12', 3), [100_000, 100_000, 100_000])
  const stoppedFrom = st([tr()], { accounts: [acc('a', { stopFrom: '2026-12' }), acc('b')] })
  assert.deepEqual(ends(stoppedFrom, 'b', '2026-12', 2), [0, 0])
})

test('transfersIn: day 31 is the last day of a short month; the weekend rule moves it', () => {
  const s = st([tr({ day: 31, fromYm: '2027-01' })])
  assert.deepEqual(transfersIn(s.transfers!, s.accounts, '2027-02').map((x) => x.at.date), ['2027-02-28'])
  assert.deepEqual(transfersIn(s.transfers!, s.accounts, '2027-01').map((x) => x.at.date), ['2027-01-31'])
  assert.deepEqual(transfersIn(s.transfers!, s.accounts, '2026-12'), [])
  // 2027-01-31 is a Sunday: before = Friday the 29th, after = Monday 02-01 (it may leave the month, as a pay date does)
  assert.equal(transfersIn([tr({ day: 31, fromYm: '2027-01', shift: 'before' })], s.accounts, '2027-01')[0]!.at.date, '2027-01-29')
  assert.equal(transfersIn([tr({ day: 31, fromYm: '2027-01', shift: 'after' })], s.accounts, '2027-01')[0]!.at.date, '2027-02-01')
  // in a projection the February one is on the 28th: a record of 02-27 does not hold it
  const rec = st([tr({ day: 31, fromYm: '2027-01' })], { balances: [bal('b', '2027-02-27', 100_000)] })
  assert.deepEqual(projectAccount(rec.accounts[1]!, rec, none, '2027-02', 1), [{ ym: '2027-02', inflow: 100_000, outflow: 0, end: 200_000 }])
})

test('accountMonthIn: the transfers that come into an account count in its month; what it sends on does not', () => {
  const s = st([tr(), tr({ id: 't2', fromAccountId: 'b', toAccountId: 'a', amount: 30_000, fromYm: '2027-01' })])
  assert.equal(accountMonthIn(s.accounts[1]!, s, '2026-12'), 100_000)
  assert.equal(accountMonthIn(s.accounts[0]!, s, '2026-12'), 0)
  assert.equal(accountMonthIn(s.accounts[0]!, s, '2027-01'), 30_000)
  assert.equal(accountMonthIn(s.accounts[1]!, s, '2026-11'), 0)
})

test('goalMonth and yearContribution: the receiving account reaches its goal and counts the transfers as paid in', () => {
  const goal = st([tr()], { accounts: [acc('a'), acc('b', { goal: 250_000, annualLimit: 1_000_000 })] })
  assert.equal(goalMonth(goal.accounts[1]!, goal, none), '2027-02') // 100,000 a month from 2026-12
  assert.equal(yearContribution(goal.accounts[1]!, goal, none, 2026), 100_000)
  assert.equal(yearContribution(goal.accounts[1]!, goal, none, 2027), 1_200_000)
  // the sending account pays nothing in
  assert.equal(yearContribution(goal.accounts[0]!, goal, none, 2027), 0)
  // without the transfer the goal is never reached
  assert.equal(goalMonth(goal.accounts[1]!, { ...goal, transfers: [] }, none), null)
})

test('V-2: a transfer changes neither the left over nor the distribution; without one every number stays', () => {
  const linked = st([tr()], { targets: [{ id: 'tf', name: 'Fixed', kind: 'fixed', accountId: 'b' }, { id: 'tr', name: 'Rest', kind: 'remainder' }],
    phases: [{ id: 'p', label: '', name: 'p', from: '2026-01', to: null, amounts: { tf: 200_000 } }] })
  for (const ym of ['2026-12', '2027-01']) {
    assert.deepEqual(monthMoney(linked, ym), monthMoney({ ...linked, transfers: [] }, ym), ym)
    assert.deepEqual(monthMoney(linked, ym), monthMoney({ ...linked, transfers: undefined }, ym), ym)
  }
  // no transfers (an old state without the key): the projection is the one before spec 019
  const { transfers: _t, ...old } = linked
  for (const id of ['a', 'b']) assert.deepEqual(ends({ ...linked, transfers: [] }, id, '2026-11', 6), ends(old as AccountState, id, '2026-11', 6), id)
  assert.deepEqual(ends(old as AccountState, 'b', '2026-11', 3), [0, 200_000, 400_000]) // the fixed target alone: 200,000 on each 26th after the record of 11-30
})

// ── history and proposal previews (S-8): a transfer row reads by its accounts' names and its months ──
import { fieldName, tableName, worded } from '../../src/lib/proposals'
import { store } from '../../src/lib/store'

test('a transfer row in a preview or the history: its accounts by name, its months as months, its amount as money', () => {
  const accounts = store.accounts
  try {
    store.accounts = [acc('a', { name: 'Pay account' }), acc('b', { name: 'Savings box' })]
    assert.equal(worded('fromAccountId', 'a', null, 'account_transfer'), 'Pay account')
    assert.equal(worded('toAccountId', 'b', null, 'account_transfer'), 'Savings box')
    assert.equal(worded('toAccountId', 'gone', null, 'account_transfer'), 'gone')
    assert.equal(worded('fromYm', '2026-12', null, 'account_transfer'), '2026. 12')
    assert.equal(worded('stopYm', null, null, 'account_transfer'), '—')
    assert.equal(worded('amount', 100_000, { amount: 100_000 }, 'account_transfer'), worded('amount', 100_000))
    assert.notEqual(tableName('account_transfer'), 'account_transfer')
    for (const k of ['fromAccountId', 'toAccountId', 'fromYm', 'stopYm']) assert.notEqual(fieldName(k, 'account_transfer'), k, k)
  } finally {
    store.accounts = accounts
  }
})

// ── MCP reads (S-8): list_accounts per account, get_schedule per month ──
import { accountList, schedule, type Data } from '../../server/mcp/views'

test('MCP: list_accounts shows each account\'s transfers and moves them in the projection; get_schedule dates them', () => {
  const s = st([tr({ note: 'n' })])
  const d: Data = { ...s, events: [], checks: [], debts: [], remainderSplit: [], holidaySets: [], accounts: [acc('a', { name: 'Pay' }), acc('b', { name: 'Box' })] }
  const got = accountList(d, new Date(2026, 11, 1), 2)
  const a = got.accounts.find((x) => x.id === 'a')!
  const b = got.accounts.find((x) => x.id === 'b')!
  assert.deepEqual(a.transfers, [{ direction: 'out', id: 't1', name: 'Move', fromAccountId: 'a', fromAccount: 'Pay', toAccountId: 'b', toAccount: 'Box', amountKrw: 100_000, day: 10, fromYm: '2026-12', stopYm: null, shift: 'none', note: 'n' }])
  assert.equal(b.transfers[0]!.direction, 'in')
  assert.deepEqual(a.projection!.map((r) => r.endKrw), [900_000, 800_000])
  assert.deepEqual(b.projection!.map((r) => r.endKrw), [100_000, 200_000])
  assert.equal(got.transfers.length, 1)
  const sch = schedule(d, '2026-11', 2)
  assert.deepEqual(sch.months.map((m) => m.transfers.map((x) => x.date)), [[], ['2026-12-10']])
  // no transfers key (data saved before spec 019): empty lists
  const { transfers: _t, ...old } = d
  assert.deepEqual(accountList(old as Data, new Date(2026, 11, 1), 1).accounts[0]!.transfers, [])
})

// ── the calendar (S-8): each transfer once, on its date, with both accounts and its amount ──
import { calendarEvents } from '../../src/lib/calendar-events'

test('calendar: a regular transfer is on its date once a month, from its first month, whatever range is asked', () => {
  const saved = { accounts: store.accounts, transfers: store.transfers }
  try {
    store.accounts = [acc('a', { name: 'Pay' }), acc('b', { name: 'Box' })]
    store.transfers = [tr({ day: 31, fromYm: '2027-01', stopYm: '2027-03' })]
    const moves = (from: string, to: string) => calendarEvents(from, to).filter((e) => e.kind === 'move')
    assert.deepEqual(moves('2026-12-01', '2027-05-01').map((e) => [e.date, e.name, e.krw]), [['2027-01-31', 'Move (Pay → Box)', 100_000], ['2027-02-28', 'Move (Pay → Box)', 100_000]])
    assert.deepEqual(moves('2027-02-01', '2027-03-01').map((e) => e.date), ['2027-02-28'])
  } finally {
    store.accounts = saved.accounts
    store.transfers = saved.transfers
  }
})
