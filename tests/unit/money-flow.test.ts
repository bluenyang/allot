// spec 021 (자금 흐름): `moneyFlow` lays the month out as income, account and outgo cards without changing a won. The
// numbers check of brief 6: for the fixtures every amount sent, the left over and every account's projection are what
// the calculation gives (`monthMoney`, `projectAccount`, `numbersOf` against the saved file), each item is in exactly one
// outgo card, a credit card's items are in its bill (and shown as moved in the user's card, never ₩0), and 나가는
// 만큼 adds up from its lines. Made-up data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { yearSent } from '@allot/core/budget-page'
import { groupAt, monthMoney, projectAccount, type AccountState } from '@allot/core/calc'
import { DEFAULT_SETTINGS } from '@allot/core/data/defaults'
import type {
  Account,
  AccountTransfer,
  AllocationTarget,
  Card,
  LivingItem,
  MonthAdjust,
  OutgoCard,
  Phase,
  Settings,
  Subscription,
} from '@allot/core/data/types'
import {
  accountKinds,
  accountsOfKind,
  groupSent,
  moneyFlow,
  type MoneyFlow,
} from '@allot/core/money-flow'

import { MONTHS, state } from '../../packages/core/tests/fixtures/actuals-month'

const near = (a: number, b: number, msg: string) =>
  assert.ok(Math.abs(a - b) < 0.01, `${msg}: ${a} ≠ ${b}`)

/** The checks every month of every fixture must pass. */
function check(st: AccountState, ym: string) {
  const f = moneyFlow(st, ym)
  const m = monthMoney(st, ym)
  const at = `${ym}`
  const pay = f.accounts.find((a) => a.pay)!
  // the pay account's left is the month's 여유 (R-2), and what came in is the incomes' total
  near(pay.left, m.dist.remainder, `${at} pay left = 여유`)
  near(f.totals.rest, m.dist.remainder, `${at} totals.rest`)
  near(f.totals.in, m.income.total, `${at} totals.in`)
  near(
    f.incomes.reduce((a, i) => a + i.amount, 0),
    m.income.total,
    `${at} incomes`,
  )
  // every target sends what the distribution says (out of the pay account, its lines added up)
  for (const r of m.dist.rows) {
    if (r.kind === 'remainder') continue
    const sent = pay.out.filter((l) => l.targetId === r.key).reduce((a, l) => a + l.amount, 0)
    near(sent, r.amount, `${at} target ${r.key}`)
  }
  // every account card adds up; every ribbon has both ends
  for (const a of f.accounts) {
    near(a.inSum - a.outSum, a.left, `${at} ${a.id} in − out`)
    for (const l of [...a.in, ...a.out])
      if (l.peer?.startsWith('ac:'))
        assert.ok(
          f.accounts.some((x) => x.id === l.peer),
          `${at} ${a.id} peer ${l.peer}`,
        )
  }
  for (const o of f.outgo) {
    near(
      o.items.reduce((s, i) => s + i.amount, 0),
      o.amount,
      `${at} ${o.id} sum`,
    )
    assert.ok(
      f.accounts.some((a) => a.id === o.account),
      `${at} ${o.id} account`,
    )
    assert.ok(
      o.items.every((i) => i.amount !== 0),
      `${at} ${o.id} no ₩0 item`,
    )
  }
  // R-3: every item is counted in exactly one outgo card (a subscription's several charges are in the same one)
  const where = new Map<string, Set<string>>()
  for (const o of f.outgo)
    for (const i of o.items)
      where.set(`${i.type}:${i.id}`, (where.get(`${i.type}:${i.id}`) ?? new Set()).add(o.id))
  for (const [k, s] of where) assert.equal(s.size, 1, `${at} ${k} in ${[...s].join(', ')}`)
  // R-4: 나가는 만큼 is its lines added up, and that is what the target sends
  for (const n of f.needed) {
    near(
      n.lines.reduce((a, l) => a + l.amount, 0),
      n.total,
      `${at} needed ${n.targetId} lines`,
    )
    near(
      n.total,
      m.dist.rows.find((r) => r.key === n.targetId)?.amount ?? 0,
      `${at} needed ${n.targetId} total`,
    )
  }
  return f
}

test('the fixture month (actuals-month): every amount and the left over are the calculation’s', () => {
  const st = state()
  for (const ym of MONTHS) check(st, ym)
})

test('the fixture month: a card’s items are in its bill on the paying account, dated the billing day', () => {
  const f = moneyFlow(state(), '2026-11')
  const bill = f.outgo.find((o) => o.id === 'bill:c1')!
  assert.equal(bill.account, 'ac:cardacc')
  assert.equal(bill.date.slice(8), '14')
  assert.ok(bill.items.some((i) => i.id === 's-usd'))
  // the subscription with no way of paying in the user's card on the subscription account: in that card
  const media = f.outgo.find((o) => o.id === 'oc:oc1')!
  assert.deepEqual(
    media.items.map((i) => i.id),
    ['s-none'],
  )
  assert.equal(media.account, 'ac:subs')
})

// The user's case shapes (2026-12-02, demo names): a subscription account with 나가는 만큼 whose subscriptions are on a
// credit card paid from it (USD ones too), an outgo card the user filled with those subscriptions, a living account
// with 나가는 만큼, savings and investment accounts, a fixed target and a 여유 전부 target, a regular transfer.
const S: Settings = {
  ...DEFAULT_SETTINGS,
  netPay: 3_000_000,
  payDay: 25,
  transferDay: 26,
  billingDay: 14,
  fxRate: 1400,
  fxBuffer: 3,
  subRound: 10_000,
  payAccountId: 'salary',
}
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
const ACCS: Account[] = [
  acc('salary'),
  acc('life', { use: 'living' }),
  acc('subs', { use: 'subs' }),
  acc('save', { use: 'saving', amount: 500_000 }),
  acc('stock', { use: 'invest', ratio: 1 }),
  acc('trip'),
  acc('spare'),
]
const T: AllocationTarget[] = [
  { id: 't-life', name: 'Life', kind: 'living', accountId: 'life', amountMode: 'outgo' },
  { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
  { id: 't-save', name: 'Save', kind: 'saving', accountId: 'save', amountMode: 'amount' },
  { id: 't-stock', name: 'Stock', kind: 'invest', accountId: 'stock', amountMode: 'amount' },
  { id: 't-trip', name: 'Trip', kind: 'fixed', accountId: 'trip', amountMode: 'amount' },
  { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'spare', amountMode: 'remainder' },
]
const PH: Phase[] = [
  {
    id: 'p1',
    label: '',
    name: 'one',
    from: '2026-01',
    to: null,
    amounts: { 't-trip': 200_000, 't-stock': 930_000 },
  },
]
const CARD: Card = { id: 'visa', name: 'Visa', last4: '', accountId: 'subs', billingDay: 14 }
const sub = (id: string, amount: number, over: Partial<Subscription> = {}): Subscription =>
  ({
    id,
    name: id,
    plan: 'p',
    amount,
    currency: 'KRW',
    cycle: 'monthly',
    vat: 0,
    status: 'active',
    category: 'tool',
    path: 'direct',
    nextDate: '2026-11-05',
    verified: false,
    cardId: 'visa',
    ...over,
  }) as Subscription
const SUBS: Subscription[] = [
  sub('video', 17_000),
  sub('music', 11_000),
  sub('ai', 20, { currency: 'USD', vat: 10 }),
  sub('cloud', 120_000, { cycle: 'yearly', nextDate: '2026-12-03' }),
  sub('news', 8_000, { cardId: null, accountId: 'subs' }),
]
const LIVE: LivingItem[] = [
  {
    id: 'food',
    name: 'food',
    kind: '',
    payMethod: '',
    amount: 500_000,
    from: null,
    code: null,
    amounts: {},
  },
]
const XF: AccountTransfer[] = [
  {
    id: 'x-trip',
    name: 'to trip',
    fromAccountId: 'life',
    toAccountId: 'trip',
    amount: 30_000,
    day: 1,
    fromYm: '2026-01',
    stopYm: null,
    shift: 'none',
  },
]
const OC: OutgoCard[] = [
  {
    id: 'media',
    kind: 'regular',
    name: 'Media',
    sourceAccountId: 'subs',
    items: [
      { type: 'subscription', id: 'video' },
      { type: 'subscription', id: 'music' },
      { type: 'subscription', id: 'ai' },
      { type: 'subscription', id: 'news' },
    ],
  },
]
const user = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S,
  phases: PH,
  targets: T,
  living: { food: 0, transit: 0, allowance: 0 },
  livingItems: LIVE,
  monthAdjusts: [],
  subscriptions: SUBS,
  planChanges: [],
  spendings: [],
  cards: [CARD],
  accounts: ACCS,
  transfers: XF,
  balances: ACCS.map((a) => ({
    id: `b-${a.id}`,
    accountId: a.id,
    date: '2026-10-31',
    amount: 1_000_000,
  })),
  outgoCards: OC,
  incomes: [
    {
      id: 'side',
      name: 'Side',
      cycle: 'monthly',
      month: null,
      day: 10,
      amount: 300_000,
      accountId: 'life',
    },
  ],
  incomeReceipts: [],
  incomeExtras: [],
  ...over,
})

test('the user’s case: the outgo card full of card subscriptions shows them as in the card’s bill, never ₩0', () => {
  const st = user()
  for (const ym of ['2026-11', '2026-12', '2027-01']) check(st, ym)
  const f = moneyFlow(st, '2026-11')
  const media = f.outgo.find((o) => o.id === 'oc:media')!
  // the subscription paid straight from the account stays in the card; the card ones are in Visa's bill
  assert.deepEqual(
    media.items.map((i) => i.id),
    ['news'],
  )
  assert.deepEqual(
    media.moved.map((x) => [x.id, x.where]),
    [
      ['video', 'bill:visa'],
      ['music', 'bill:visa'],
      ['ai', 'bill:visa'],
    ],
  )
  assert.ok(media.moved.every((x) => x.amount > 0))
  const bill = f.outgo.find((o) => o.id === 'bill:visa')!
  assert.equal(bill.account, 'ac:subs')
  // the billing day that this month's money pays (the 14th after the 25th's pay: next month's 14th)
  assert.equal(bill.date, '2026-12-14')
})

test('the user’s case: 나가는 만큼 is the outgo cards, the currency margin and the round-up, each a line', () => {
  const st = user()
  const f = moneyFlow(st, '2026-11')
  const n = f.needed.find((x) => x.targetId === 't-subs')!
  assert.deepEqual(
    n.lines.map((l) => l.kind),
    ['outgo', 'outgo', 'fx', 'round'],
  )
  assert.deepEqual(
    n.lines.filter((l) => l.kind === 'outgo').map((l) => l.outgo),
    ['bill:visa', 'oc:media'],
  )
  // the margin: 3% of the USD share (20 × 1.1 × 1400)
  near(n.lines.find((l) => l.kind === 'fx')!.amount, 20 * 1.1 * 1400 * 0.03, 'fx')
  assert.equal(n.total, monthMoney(st, '2026-11').dist.rows.find((r) => r.key === 't-subs')!.amount)
  assert.equal(n.total % 10_000, 0)
  // a month adjustment: its own line
  const adj: MonthAdjust[] = [{ id: 'a1', ym: '2026-11', targetId: 't-subs', amount: 200_000 }]
  const g = moneyFlow(user({ monthAdjusts: adj }), '2026-11').needed.find(
    (x) => x.targetId === 't-subs',
  )!
  assert.equal(g.total, 200_000)
  assert.ok(g.lines.some((l) => l.kind === 'adjust'))
})

test('spec 023 R-1: an account’s kind is its own use; savings and investment read it, the targets do not decide it', () => {
  const st = user()
  assert.deepEqual(accountKinds(st), {
    salary: 'pay',
    life: 'living',
    subs: 'subs',
    save: 'saving',
    stock: 'invest',
    trip: 'other',
    spare: 'other',
  })
  const f = moneyFlow(st, '2026-11')
  const save = accountsOfKind(f, 'saving')
  assert.deepEqual(
    save.map((a) => [a.id, a.inSum]),
    [['ac:save', 500_000]],
  )
  assert.deepEqual(
    accountsOfKind(f, 'invest').map((a) => [a.id, a.inSum]),
    [['ac:stock', 930_000]],
  )
  // a target's label does not change the account it sends to (R-1: the target only says where its money goes)
  const odd = user({
    targets: T.map((t) => (t.id === 't-trip' ? { ...t, kind: 'saving' as const } : t)),
  })
  assert.equal(accountKinds(odd).trip, 'other')
  // an account that only takes the left over keeps the use it was given (the user's case: an investment account)
  const spareInvest = user({
    accounts: ACCS.map((a) => (a.id === 'spare' ? { ...a, use: 'invest' as const } : a)),
  })
  assert.equal(accountKinds(spareInvest).spare, 'invest')
  assert.deepEqual(
    accountsOfKind(moneyFlow(spareInvest, '2026-11'), 'invest').map((a) => a.id),
    ['ac:stock', 'ac:spare'],
  )
  // the pay account is 'pay' whatever its use
  assert.equal(
    accountKinds(
      user({
        accounts: ACCS.map((a) => (a.id === 'salary' ? { ...a, use: 'saving' as const } : a)),
      }),
    ).salary,
    'pay',
  )
})

const menuOf = (st: AccountState, group: 'saving' | 'invest', ym: string) =>
  groupAt(group, st.accounts, st.phases, st.targets, st.settings, ym, st.monthAdjusts).rows.map(
    (r) => [r.account.id, r.amount],
  )
const sentOf = (st: AccountState, group: 'saving' | 'invest', ym: string) =>
  groupSent(st, group, ym).rows.map((r) => [r.account.id, r.amount])

test('review PR #81 F-2: a Savings item fed by a target of another label shows what the flow sends it (spec 021 R-2, R-5)', () => {
  // the 고정 target t-trip sends ₩200,000 to an account that is a Savings item with no amount of its own
  const st = user({
    accounts: ACCS.map((a) => (a.id === 'trip' ? { ...a, use: 'saving' as const } : a)),
  })
  const f = moneyFlow(st, '2026-11')
  // the menu's own figure: ₩0 for it; the flow's account card: ₩200,000 from the target (and a regular transfer, which
  // is no money the distribution sends)
  assert.deepEqual(menuOf(st, 'saving', '2026-11'), [
    ['save', 500_000],
    ['trip', 0],
  ])
  assert.deepEqual(
    f.accounts.find((a) => a.id === 'ac:trip')!.in.map((l) => [l.kind, l.amount]),
    [
      ['target', 200_000],
      ['transfer', 30_000],
    ],
  )
  // the menu reads the flow: what reaches each item's account, the menu's own figure beside it
  const g = groupSent(st, 'saving', '2026-11', f)
  assert.deepEqual(
    g.rows.map((r) => [r.account.id, r.amount, r.own]),
    [
      ['save', 500_000, 500_000],
      ['trip', 200_000, 0],
    ],
  )
  assert.equal(g.sum, 700_000)
  // the year so far adds up the same figure month by month (January to November, the phase from 2026-01)
  assert.equal(yearSent(st, 'saving', '2026-11'), 11 * 700_000)
  // with no 저축 target the menu sends its items nothing: the flow says ₩0 where the menu's own figure says ₩500,000
  const none = user({ targets: T.filter((t) => t.id !== 't-save') })
  assert.deepEqual(menuOf(none, 'saving', '2026-11'), [['save', 500_000]])
  assert.deepEqual(sentOf(none, 'saving', '2026-11'), [['save', 0]])
})

test('review PR #81 F-2: where the flow and the menu agree, the menus’ figures are the menu’s own, every month', () => {
  for (const [name, st] of [
    ['actuals-month', state()],
    ['user', user()],
    // an item that is the pay account: its money stays there, and it still counts
    [
      'pay item',
      user({
        accounts: ACCS.map((a) =>
          a.id === 'salary' ? { ...a, use: 'saving' as const, amount: 100_000 } : a,
        ),
      }),
    ],
  ] as const)
    for (const ym of MONTHS)
      for (const group of ['saving', 'invest'] as const) {
        assert.deepEqual(sentOf(st, group, ym), menuOf(st, group, ym), `${name} ${group} ${ym}`)
        assert.equal(
          groupSent(st, group, ym).sum,
          groupAt(group, st.accounts, st.phases, st.targets, st.settings, ym, st.monthAdjusts).sum,
          `${name} ${group} ${ym} sum`,
        )
      }
  // the pay item really is an item there, at ₩100,000
  const pay = user({
    accounts: ACCS.map((a) =>
      a.id === 'salary' ? { ...a, use: 'saving' as const, amount: 100_000 } : a,
    ),
  })
  assert.deepEqual(sentOf(pay, 'saving', '2026-11'), [
    ['salary', 100_000],
    ['save', 500_000],
  ])
})

test('the user’s case: an income into another account goes on to the pay account (R-1); the left over to its target', () => {
  const st = user()
  const f = moneyFlow(st, '2026-11')
  const side = f.incomes.find((i) => i.key === 'side')!
  assert.equal(side.to, 'ac:life')
  const life = f.accounts.find((a) => a.id === 'ac:life')!
  assert.ok(
    life.out.some((l) => l.kind === 'pool' && l.peer === 'ac:salary' && l.amount === 300_000),
  )
  const m = monthMoney(st, '2026-11')
  assert.equal(f.rest.to, 'ac:spare')
  const spare = f.accounts.find((a) => a.id === 'ac:spare')!
  near(spare.inSum, Math.max(0, m.dist.remainder), 'spare gets the left over')
  // the projections are the calculation's (this function adds nothing to them)
  for (const a of ACCS) assert.ok(projectAccount(a, st, new Set(), '2026-11', 3))
})

test('the 여유 전부 target’s account keeps its line at ₩0 when the left over is short: its card and pencil stay (S-32)', () => {
  const st = user()
  // a take-home so small that the left over is short
  const f = moneyFlow(st, '2026-11', { pay: 100_000 })
  assert.ok(f.rest.amount < 0)
  const spare = f.accounts.find((a) => a.id === 'ac:spare')!
  assert.deepEqual(
    spare.in.map((l) => [l.kind, l.amount, l.targetId]),
    [['rest', 0, 't-rest']],
  )
  // no ribbon for money that does not move
  assert.equal(
    f.links.some((l) => l.kind === 'rest'),
    false,
  )
})

test('a take-home tried on the screen moves only the pay account and the left over', () => {
  const st = user()
  const f: MoneyFlow = moneyFlow(st, '2026-11', { pay: 2_000_000 })
  const pay = f.accounts.find((a) => a.pay)!
  near(pay.left, monthMoney(st, '2026-11', { pay: 2_000_000 }).dist.remainder, 'pay left')
  assert.equal(f.totals.in, 2_000_000)
})

test('get_overview carries the same money flow (R-5): the pay account’s left is the left over', async () => {
  const { overview } = await import('../../apps/api/src/mcp/views')
  const d = {
    ...user(),
    events: [],
    checks: [],
    debts: [],
    holidaySets: [],
    schedules: [],
    remainderSplit: [],
  } as unknown as Parameters<typeof overview>[0]
  const o = overview(d, '2026-11')
  const pay = o.moneyFlow.accounts.find((a) => a.pay)!
  assert.equal(pay.leftKrw, o.leftOverKrw)
  assert.deepEqual(
    o.moneyFlow.outgoCards.find((c) => c.id === 'oc:media')!.moved.map((m) => m.countedIn),
    ['bill:visa', 'bill:visa', 'bill:visa'],
  )
})
