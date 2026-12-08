// spec 013 V-6: the budget core calculations (W-2), no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { accountMonthIn } from '../src/accounts.ts'
import * as calc from '../src/calc.ts'
import {
  accountFromGroup,
  bufferGauge,
  goalAlerts,
  goalMonth,
  groupAt,
  groupValue,
  itemSent,
  monthMoney,
  planRounds,
  projectAccount,
  monthlyDeposits,
  yearContribution,
  type AccountState,
} from '../src/calc.ts'
import type {
  Account,
  AllocationTarget,
  Card,
  LivingItem,
  Phase,
  Priced,
  Spending,
} from '../src/data/types.ts'
import * as FIX from './fixtures/actuals-month.ts'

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
const P1: Phase = {
  id: 'p1',
  label: '',
  name: 'one',
  from: '2026-01',
  to: '2026-12',
  amounts: { tf: 200_000, ts: 1_000_000, ti: 1_000_000 },
}
const P2: Phase = {
  id: 'p2',
  label: '',
  name: 'two',
  from: '2027-01',
  to: null,
  amounts: { tf: 300_000, ts: 600_000, ti: 1_200_000 },
}
const T: AllocationTarget[] = [
  { id: 'tl', name: 'Living', kind: 'living' },
  { id: 'tf', name: 'Fixed', kind: 'fixed', accountId: 'emergency' },
  { id: 'tr', name: 'Rest', kind: 'remainder' },
]
const item = (id: string, amount: number, over: Partial<LivingItem> = {}): LivingItem => ({
  id,
  name: id,
  kind: '',
  payMethod: '',
  amount,
  from: null,
  code: null,
  amounts: {},
  ...over,
})
const acc = (id: string, over: Partial<Account> = {}): Account => ({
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
  ...over,
})
const state = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S,
  phases: [P1, P2],
  targets: T,
  living: { food: 0, transit: 0, allowance: 0 },
  livingItems: [],
  subscriptions: [],
  planChanges: [],
  spendings: [],
  accounts: [],
  balances: [],
  cards: [],
  ...over,
})

const CARD: Card = { id: 'c1', name: 'Card', last4: '', accountId: 'living-acc', billingDay: 12 }

test('projection: from the last record, transfers in on the transfer day, the buffer bill out and refills in (S-6, S-8)', () => {
  const r = planRounds(
    {
      bought: '2026-11-18',
      how: 'buffer',
      payBy: 'card',
      count: 2,
      principal: 400_000,
      refillFrom: '2026-12-25',
    },
    S,
    none,
  )
  const sp: Spending = {
    id: 's1',
    name: 'PC',
    category: 'home',
    bought: '2026-11-18',
    amount: 400_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'buffer',
    payBy: 'card',
    count: 2,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: 'c1',
    refillFrom: '2026-12-25',
    rounds: r,
  }
  const living = acc('living-acc', { buffer: 1_000_000 })
  const targets: AllocationTarget[] = [
    { id: 'tl', name: 'Living', kind: 'living', accountId: 'living-acc' },
    { id: 'tr', name: 'Rest', kind: 'remainder' },
  ]
  const st = state({
    targets,
    livingItems: [item('food', 500_000)],
    accounts: [living],
    cards: [CARD],
    spendings: [sp],
    balances: [{ id: 'b1', accountId: 'living-acc', date: '2026-11-20', amount: 1_200_000 }],
  })
  const rows = projectAccount(living, st, none, '2026-11', 4)!
  // Nov: transfer 26th +500,000. Dec: bill 12th −400,000, transfer +500,000, refill 25th +200,000.
  assert.deepEqual(
    rows.map((x) => [x.ym, x.inflow, x.outflow, x.end]),
    [
      ['2026-11', 500_000, 0, 1_700_000],
      ['2026-12', 700_000, 400_000, 2_000_000],
      ['2027-01', 700_000, 0, 2_700_000],
      ['2027-02', 500_000, 0, 3_200_000],
    ],
  )
  assert.equal(projectAccount(acc('other'), st, none, '2026-11'), null)
  // the gauge: before any refill, the whole bill is used; after the first, half
  assert.deepEqual(bufferGauge(living, st, '2026-12-01'), {
    buffer: 1_000_000,
    used: 400_000,
    left: 600_000,
  })
  assert.deepEqual(bufferGauge(living, st, '2026-12-25'), {
    buffer: 1_000_000,
    used: 200_000,
    left: 800_000,
  })
})

test('review 1 F-4: without the menu target nothing is sent to its items, so the forecast adds nothing', () => {
  const cma = acc('cma', { use: 'saving', amount: 500_000, goal: 11_000_000 })
  const st = state({
    accounts: [cma],
    balances: [{ id: 'b1', accountId: 'cma', date: '2026-11-01', amount: 10_000_000 }],
  })
  const rows = projectAccount(cma, st, none, '2026-11', 2)!
  assert.deepEqual(
    rows.map((r) => r.end),
    [10_000_000, 10_000_000],
  )
  assert.deepEqual(goalAlerts(st, '2027-06-01', none), [])
})

test("review 1 F-9: a savings total linked to an account is not counted there; a remainder account pays its card bill once, on the bill's date", () => {
  const targets: AllocationTarget[] = [
    { id: 'ts', name: 'Savings', kind: 'saving', accountId: 'pay' },
    { id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'pay' },
  ]
  const pay = acc('pay')
  const itemInner = acc('cma', { use: 'saving', amount: 400_000 })
  const card: Card = { id: 'c1', name: 'Card', last4: '', accountId: 'pay', billingDay: 16 }
  const sp: Spending = {
    id: 's1',
    name: 'TV',
    category: 'home',
    bought: '2026-11-02',
    amount: 100_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'lump',
    payBy: 'card',
    count: 1,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: 'c1',
    refillFrom: null,
    rounds: [{ no: 1, date: '2026-12-16', amount: 100_000, state: 'left', edited: false }],
  }
  const st = state({
    targets,
    accounts: [pay, itemInner],
    cards: [card],
    spendings: [sp],
    balances: [{ id: 'b', accountId: 'pay', date: '2026-11-30', amount: 0 }],
  })
  // the card bill of 12-16 is paid with the pay of 11-25, so it comes off November's remainder (spec 018 S-5):
  // 3,000,000 − 400,000 (savings) − 100,000 (card bill) = 2,500,000
  assert.equal(monthMoney(st, '2026-11').dist.remainder, 2_500_000)
  // December: the remainder 3,000,000 − 400,000 (savings) = 2,600,000 comes in on 12-26, and the bill leaves on
  // 12-16 — the record of 11-30 is a real balance and still holds that money (review 3 F-1; spec 018 A-31, A-7 ①).
  // The money for the bill came in beside November's remainder on 11-26, before the record.
  const dec = projectAccount(pay, st, none, '2026-12', 1)![0]!
  assert.deepEqual([dec.inflow, dec.outflow, dec.end], [2_600_000, 100_000, 2_500_000])
  // a record before November's transfer sees both: 2,500,000 + 100,000 in on 11-26, 100,000 out on 12-16
  const early = state({
    ...st,
    balances: [{ id: 'b', accountId: 'pay', date: '2026-11-20', amount: 0 }],
  })
  assert.deepEqual(
    projectAccount(pay, early, none, '2026-11', 2)!.map((r) => [r.inflow, r.outflow, r.end]),
    [
      [2_600_000, 0, 2_600_000],
      [2_600_000, 100_000, 5_100_000],
    ],
  )
})

// Review 3 F-1 (the reviewer's probe): the account that takes the left over pays a card. One bill of 100,000 dated
// 12-14 (pay day 25, transfer day 26, the calendar basis; nothing else is allocated, so the account gets 3,000,000 a
// month in all). A balance record is a real balance: it holds every transfer and bill dated on or before it. Whatever
// the record's date, the end of January is the transfers after the record minus the bill if it comes after the record.
test('review 3 F-1: a remainder account that pays a card ends where the real balance does, for every date of the record', () => {
  const targets: AllocationTarget[] = [
    { id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'rest' },
  ]
  const rest = acc('rest')
  const card: Card = { id: 'c1', name: 'Card', last4: '', accountId: 'rest', billingDay: 14 }
  const sp: Spending = {
    id: 's1',
    name: 'TV',
    category: 'home',
    bought: '2026-11-02',
    amount: 100_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'lump',
    payBy: 'card',
    count: 1,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: 'c1',
    refillFrom: null,
    rounds: [{ no: 1, date: '2026-12-14', amount: 100_000, state: 'left', edited: false }],
  }
  const at = (rec: string) =>
    state({
      targets,
      accounts: [rest],
      cards: [card],
      spendings: [sp],
      balances: [{ id: 'b', accountId: 'rest', date: rec, amount: 0 }],
    })
  const truth = (rec: string) =>
    ['2026-11-26', '2026-12-26', '2027-01-26'].filter((d) => d > rec).length * 3_000_000 -
    ('2026-12-14' > rec ? 100_000 : 0)
  for (const rec of [
    '2026-11-10',
    '2026-11-25',
    '2026-11-26',
    '2026-11-30',
    '2026-12-05',
    '2026-12-13',
    '2026-12-14',
    '2026-12-20',
    '2026-12-25',
    '2026-12-26',
    '2026-12-30',
  ]) {
    assert.equal(
      projectAccount(rest, at(rec), none, '2026-11', 3)![2]!.end,
      truth(rec),
      `record ${rec}`,
    )
  }
  // the left over itself, the allocation rows and the paying-account block are what they were: only the projection moved
  const nov = monthMoney(at('2026-11-10'), '2026-11').dist
  assert.equal(nov.remainder, 2_900_000)
  assert.deepEqual(nov.payouts, [
    { accountId: 'rest', subscriptions: 0, card: 100_000, refill: 0, total: 100_000 },
  ])
  assert.deepEqual(monthMoney(at('2026-11-10'), '2026-12').dist.payouts, [])
  // and the accounts table's "this month" is the same money as the projection's inflow: 2,900,000 + 100,000
  assert.equal(accountMonthIn(rest, at('2026-11-10'), '2026-11'), 3_000_000)
  assert.equal(projectAccount(rest, at('2026-11-10'), none, '2026-11', 1)![0]!.inflow, 3_000_000)
})

// Review 3 F-4: the money that comes into a paying account for its cards' bills (spec 018 S-6) passes through — it is
// no money put in, so the yearly limit does not count it. The reviewer's case: a bill of 100,000 on the 14th of every
// month of 2027, paid from an account with a yearly limit; nothing is allocated to the account.
test('review 3 F-4: the yearly contribution does not count the card money that passes through a paying account', () => {
  const payer = acc('payer', { annualLimit: 1_000_000, goal: 1_050_000 })
  const card: Card = { id: 'c1', name: 'Card', last4: '', accountId: 'payer', billingDay: 14 }
  const bills: Spending = {
    id: 's1',
    name: 'Year',
    category: 'home',
    bought: '2026-12-02',
    amount: 1_200_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'installment',
    payBy: 'card',
    count: 12,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: 'c1',
    refillFrom: null,
    rounds: Array.from({ length: 12 }, (_, i) => ({
      no: i + 1,
      date: `2027-${String(i + 1).padStart(2, '0')}-14`,
      amount: 100_000,
      state: 'left' as const,
      edited: false,
    })),
  }
  const st = state({
    accounts: [payer],
    cards: [card],
    spendings: [bills],
    balances: [{ id: 'b', accountId: 'payer', date: '2026-11-30', amount: 1_000_000 }],
  })
  // the projection still moves the money: each bill's 100,000 comes in on the 26th of the month before and leaves on the 14th
  const rows = projectAccount(payer, st, none, '2026-12', 3)!
  assert.deepEqual(
    rows.map((r) => [r.inflow, r.outflow, r.end]),
    [
      [100_000, 0, 1_100_000],
      [100_000, 100_000, 1_100_000],
      [100_000, 100_000, 1_100_000],
    ],
  )
  // but nothing was put into the account in 2027 (it was 1,100,000: eleven transfers of card money dated in the year)
  assert.equal(yearContribution(payer, st, none, 2027), 0)
  assert.equal(yearContribution(payer, st, none, 2026), 0)
  assert.equal(yearContribution(payer, { ...st, spendings: [] }, none, 2027), 0)
  // the same by dates, on a pay basis
  const onPay = { ...st, settings: { ...st.settings, monthBasis: 'pay' as const } }
  assert.equal(yearContribution(payer, onPay, none, 2027), 0)
  // what is put in still counts next to it: a deposit named by a balance record, and a transfer of a target linked to the account
  const withDeposit = {
    ...st,
    balances: [
      ...st.balances,
      { id: 'b2', accountId: 'payer', date: '2027-03-02', amount: 1_300_000, deposit: 200_000 },
    ],
  }
  assert.equal(yearContribution(payer, withDeposit, none, 2027), 200_000)
  const linked = state({
    ...st,
    targets: [{ id: 'tf', name: 'Fixed', kind: 'fixed', accountId: 'payer' }],
    phases: [{ id: 'p', label: '', name: 'P', from: '2026-01', to: null, amounts: { tf: 50_000 } }],
  })
  assert.equal(yearContribution(payer, linked, none, 2027), 12 * 50_000)
  // month by month (the 투자 · 저축 tile '올해 넣은 돈', the user 2026-12-08): the same money, a regular transfer in included
  const tr = { id: 't', name: 'F', fromAccountId: 'x', toAccountId: 'payer', amount: 30_000 }
  const tf = { ...tr, day: 27, fromYm: '2027-04', stopYm: null, shift: 'none' as const }
  const fed = { ...linked, transfers: [tf] }
  const by = monthlyDeposits(payer, fed, none, 2027)
  assert.deepEqual(by, [...Array(3).fill(50_000), ...Array(9).fill(80_000)])
  assert.equal(yearContribution(payer, fed, none, 2027), 3 * 50_000 + 9 * 80_000)
  // goals are untouched: the projection's balance is what it is (the card money is in the account at the month's end)
  assert.equal(goalMonth(payer, st, none), '2026-12')
})

test('review 2 F-2: a remainder account still counts its buffer use: the bill out and the refills back in', () => {
  const targets: AllocationTarget[] = [
    { id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'pay' },
  ]
  const pay = acc('pay', { buffer: 1_000_000 })
  const card: Card = { id: 'c1', name: 'Card', last4: '', accountId: 'pay', billingDay: 16 }
  const r = planRounds(
    {
      bought: '2026-11-18',
      how: 'buffer',
      payBy: 'card',
      count: 3,
      principal: 300_000,
      refillFrom: '2026-12-25',
    },
    S,
    none,
  )
  const sp: Spending = {
    id: 's1',
    name: 'PC',
    category: 'home',
    bought: '2026-11-18',
    amount: 300_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'buffer',
    payBy: 'card',
    count: 3,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: 'c1',
    refillFrom: '2026-12-25',
    rounds: r,
  }
  const st = state({
    targets,
    accounts: [pay],
    cards: [card],
    spendings: [sp],
    balances: [{ id: 'b', accountId: 'pay', date: '2026-11-30', amount: 0 }],
  })
  // December: remainder 3,000,000 − refill 100,000 = 2,900,000 in, the refill 100,000 back in, the bill 300,000 out
  const dec = projectAccount(pay, st, none, '2026-12', 1)![0]!
  assert.deepEqual([dec.inflow, dec.outflow, dec.end], [3_000_000, 300_000, 2_700_000])
  // the 이번 달 column counts the same money in (review 3 F-2)
  assert.equal(accountMonthIn(pay, st, '2026-12'), 3_000_000)
})

test('review rc2-1 F-2: an amount-split adjustment is spread over the items, so itemSent, projections, limits and goals follow it', () => {
  const targets: AllocationTarget[] = [...T, { id: 'ts', name: 'Savings', kind: 'saving' }]
  const accounts = [
    acc('a', { use: 'saving', amount: 300_000, annualLimit: 3_600_000 }),
    acc('b', { use: 'saving', amount: 100_000 }),
    acc('late', { use: 'saving', amount: 500_000, from: '2026-07' }),
  ]
  const monthAdjusts = [{ id: 'm1', ym: '2026-06', targetId: 'ts', amount: 100_000 }]
  const st = state({ targets, accounts, monthAdjusts })
  const g = groupAt('saving', accounts, st.phases, targets, S, '2026-06', monthAdjusts)
  // 'late' does not send in June: the adjustment goes to a and b only
  assert.deepEqual(
    g.rows.map((r) => r.amount),
    [75_000, 25_000, 0],
  )
  assert.equal(g.sum, 100_000)
  assert.equal(groupValue(g, monthAdjusts[0]), g.sum)
  assert.equal(monthMoney(st, '2026-06').dist.rows.find((r) => r.key === 'ts')!.amount, 100_000)
  assert.equal(itemSent(accounts[0]!, st, '2026-06'), 75_000)
  assert.equal(itemSent(accounts[0]!, st, '2026-07'), 300_000)
  // the projection and the yearly contribution read the spread amount in June
  const withRec = {
    ...st,
    balances: [{ id: 'b1', accountId: 'a', date: '2026-05-31', amount: 1_000_000 }],
  }
  assert.deepEqual(
    projectAccount(accounts[0]!, withRec, none, '2026-06', 2)!.map((m) => [m.inflow, m.end]),
    [
      [75_000, 1_075_000],
      [300_000, 1_375_000],
    ],
  )
  const full = state({ targets, accounts })
  assert.equal(
    yearContribution(accounts[0]!, full, none, 2026) -
      yearContribution(accounts[0]!, st, none, 2026),
    225_000,
  )
  // a sum of 0 (no item sends that month): no item gets it, the target does, as before
  const none0 = [{ id: 'm2', ym: '2026-06', targetId: 'ts', amount: 80_000 }]
  const st0 = state({ targets, accounts: [accounts[2]!], monthAdjusts: none0 })
  const g0 = groupAt('saving', st0.accounts, st0.phases, targets, S, '2026-06', none0)
  assert.deepEqual(
    [g0.rows.map((r) => r.amount), g0.sum, groupValue(g0, none0[0])],
    [[0], 0, 80_000],
  )
  assert.equal(monthMoney(st0, '2026-06').dist.rows.find((r) => r.key === 'ts')!.amount, 80_000)
  assert.equal(itemSent(accounts[2]!, st0, '2026-06'), 0)
})

test('review PR #81 R-1: an account with no group that its targets make a Savings item keeps every figure (spec 023 R-3)', () => {
  // up to 0.1.10: `group` null, so no menu item, yet still holding a monthly amount and a ratio (they counted nowhere);
  // the only target that sends to it is labelled 저축
  const targets: AllocationTarget[] = [
    ...FIX.TARGETS,
    { id: 't-x', name: 'X', kind: 'saving', accountId: 'x', amountMode: 'amount' },
  ]
  const phases: Phase[] = [
    { ...FIX.PHASES[0]!, amounts: { ...FIX.PHASES[0]!.amounts, 't-x': 200_000 } },
  ]
  const { use: _u, ...x } = { ...FIX.ACCOUNTS[0]!, id: 'x', name: 'x', amount: 500_000, ratio: 0.5 }
  const old = { ...x, group: null, amounts: { p1: 400_000 } }
  // before: the account as it counted up to 0.1.10 — no item (other)
  const before = FIX.state({
    accounts: [...FIX.ACCOUNTS, { ...old, use: 'other' as const }],
    targets,
    phases,
  })
  // after: the account as the upgrade reads it
  const moved = accountFromGroup(old, targets)
  const after = FIX.state({ accounts: [...FIX.ACCOUNTS, moved], targets, phases })
  // every month's distribution, left over, flow totals and projected balances, as before
  const C = calc as unknown as FIX.CalcLike
  assert.deepEqual(FIX.numbersOf(C, after), FIX.numbersOf(C, before))
  // it is a Savings item now (R-3), at none
  assert.equal(moved.use, 'saving')
  assert.deepEqual([moved.amount, moved.ratio, moved.amounts], [0, null, {}])
  assert.equal('group' in moved, false)
  // an account that had its group keeps its amounts; one that stays no item keeps them too (they still count nowhere)
  const save = { ...FIX.ACCOUNTS.find((a) => a.id === 'save')!, use: undefined, group: 'saving' }
  assert.deepEqual(accountFromGroup(save, targets), {
    ...FIX.ACCOUNTS.find((a) => a.id === 'save')!,
  })
  const { use: _t, ...trip } = { ...FIX.ACCOUNTS.find((a) => a.id === 'trip')!, amount: 9 }
  assert.deepEqual(accountFromGroup({ ...trip, group: null }, targets), { ...trip, use: 'other' })
})
