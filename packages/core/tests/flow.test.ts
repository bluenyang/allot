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

// The month's bar (현황 · 자금 흐름, the user 2026-12-08): 지출 = 빠짐 + what the accounts the pay account sends to pay
// out (up to what they got from it), 저축 = the rest of 보냄, 여유 = the remainder; the three add up to what came in.
test('the month bar: 지출 holds what a receiving account pays out, 저축 what stays, and they add up to 들어옴', async () => {
  const { whereParts } = await import('../src/money-flow.ts')
  const flow = {
    pay: 'ac:pay',
    accounts: [
      { id: 'ac:pay', pay: true, out: [] },
      // got 500,000 and pays out 450,000: 450,000 spent, 50,000 kept
      { id: 'ac:living', pay: false, out: [{ kind: 'outgo', amount: 450_000 }] },
      // got 100,000 and pays out 300,000: only what it got from the pay account counts
      { id: 'ac:subs', pay: false, out: [{ kind: 'outgo', amount: 300_000 }] },
      // got 300,000 and pays nothing out: all kept
      { id: 'ac:box', pay: false, out: [] },
      // the 여유 account: its money is 여유, not 보냄
      { id: 'ac:spare', pay: false, out: [{ kind: 'outgo', amount: 99_000 }] },
    ],
    links: [
      { from: 'ac:pay', to: 'ac:living', kind: 'target', amount: 500_000 },
      { from: 'ac:pay', to: 'ac:subs', kind: 'target', amount: 100_000 },
      { from: 'ac:pay', to: 'ac:box', kind: 'group', amount: 300_000 },
      { from: 'ac:pay', to: 'ac:spare', kind: 'rest', amount: 1_900_000 },
    ],
  }
  const fig = { send: 900_000, out: 200_000, rest: 1_900_000 }
  const w = whereParts(flow, fig)
  assert.deepEqual(w, {
    spend: 200_000 + 450_000 + 100_000,
    save: 900_000 - 550_000,
    rest: 1_900_000,
  })
  assert.equal(w.spend + w.save + w.rest, 3_000_000)
})
