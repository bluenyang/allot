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

// ── the balance projection (S-10, V-3) ──
// Calendar months, pay day 25, transfer day 26, no weekend rule. Net pay 3,000,000. Targets: living (no account, 500,000
// from the living item), a fixed one to 'rent' (800,000), a fixed one to 'pay' itself (100,000), saving (the item 'box'
// gets 300,000), the remainder to 'spare'. Remainder = 3,000,000 − 500,000 − 800,000 − 100,000 − 300,000 = 1,300,000.
import type { Account, AllocationTarget, Balance, Settings, Spending } from '../../src/data/types'
import { monthMoney, projectAccount, type AccountState } from '../../src/lib/calc'
import { accountMonthIn } from '../../src/lib/accounts'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26 }
const none: ReadonlySet<string> = new Set()
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const T: AllocationTarget[] = [
  { id: 'tl', name: 'Living', kind: 'living' },
  { id: 'tf', name: 'Rent', kind: 'fixed', accountId: 'rent' },
  { id: 'tp', name: 'Kept', kind: 'fixed', accountId: 'pay' },
  { id: 'ts', name: 'Saving', kind: 'saving' },
  { id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'spare' },
]
const ACCS = [acc('pay'), acc('rent'), acc('box', { group: 'saving', amount: 300_000 }), acc('spare')]
const bal = (accountId: string): Balance => ({ id: accountId, accountId, date: '2026-11-30', amount: 1_000_000 })
const st = (settings: Settings, over: Partial<AccountState> = {}): AccountState => ({
  settings, phases: [{ id: 'p', label: '', name: 'p', from: '2026-01', to: null, amounts: { tf: 800_000, tp: 100_000 } }], targets: T,
  living: { food: 0, transit: 0, allowance: 0 }, livingItems: [{ id: 'li', name: 'Food', kind: '', payMethod: '', amount: 500_000, from: null, code: null, amounts: {} }],
  subscriptions: [], planChanges: [], spendings: [], cards: [], accounts: ACCS, balances: ACCS.map((a) => bal(a.id)), ...over,
})
const proj = (s: AccountState, id: string, from = '2026-12', n = 1) => projectAccount(s.accounts.find((a) => a.id === id)!, s, none, from, n)!
const PAY: Settings = { ...S, payAccountId: 'pay' }

test('V-2: without a pay account every account projects as before; a pay account changes no left over or distribution', () => {
  const { payAccountId: _p, ...old } = S
  for (const a of ACCS) {
    assert.deepEqual(proj(st(S), a.id, '2026-12', 3), proj(st(old as Settings), a.id, '2026-12', 3), a.id)
    assert.deepEqual(proj(st({ ...S, payAccountId: null }), a.id, '2026-12', 3), proj(st(old as Settings), a.id, '2026-12', 3), a.id)
  }
  assert.deepEqual(proj(st(S), 'pay'), [{ ym: '2026-12', inflow: 100_000, outflow: 0, end: 1_100_000 }]) // before: only its own target
  assert.equal(accountMonthIn(ACCS[0]!, st(S), '2026-12'), 100_000)
  for (const ym of ['2026-12', '2027-01']) assert.deepEqual(monthMoney(st(PAY), ym), monthMoney(st(S), ym), ym)
})

test('the pay account: the salary in on the pay day, the distribution to other accounts out on the transfer day', () => {
  // out = rent 800,000 + box 300,000 + spare 1,300,000 = 2,400,000; living (no account) and its own target stay
  assert.deepEqual(proj(st(PAY), 'pay'), [{ ym: '2026-12', inflow: 3_000_000, outflow: 2_400_000, end: 1_600_000 }])
  assert.equal(accountMonthIn(ACCS[0]!, st(PAY), '2026-12'), 3_000_000)
  // the other accounts get what they got before
  for (const id of ['rent', 'box', 'spare']) assert.deepEqual(proj(st(PAY), id), proj(st(S), id), id)
  // what the month moves in and out of all four accounts together: the salary less what stays in the pay account
  const net = (s: AccountState) => ACCS.reduce((n, a) => n + proj(s, a.id)[0]!.end - 1_000_000, 0)
  assert.equal(net(st(PAY)), 3_000_000)
})

test('the pay account: a received salary counts instead of the net pay', () => {
  const s = st(PAY, { incomeReceipts: [{ id: 'r', itemId: null, ym: '2026-12', amount: 2_900_000 }] })
  // the distribution splits 2,900,000: the remainder is 1,200,000, so 100,000 less goes out too
  assert.deepEqual(proj(s, 'pay'), [{ ym: '2026-12', inflow: 2_900_000, outflow: 2_300_000, end: 1_600_000 }])
})

test('the pay account: card money of other paying accounts goes out with the distribution; spendings paid from the salary leave on their date', () => {
  const spend = (id: string, payBy: 'card' | 'salary', date: string, amount: number, cardId?: string): Spending => ({
    id, name: id, category: '', bought: '2026-11-20', amount, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy, count: 1, fee: 0, interval: null,
    cancelled: false, ...(cardId ? { cardId } : {}), rounds: [{ no: 1, date, amount, state: 'left', edited: false }],
  })
  const cards = [{ id: 'c', name: 'c', last4: '', accountId: 'rent', billingDay: 14 }]
  // a card bill of 12-14 counts in November (the pay before it is 11-25), a salary spending of 12-10 in December
  const s = st(PAY, { cards, spendings: [spend('bill', 'card', '2026-12-14', 50_000, 'c'), spend('cash', 'salary', '2026-12-10', 20_000)] })
  // December: the remainder is 1,300,000 − 20,000 = 1,280,000; out = 800,000 + 300,000 + 1,280,000 = 2,380,000 + the cash round 20,000
  assert.deepEqual(proj(s, 'pay'), [{ ym: '2026-12', inflow: 3_000_000, outflow: 2_400_000, end: 1_600_000 }])
  // November (records of 11-01): the card's 50,000 is off the remainder (1,250,000) and goes out with the distribution to
  // rent, beside its 800,000 — the same 2,400,000 leaves
  const nov = st(PAY, { cards, spendings: [spend('bill', 'card', '2026-12-14', 50_000, 'c')], balances: ACCS.map((a) => ({ ...bal(a.id), date: '2026-11-01' })) })
  assert.deepEqual(proj(nov, 'pay', '2026-11'), [{ ym: '2026-11', inflow: 3_000_000, outflow: 2_400_000, end: 1_600_000 }])
  assert.deepEqual(proj(nov, 'rent', '2026-11'), [{ ym: '2026-11', inflow: 850_000, outflow: 0, end: 1_850_000 }])
})

test('the pay account: no salary in a month whose net pay is 0; an account that is gone names none', () => {
  // the targets still send (rent 800,000, box 300,000); the remainder is short (−1,700,000) and sends nothing
  assert.deepEqual(proj(st({ ...PAY, netPay: 0 }), 'pay'), [{ ym: '2026-12', inflow: 0, outflow: 1_100_000, end: -100_000 }])
  const gone = st({ ...S, payAccountId: 'gone' })
  for (const a of ACCS) assert.deepEqual(proj(gone, a.id), proj(st(S), a.id), a.id)
})

test('the pay account: other incomes come in on their dates, so with no transfers it does not drift (review rc2-r2 F-1)', () => {
  // the reviewer's probe: pay 3,000,000, a fixed 800,000 to 'rent', the remainder to 'spare', one monthly income of
  // 1,000,000 on day 10 with no account. Before the fix the pay account fell by 1,000,000 a month.
  const T2: AllocationTarget[] = [{ id: 'tf', name: 'Rent', kind: 'fixed', accountId: 'rent' }, { id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'spare' }]
  const A2 = [acc('pay'), acc('rent'), acc('spare')]
  const base = (over: Partial<AccountState> = {}): AccountState => ({
    ...st(PAY), targets: T2, livingItems: [], accounts: A2, balances: A2.map((a) => bal(a.id)),
    phases: [{ id: 'p', label: '', name: 'p', from: '2026-01', to: null, amounts: { tf: 800_000 } }], ...over,
  })
  const ends = (s: AccountState, id: string) => proj(s, id, '2026-12', 3).map((m) => m.end)
  assert.deepEqual(ends(base(), 'pay'), [1_000_000, 1_000_000, 1_000_000])
  const inc = base({ incomes: [{ id: 'i1', name: 'Side', cycle: 'monthly', day: 10, amount: 1_000_000, accountId: null }] })
  assert.deepEqual(ends(inc, 'pay'), [1_000_000, 1_000_000, 1_000_000]) // flat, not falling
  assert.deepEqual(proj(inc, 'pay')[0], { ym: '2026-12', inflow: 4_000_000, outflow: 4_000_000, end: 1_000_000 })
  assert.deepEqual(ends(inc, 'spare'), [4_200_000, 7_400_000, 10_600_000])
  assert.equal(accountMonthIn(A2[0]!, inc, '2026-12'), 4_000_000) // the 이번 달 column: what the incomes bring
  // a receipt counts instead of the expected amount; money that came in once comes in on its date
  const got = base({
    incomes: [{ id: 'i1', name: 'Side', cycle: 'monthly', day: 10, amount: 1_000_000, accountId: null }],
    incomeReceipts: [{ id: 'r', itemId: 'i1', ym: '2026-12', amount: 900_000 }],
    incomeExtras: [{ id: 'x', date: '2026-12-15', name: 'Once', amount: 50_000 }],
  })
  assert.deepEqual(proj(got, 'pay')[0], { ym: '2026-12', inflow: 3_950_000, outflow: 3_950_000, end: 1_000_000 })
  // a yearly income on its date in its month
  const yearly = base({ incomes: [{ id: 'y', name: 'Bonus', cycle: 'yearly', month: 12, day: 5, amount: 2_000_000, accountId: null }] })
  assert.deepEqual(ends(yearly, 'pay'), [1_000_000, 1_000_000, 1_000_000])
  assert.deepEqual(proj(yearly, 'pay')[0], { ym: '2026-12', inflow: 5_000_000, outflow: 5_000_000, end: 1_000_000 })
  // no pay account: nothing changes for the others (the incomes come into no account, as before)
  assert.deepEqual(ends(base({ settings: S, incomes: inc.incomes }), 'pay'), [1_000_000, 1_000_000, 1_000_000])
})
