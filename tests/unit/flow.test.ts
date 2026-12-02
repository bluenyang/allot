// spec 019 S-11, S-14 (W-9, V-3): the money flow of a month (`flowAt`) — its nodes and ribbons are made from the
// distribution, the month's spendings and the regular transfers only, and its totals add up: in = sent + spend + rest,
// rest = distributionAt's remainder. Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Card, Settings, Spending } from '../../src/data/types'
import { flowAt, monthMoney, targetTone, type AccountState } from '../../src/lib/calc'

// Calendar months, pay day 25, transfer day 26. Net pay 3,000,000. Targets: living (no account, 500,000), subscriptions
// to 'subs' (no subscriptions: 0), a fixed one to 'rent' (800,000), a fixed one with no account (200,000), saving (the
// item 'box' gets 300,000), the remainder to 'spare'.
const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26 }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const T: AllocationTarget[] = [
  { id: 'tl', name: 'Living', kind: 'living' },
  { id: 'tsub', name: 'Subs', kind: 'subscriptions', accountId: 'subs' },
  { id: 'tf', name: 'Rent', kind: 'fixed', accountId: 'rent' },
  { id: 'tx', name: 'Loose', kind: 'fixed' },
  { id: 'tr', name: 'Rest', kind: 'remainder', accountId: 'spare' },
  { id: 'ts', name: 'Saving', kind: 'saving' },
]
const ACCS = [acc('pay'), acc('subs'), acc('rent'), acc('box', { group: 'saving', amount: 300_000 }), acc('spare'), acc('stock', { group: 'invest' })]
const st = (over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: [{ id: 'p', label: '', name: 'p', from: '2026-01', to: null, amounts: { tf: 800_000, tx: 200_000 } }], targets: T,
  living: { food: 0, transit: 0, allowance: 0 }, livingItems: [{ id: 'li', name: 'Food', kind: '', payMethod: '', amount: 500_000, from: null, code: null, amounts: {} }],
  subscriptions: [], planChanges: [], spendings: [], cards: [], accounts: ACCS, balances: [], ...over,
})
const xfer = (id: string, from: string, to: string, amount: number, day = 27, over: Partial<AccountTransfer> = {}): AccountTransfer =>
  ({ id, name: id, fromAccountId: from, toAccountId: to, amount, day, fromYm: '2026-01', stopYm: null, shift: 'none', ...over })

test('V-3: in = sent + spend + rest, and rest is the distribution\'s remainder', () => {
  const f = flowAt(st(), '2026-12')
  const d = monthMoney(st(), '2026-12').dist
  // sent = 500,000 + 800,000 + 200,000 + 300,000 = 1,800,000; rest = 1,200,000
  assert.deepEqual(f.totals, { in: 3_000_000, sent: 1_800_000, left: 1_200_000, spend: 0, rest: 1_200_000 })
  assert.equal(f.totals.rest, d.remainder)
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  // the ribbons out of the pay account carry what the targets get (the remainder's too, when not short)
  const out = f.links.filter((l) => l.from === 'pay').reduce((a, l) => a + l.amount, 0)
  assert.equal(out, f.totals.sent + f.totals.rest)
  // the ratio bar's parts are the same money
  const p = f.parts
  assert.equal(Object.values(p).reduce((a, x) => a + x, 0), f.totals.in)
  // rc2-10 item 3 (by label): was { living: 500,000, spend: 0, saving: 1,300,000, invest: 0, rest: 1,200,000 } — the two
  // fixed targets (800,000 + 200,000) are 기타 now, the saving total alone 저축
  assert.deepEqual(p, { living: 500_000, subscriptions: 0, saving: 300_000, invest: 0, other: 1_000_000, spend: 0, rest: 1_200_000 })
})

test('every target is a node of column 1, in the user\'s order with the remainder last; an unlinked one is marked', () => {
  const f = flowAt(st(), '2026-12')
  const col1 = f.nodes.filter((n) => n.col === 1)
  assert.deepEqual(col1.map((n) => n.targetId), ['tl', 'tsub', 'tf', 'tx', 'ts', 'tr'])
  // the subscriptions target gets nothing this month and is still there (reachable)
  assert.equal(col1.find((n) => n.targetId === 'tsub')!.amount, 0)
  // W-20 (spec 019 S-34): every target sends to an account — the fixed one with none is unlinked too (rc2-7b had made it
  // kept money: ['tl'])
  assert.deepEqual(col1.filter((n) => n.unlinked).map((n) => n.targetId), ['tl', 'tx'])
  assert.equal(col1.find((n) => n.targetId === 'tf')!.accountId, 'rent')
  assert.equal(col1.find((n) => n.targetId === 'tf')!.date, '2026-12-26')
  assert.equal(f.nodes[0]!.date, '2026-12-25')
})

test('a short month: the remainder is negative, its ribbon empty, the left over part 0', () => {
  const f = flowAt(st(), '2026-12', { pay: 1_000_000 })
  assert.equal(f.totals.rest, -800_000)
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  assert.equal(f.links.find((l) => l.to === 't:tr')!.amount, 0)
  assert.equal(f.parts.rest, 0)
})

test('column 2: the bills of a paying account after its target, and the month\'s regular transfers after the account they leave', () => {
  const cards: Card[] = [{ id: 'c', name: 'c', last4: '', accountId: 'rent', billingDay: 14 }]
  const sp: Spending = {
    id: 'bill', name: 'bill', category: '', bought: '2026-12-02', amount: 50_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'card', count: 1, fee: 0, interval: null,
    cancelled: false, cardId: 'c', rounds: [{ no: 1, date: '2027-01-14', amount: 50_000, state: 'left', edited: false }],
  }
  const transfers = [xfer('a', 'rent', 'box', 100_000), xfer('b', 'pay', 'stock', 70_000, 3), xfer('c', 'stock', 'rent', 10_000)]
  const s = st({ cards, spendings: [sp], transfers, settings: { ...S, payAccountId: 'pay' } })
  const f = flowAt(s, '2026-12')
  // the card bill of 01-14 counts in December (the pay before it is 12-25): off the left over; S-31 (rc2-13b): the transfer
  // of 70,000 out of the pay account is off the left over too, as money sent (보냄, rc2-13c), not spending
  assert.equal(f.totals.spend, 50_000)
  assert.equal(f.totals.payOut, 70_000)
  assert.equal(f.totals.sent, f.dist.rows.filter((r) => r.kind !== 'remainder').reduce((a, r) => a + r.amount, 0) + 70_000)
  assert.equal(f.parts.other - f.nodes.filter((n) => n.kind === 'target' && n.targetKind === 'fixed' && n.amount > 0).reduce((a, n) => a + n.amount, 0), 70_000)
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  const col2 = f.nodes.filter((n) => n.col === 2)
  // W-17 (spec 019 S-23): the card bill no target carries goes from the pay account (off the left over), so it is drawn
  // among the pay account's cards — was ['tr:b', 'po:rent', 'tr:a'] and ['t:tf', 'po:rent', …] (from the rent target)
  // W-18 (S-27): the bill is the card's own card ('cd:c', was 'po:rent'), on its bill date (01-14, next month), and the
  // cards beside one source go by date — the transfer of 12-03 first (was ['po:rent', 'tr:b', 'tr:a'])
  // rc2-11 item 3: the transfer out of 'stock' (no target sends it money) leaves the account itself, after the others —
  // was ['tr:b', 'cd:c', 'tr:a'] with 'tr:c' not drawn
  assert.deepEqual(col2.map((n) => n.id), ['tr:b', 'cd:c', 'tr:a', 'tr:c'])
  assert.equal(col2.find((n) => n.id === 'cd:c')!.date, '2027-01-14')
  assert.deepEqual(f.links.filter((l) => l.to.startsWith('cd:') || l.to.startsWith('tr:')).map((l) => [l.from, l.to, l.amount, l.tone]), [
    ['pay', 'tr:b', 70_000, 'invest'], ['pay', 'cd:c', 50_000, 'spend'], ['t:tf', 'tr:a', 100_000, 'saving'], ['ac:stock', 'tr:c', 10_000, 'out'],
  ])
  assert.deepEqual(f.nodes.filter((n) => n.kind === 'account').map((n) => [n.id, n.col, n.amount, n.tone]), [['ac:stock', 1, 10_000, 'bal']])
  // the month's list has all three, by date
  assert.deepEqual(f.transfers.map((x) => x.transfer.id), ['b', 'a', 'c'])
  assert.equal(f.payAccountId, 'pay')
})

test('the month\'s spendings paid from the subscription account are added on the subscriptions node (S-14)', () => {
  const sp: Spending = {
    id: 'sx', name: 'sx', category: '', bought: '2026-12-02', amount: 68_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'subs', count: 1, fee: 0, interval: null,
    cancelled: false, rounds: [{ no: 1, date: '2026-12-02', amount: 68_000, state: 'left', edited: false }],
  }
  const f = flowAt(st({ spendings: [sp] }), '2026-12')
  const n = f.nodes.find((x) => x.targetId === 'tsub')!
  assert.equal(n.addedSpend, 68_000)
  assert.equal(n.amount, monthMoney(st({ spendings: [sp] }), '2026-12').dist.rows.find((r) => r.key === 'tsub')!.amount)
  assert.equal(f.totals.spend, 0) // not off the left over: it is in the subscription transfer
})

test('a pay account that is gone names none; the tones follow the labels (rc2-10 item 3: a fixed target is 기타, whatever its account)', () => {
  assert.equal(flowAt(st({ settings: { ...S, payAccountId: 'gone' } }), '2026-12').payAccountId, null)
  assert.equal(targetTone({ kind: 'living' }, ACCS), 'living')
  assert.equal(targetTone({ kind: 'subscriptions' }, ACCS), 'spend')
  // was 'invest' (an investment account) and 'saving'
  assert.equal(targetTone({ kind: 'fixed', accountId: 'stock' }, ACCS), 'out')
  assert.equal(targetTone({ kind: 'fixed', accountId: 'rent' }, ACCS), 'out')
  assert.equal(targetTone({ kind: 'saving' }, ACCS), 'saving')
  assert.equal(targetTone({ kind: 'invest' }, ACCS), 'invest')
  assert.equal(targetTone({ kind: 'remainder' }, ACCS), 'rest')
})
