// spec 019 S-11, S-14 (W-9, V-3): the money flow of a month (`flowAt`) — its nodes and ribbons are made from the
// distribution, the month's spendings and the regular transfers only, and its totals add up: in = sent + spend + rest,
// rest = distributionAt's remainder. Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { flowAt, monthMoney, type AccountState } from '../src/calc.ts'
import { DEFAULT_SETTINGS } from '../src/data/defaults.ts'
import type { Account, AllocationTarget, Settings, Spending } from '../src/data/types.ts'

// Calendar months, pay day 25, transfer day 26. Net pay 3,000,000. Targets: living (no account, 500,000), subscriptions
// to 'subs' (no subscriptions: 0), a fixed one to 'rent' (800,000), a fixed one with no account (200,000), saving (the
// item 'box' gets 300,000), the remainder to 'spare'.
const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26 }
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
const T: AllocationTarget[] = [
  { id: 'tl', name: 'Living', kind: 'living' },
  { id: 'tsub', name: 'Subs', kind: 'subscriptions', accountId: 'subs' },
  { id: 'tf', name: 'Rent', kind: 'fixed', accountId: 'rent' },
  { id: 'tx', name: 'Loose', kind: 'fixed' },
  { id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'spare' },
  { id: 'ts', name: 'Saving', kind: 'saving' },
]
const ACCS = [
  acc('pay'),
  acc('subs'),
  acc('rent'),
  acc('box', { use: 'saving', amount: 300_000 }),
  acc('spare'),
  acc('stock', { use: 'invest' }),
]
const st = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S,
  phases: [
    {
      id: 'p',
      label: '',
      name: 'p',
      from: '2026-01',
      to: null,
      amounts: { tf: 800_000, tx: 200_000 },
    },
  ],
  targets: T,
  living: { food: 0, transit: 0, allowance: 0 },
  livingItems: [
    {
      id: 'li',
      name: 'Food',
      kind: '',
      payMethod: '',
      amount: 500_000,
      from: null,
      code: null,
      amounts: {},
    },
  ],
  subscriptions: [],
  planChanges: [],
  spendings: [],
  cards: [],
  accounts: ACCS,
  balances: [],
  ...over,
})

test("V-3: in = sent + spend + rest, and rest is the distribution's remainder", () => {
  const f = flowAt(st(), '2026-12')
  const d = monthMoney(st(), '2026-12').dist
  // sent = 500,000 + 800,000 + 200,000 + 300,000 = 1,800,000; rest = 1,200,000
  assert.deepEqual(f.totals, {
    in: 3_000_000,
    sent: 1_800_000,
    left: 1_200_000,
    spend: 0,
    rest: 1_200_000,
  })
  assert.equal(f.totals.rest, d.remainder)
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  // the ribbons out of the pay account carry what the targets get (the remainder's too, when not short)
  const out = f.links.filter((l) => l.from === 'pay').reduce((a, l) => a + l.amount, 0)
  assert.equal(out, f.totals.sent + f.totals.rest)
  // the ratio bar's parts are the same money
  const p = f.parts
  assert.equal(
    Object.values(p).reduce((a, x) => a + x, 0),
    f.totals.in,
  )
  // rc2-10 item 3 (by label): was { living: 500,000, spend: 0, saving: 1,300,000, invest: 0, rest: 1,200,000 } — the two
  // fixed targets (800,000 + 200,000) are 기타 now, the saving total alone 저축
  assert.deepEqual(p, {
    living: 500_000,
    subscriptions: 0,
    saving: 300_000,
    invest: 0,
    other: 1_000_000,
    spend: 0,
    rest: 1_200_000,
  })
})

test('a short month: the remainder is negative, its ribbon empty, the left over part 0', () => {
  const f = flowAt(st(), '2026-12', { pay: 1_000_000 })
  assert.equal(f.totals.rest, -800_000)
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  assert.equal(f.links.find((l) => l.to === 't:tr')!.amount, 0)
  assert.equal(f.parts.rest, 0)
})

test("the month's spendings paid from the subscription account are added on the subscriptions node (S-14)", () => {
  const sp: Spending = {
    id: 'sx',
    name: 'sx',
    category: '',
    bought: '2026-12-02',
    amount: 68_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'lump',
    payBy: 'subs',
    count: 1,
    fee: 0,
    interval: null,
    cancelled: false,
    rounds: [{ no: 1, date: '2026-12-02', amount: 68_000, state: 'left', edited: false }],
  }
  const f = flowAt(st({ spendings: [sp] }), '2026-12')
  const n = f.nodes.find((x) => x.targetId === 'tsub')!
  assert.equal(n.addedSpend, 68_000)
  assert.equal(
    n.amount,
    monthMoney(st({ spendings: [sp] }), '2026-12').dist.rows.find((r) => r.key === 'tsub')!.amount,
  )
  assert.equal(f.totals.spend, 0) // not off the left over: it is in the subscription transfer
})

// The month's bar (현황 · 자금 흐름, the user 2026-12-09): by what is left in each account — 저축 in the saving and
// investing accounts, 여유 in the others, a short account past 들어옴, 지출 the rest.
test('the month bar: 저축 is what is left in the saving and investing accounts, 여유 in the others, 지출 the rest of 들어옴', async () => {
  const { accountLeft, accountShort, whereParts } = await import('../src/money-flow.ts')
  const save = new Set(['ac:save', 'ac:invest'])
  const none = new Set<string>()
  const flow = {
    accounts: [
      // the pay account: its 여유 is 700,000, all of it sent on to the spare account
      { id: 'ac:pay', pay: true, left: 700_000, in: [], out: [] },
      { id: 'ac:living', pay: false, left: 0, in: [], out: [] },
      { id: 'ac:subs', pay: false, left: 100, in: [], out: [] },
      // the spare account got the 여유 and sent 500,000 of it on to the savings account
      { id: 'ac:spare', pay: false, left: 200_000, in: [], out: [] },
      { id: 'ac:save', pay: false, left: 900_000, in: [], out: [] },
      { id: 'ac:invest', pay: false, left: 400_000, in: [], out: [] },
    ],
    links: [
      { from: 'ac:pay', to: 'ac:spare', kind: 'rest', amount: 700_000 },
      { from: 'ac:spare', to: 'ac:save', kind: 'transfer', amount: 500_000 },
    ],
  }
  // the pay account's 남음 is what its 여유 leaves after the 여유 it sends on
  assert.equal(accountLeft(flow, flow.accounts[0]!), 0)
  const w = whereParts(flow, 3_000_000, save, none)
  // the 500,000 of 여유 moved to the savings account is 저축 now; the 100 left in the subscription account is 여유
  assert.deepEqual(w, {
    spend: 3_000_000 - 1_300_000 - 200_100,
    save: 1_300_000,
    rest: 200_100,
    short: 0,
  })
  assert.equal(w.spend + w.save + w.rest, 3_000_000)
  // a transfer back into the pay account (left out of its inSum and its left, the flow's `apart`): the account that sent
  // it loses it, the pay account keeps it, so it is never 지출 (design review 2026-12-09)
  const back = {
    ...flow,
    accounts: flow.accounts.map((a) =>
      a.id === 'ac:pay'
        ? { ...a, in: [{ amount: 50_000, apart: true }] }
        : a.id === 'ac:invest'
          ? { ...a, left: 350_000 }
          : a,
    ),
  }
  assert.deepEqual(whereParts(back, 3_000_000, save, none), {
    ...w,
    save: 1_250_000,
    rest: 250_100,
  })
  // a short month (review #88 I-2): the pay account 300,000 below zero is not netted against the 200,100 the others
  // hold; it is drawn past 들어옴, and 지출 is all that was paid out
  const short = {
    links: [],
    accounts: flow.accounts.map((a) => (a.pay ? { ...a, left: -300_000 } : a)),
  }
  const s = whereParts(short, 3_000_000, save, none)
  assert.deepEqual(s, {
    spend: 3_000_000 - 1_500_100 + 300_000,
    save: 1_300_000,
    rest: 200_100,
    short: 300_000,
  })
  assert.equal(s.spend + s.save + s.rest, 3_000_000 + s.short)
  // money a target keeps in the pay account (review #88 I-3): sent nowhere, so in the pay account's 남음, never 지출;
  // a saving target's is 저축, another target's 여유
  const kept = {
    links: [],
    accounts: [
      {
        id: 'ac:pay',
        pay: true,
        left: 100_000,
        in: [],
        out: [
          { amount: 300_000, kept: true, targetId: 't:save' },
          { amount: 200_000, kept: true, targetId: 't:fixed' },
          { amount: 400_000 },
        ],
      },
    ],
  }
  assert.equal(accountLeft(kept, kept.accounts[0]!), 600_000)
  assert.equal(accountShort(kept, kept.accounts[0]!), false)
  // short with money kept (review #88 R-1): 남음 stays what the account holds, and it reads as short
  const shortKept = { ...kept, accounts: [{ ...kept.accounts[0]!, left: -100_000 }] }
  assert.equal(accountLeft(shortKept, shortKept.accounts[0]!), 400_000)
  assert.equal(accountShort(shortKept, shortKept.accounts[0]!), true)
  assert.deepEqual(whereParts(kept, 1_000_000, none, new Set(['t:save'])), {
    spend: 400_000,
    save: 300_000,
    rest: 300_000,
    short: 0,
  })
})
