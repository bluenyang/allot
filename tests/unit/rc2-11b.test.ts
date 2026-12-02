// rc2-11b (review rc2-r6): the findings on W-18's numbers, with the reviewer's made-up data (rc2-r6-probe). No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Card, LivingItem, Phase, Settings, Subscription } from '../../src/data/types'
import { flowAt, monthMoney, projectAccount, type AccountState } from '../../src/lib/calc'
import { accountMonthIn } from '../../src/lib/accounts'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 10 }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS: Account[] = [acc('salary'), acc('subs'), acc('liv'), acc('rest')]
const TG: AllocationTarget[] = [
  { id: 't-liv', name: 'Living', kind: 'living', accountId: 'liv', amountMode: 'outgo' },
  { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
  { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest' },
]
const PH: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: {} }]
const FOOD = { id: 'food', name: 'Food', kind: 'food', payMethod: '', amount: 500_000, from: null, code: null, amounts: {} } as LivingItem
const sub = (id: string, day: string, over: Partial<Subscription> = {}): Subscription =>
  ({ id, name: `Sub ${id}`, plan: 'p', amount: 10_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: `2026-11-${day}`, verified: false, accountId: 'subs', ...over })
const xf = (id: string, from: string, to: string, amount: number, day = 27): AccountTransfer => ({ id, name: id, fromAccountId: from, toAccountId: to, amount, day, fromYm: '2026-01', stopYm: null, shift: 'none' })
const st = (over: Partial<AccountState> = {}): AccountState => ({
  settings: { ...S, payAccountId: 'salary' }, phases: PH, targets: TG, living: { food: 0, transit: 0, allowance: 0 },
  livingItems: [FOOD], monthAdjusts: [], subscriptions: [sub('a', '03'), sub('b', '05')], planChanges: [], spendings: [], cards: [], accounts: ACCS, balances: [], transfers: [], ...over,
})
const rest = (s: AccountState, ym = '2026-11') => monthMoney(s, ym).dist.remainder
const row = (s: AccountState, id: string, ym = '2026-11') => monthMoney(s, ym).dist.rows.find((r) => r.key === id)?.amount ?? 0
const endOf = (id: string, s: AccountState, months = 3) =>
  projectAccount(ACCS.find((a) => a.id === id)!, { ...s, balances: [{ id: 'b', accountId: id, date: '2026-10-31', amount: 1_000_000 }] }, new Set(), '2026-11', months)!.map((m) => m.end)

test('F-1: a transfer between two 나가는 만큼 accounts is funded once — what comes into an account pays that much of what leaves it', () => {
  // the reviewer's base: living 500,000, subscriptions 20,000, left over 2,480,000
  assert.equal(rest(st()), 2_480_000)
  assert.equal(row(st(), 't-subs'), 20_000)
  // liv → subs 30,000 (P2): the living target sends it (530,000); the subscriptions target's account gets it, so it pays
  // 20,000 of what leaves subs (never below 0) — was 20,000, and the left over 2,450,000
  const moved = st({ transfers: [xf('x-liv-subs', 'liv', 'subs', 30_000)] })
  assert.equal(row(moved, 't-liv'), 530_000)
  assert.equal(row(moved, 't-subs'), 0)
  assert.equal(rest(moved), 2_470_000)
  // the subs account: 30,000 in, 20,000 out — 10,000 a month stays, what the user's transfer sends beyond (was 30,000)
  assert.deepEqual(endOf('subs', moved), [1_010_000, 1_020_000, 1_030_000])
  // the box's parts add up to the amount: the transfer in is a part with a negative amount
  const parts = flowAt(moved, '2026-11').plan.byTarget['t-subs']!.items
  assert.deepEqual(parts.find((i) => i.kind === 'transferIn'), { kind: 'transferIn', id: 'x-liv-subs', name: 'x-liv-subs', amount: -20_000, date: '2026-11-27' })
  assert.equal(parts.reduce((a, i) => a + i.amount, 0), 0)
  // back and forth (P2b): nothing moves in net, so it costs the left over nothing and no balance grows (was 2,420,000,
  // and both accounts grew 30,000 a month)
  const both = st({ transfers: [xf('x1', 'liv', 'subs', 30_000), xf('x2', 'subs', 'liv', 30_000)] })
  assert.equal(rest(both), 2_480_000)
  assert.equal(row(both, 't-liv'), 500_000)
  assert.equal(row(both, 't-subs'), 20_000)
  assert.deepEqual(endOf('subs', both), endOf('subs', st()))
  assert.deepEqual(endOf('liv', both), endOf('liv', st()))
  // the pay account carried by the living target (P5): salary → subs 40,000 is sent once (was: left over −40,000 and the
  // subs account +40,000 a month)
  const onPay = TG.map((t) => (t.id === 't-liv' ? { ...t, accountId: 'salary' } : t))
  const p5 = st({ targets: onPay, transfers: [xf('x-out', 'salary', 'subs', 40_000)] })
  assert.equal(row(p5, 't-liv'), 540_000)
  assert.equal(row(p5, 't-subs'), 0)
  assert.equal(rest(p5), 2_480_000 - 40_000 + 20_000)
  // S-31 (rc2-13b, the user's "여유에서 뺌"): a transfer out of the pay account that no target sends is off the left over,
  // so it pays that much of what leaves the account it goes to — was: off nothing, paying nothing (t-subs 20,000, left
  // over 2,480,000)
  const loose = st({ transfers: [xf('x-pay', 'salary', 'subs', 40_000)] })
  assert.equal(row(loose, 't-subs'), 0)
  assert.equal(rest(loose), 2_480_000 + 20_000 - 40_000)
})

test('F-1: a transfer in that is more than an account\'s own outgo pays its card money too — off the left over no more, the projection agrees', () => {
  const cards: Card[] = [{ id: 'c', name: 'Card c', last4: '', accountId: 'subs', billingDay: 7 }]
  const lamp = {
    id: 'lamp', name: 'Lamp', category: '', bought: '2026-10-02', amount: 50_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump' as const, payBy: 'card' as const, count: 1, fee: 0,
    interval: null, cancelled: false, cardId: 'c', rounds: [{ no: 1, date: '2026-11-07', amount: 50_000, state: 'left' as const, edited: false }],
  }
  const base = st({ cards, spendings: [lamp] })
  const moved = st({ cards, spendings: [lamp], transfers: [xf('x-liv-subs', 'liv', 'subs', 30_000)] })
  // October's money pays the 11-07 bill: the subscriptions target sends 20,000 + the card's 50,000
  assert.equal(row(base, 't-subs', '2026-10'), 70_000)
  // 30,000 comes in: 20,000 off its own part, 10,000 off the card money (cover) — the left over keeps the whole 30,000 back
  const d = monthMoney(moved, '2026-10').dist
  assert.equal(d.rows.find((r) => r.key === 't-subs')!.amount, 40_000)
  assert.deepEqual(d.rows.find((r) => r.key === 't-subs')!.along, { base: 0, card: 40_000, cover: 10_000 })
  assert.equal(d.remainder, rest(base, '2026-10') - 30_000 + 30_000)
  // the subs account's money in: the target's 0 + the card money 40,000 + the transfer 30,000 = what leaves it (20,000 + 50,000)
  assert.equal(accountMonthIn(ACCS.find((a) => a.id === 'subs')!, moved, '2026-10'), 70_000)
  // and October's balance ends the same (the card money it does not get from the pay account came by the transfer)
  const oct = (s: AccountState) => projectAccount(ACCS.find((a) => a.id === 'subs')!, { ...s, balances: [{ id: 'b', accountId: 'subs', date: '2026-09-30', amount: 1_000_000 }] }, new Set(), '2026-10', 1)![0]!.end
  assert.equal(oct(moved), oct(base))
  // the flow's totals still add up
  const f = flowAt(moved, '2026-10')
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
})

test('F-2: a goal\'s 멈추기 stops only what a 고정 target sends; 나가는 만큼 keeps sending — the left over as on master', () => {
  // the reviewer's P6: the living account has a goal and is stopped from 2026-12 (any account with a goal could be, up to rc.1)
  const stopped = ACCS.map((a) => (a.id === 'liv' ? { ...a, goal: 1_000_000, stopFrom: '2026-12' } : a))
  const s = st({ accounts: stopped })
  assert.equal(rest(s, '2026-11'), 2_480_000)
  // was 2,980,000 with the living row 0 (the living items still spent, off nobody): master's 2,480,000 and 500,000
  assert.equal(rest(s, '2026-12'), 2_480_000)
  assert.equal(row(s, 't-liv', '2026-12'), 500_000)
  // a 고정 target of a stopped account stops, as on master (a fixed target), whatever its label
  const fixed = TG.map((t) => (t.id === 't-liv' ? { ...t, amountMode: 'amount' as const } : t))
  const ph = [{ ...PH[0]!, amounts: { 't-liv': 400_000 } }]
  assert.equal(row(st({ targets: fixed, phases: ph }), 't-liv', '2026-12'), 400_000)
  assert.equal(row(st({ targets: fixed, phases: ph, accounts: stopped }), 't-liv', '2026-12'), 0)
})

/** The ribbons out of each target on the map never add up to more than it gets. */
const noOverflow = (f: ReturnType<typeof flowAt>) => {
  for (const n of f.nodes.filter((x) => x.kind === 'target')) {
    const out = f.links.filter((l) => l.from === n.id).reduce((a, l) => a + l.amount, 0)
    assert.ok(out <= Math.max(0, n.amount), `${n.id}: ribbons ${out} > ${n.amount}`)
  }
}
const into = (f: ReturnType<typeof flowAt>, to: string) => f.links.filter((l) => l.to === to).map((l) => [l.from, l.amount])

test('F-4: the ribbons out of a target never carry more than its amount — the rest leaves the account\'s own balance', () => {
  // (a) the reviewer's P1: a transfer back to the pay account is not in the carrier's amount (rc2-10 item 12), so its
  // ribbon leaves the account itself (was: from the carrier, 70,000 out of a 20,000 card)
  const p1 = flowAt(st({ transfers: [xf('x-back', 'subs', 'salary', 50_000)] }), '2026-11')
  assert.equal(p1.nodes.find((n) => n.id === 't:t-subs')!.amount, 20_000)
  assert.deepEqual(into(p1, 'tr:x-back'), [['ac:subs', 50_000]])
  noOverflow(p1)
  // (b) the reviewer's P3: a yearly subscription on a card the subscriptions account pays — the target sends its twelfth
  // (10,000) a month; in the month of the charge the card's 120,000 comes 10,000 from the target and the rest from the
  // account's balance, where the twelfths gathered (was: 120,000 out of a 10,000 card)
  const cards: Card[] = [{ id: 'c', name: 'Card c', last4: '', accountId: 'subs', billingDay: 7 }]
  const yearly = sub('y', '03', { cycle: 'yearly', amount: 120_000, cardId: 'c', accountId: null, nextDate: '2026-10-03' })
  const p3 = flowAt(st({ cards, subscriptions: [yearly] }), '2026-10')
  const carrier = p3.nodes.find((n) => n.id === 't:t-subs')!.amount
  assert.equal(carrier, 10_000)
  assert.deepEqual(into(p3, 'cd:c'), [['t:t-subs', 10_000], ['ac:subs', 110_000]])
  assert.equal(p3.nodes.find((n) => n.id === 'cd:c')!.amount, 120_000) // the card is still the whole charge
  assert.equal(p3.nodes.find((n) => n.id === 'ac:subs')!.amount, 110_000)
  noOverflow(p3)
  // with F-1: what a transfer into the account pays leaves its balance too
  noOverflow(flowAt(st({ transfers: [xf('x-liv-subs', 'liv', 'subs', 30_000)] }), '2026-11'))
  // the totals do not change (a picture only)
  for (const f of [p1, p3]) assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  // nothing over: as before, every ribbon from the target and no account node
  const plain = flowAt(st({ transfers: [xf('x-save', 'subs', 'rest', 5_000)] }), '2026-11')
  assert.deepEqual(into(plain, 'tr:x-save'), [['t:t-subs', 5_000]])
  assert.equal(plain.nodes.some((n) => n.kind === 'account'), false)
})

// ---------- rc2-11c (follow-up review rc2-r6f) ----------
const ACCS2: Account[] = [...ACCS, acc('stock')]
// a split spending on card `cardId`: 100,000 on the 7th of every month, 2026-11 to 2027-04
const splitOn = (id: string, cardId: string) => ({
  id, name: id, category: '', bought: '2026-10-01', amount: 600_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'split' as const, payBy: 'card' as const, count: 6, fee: 0,
  interval: 'monthly' as const, cancelled: false, cardId,
  rounds: ['2026-11-07', '2026-12-07', '2027-01-07', '2027-02-07', '2027-03-07', '2027-04-07'].map((date, k) => ({ no: k + 1, date, amount: 100_000, state: 'left' as const, edited: false })),
})
const end2 = (id: string, s: AccountState, months = 4) =>
  projectAccount(ACCS2.find((a) => a.id === id)!, { ...s, balances: [{ id: 'b', accountId: id, date: '2026-10-31', amount: 1_000_000 }] }, new Set(), '2026-11', months)!.map((m) => m.end)

test('rc2-11c F-1: a transfer that pays all of what leaves an account (its row 0) still keeps its card money out of the pay account', () => {
  // the reviewer's P8: the subscriptions account pays a card with 100,000 a month and its subscriptions 20,000; liv → subs
  const sc: Card = { id: 'sc', name: 'Card sc', last4: '', accountId: 'subs', billingDay: 7 }
  const s = (amount: number) => st({ accounts: ACCS2, cards: [sc], spendings: [splitOn('sp', 'sc')], transfers: amount ? [xf('x-ls', 'liv', 'subs', amount)] : [] })
  const base = s(0)
  for (const amount of [110_000, 120_000]) {
    const x = s(amount)
    // the left over as with no transfer; 110,000 leaves a row of 10,000, 120,000 a row of 0 (no row)
    assert.equal(rest(x), rest(base), `${amount}`)
    assert.equal(row(x, 't-subs'), amount === 110_000 ? 10_000 : 0)
    // the pay and subscriptions accounts end where they do with no transfer (was at 120,000: the pay account −100,000 a
    // month, the subscriptions account +100,000 a month — the card money sent twice)
    assert.deepEqual(end2('salary', x), end2('salary', base), `salary ${amount}`)
    assert.deepEqual(end2('subs', x), end2('subs', base), `subs ${amount}`)
    // what comes into the subscriptions account this month: what leaves it, 120,000 (was 220,000 at 120,000)
    assert.equal(accountMonthIn(ACCS2.find((a) => a.id === 'subs')!, x, '2026-11'), 120_000)
  }
})

test('rc2-11c F-2: with a 나가는 만큼 target on the pay account, money back to it is sent once — the item-12 rule only when none carries it', () => {
  const onPay = TG.map((t) => (t.id === 't-liv' ? { ...t, accountId: 'salary' } : t))
  const base = st({ accounts: ACCS2, targets: onPay })
  assert.equal(rest(base), 2_480_000)
  // the reviewer's P9: subs → salary 50,000. The subscriptions target sends it (70,000), the living target on the pay
  // account gets 50,000 less (450,000); the left over stays 2,480,000 (was 2,530,000: left out on both sides) and the
  // subscriptions account does not drift (was −50,000 a month)
  const back = st({ accounts: ACCS2, targets: onPay, transfers: [xf('x-back', 'subs', 'salary', 50_000)] })
  assert.equal(row(back, 't-subs'), 70_000)
  assert.equal(row(back, 't-liv'), 450_000)
  assert.equal(rest(back), 2_480_000)
  assert.deepEqual(end2('subs', back), end2('subs', base))
  // P9b: salary ↔ subs 50,000 both ways — nothing moves in net, so nothing changes (was 2,500,000, the subscriptions
  // row gone and the account −20,000 a month)
  const both = st({ accounts: ACCS2, targets: onPay, transfers: [xf('x-out', 'salary', 'subs', 50_000), xf('x-back', 'subs', 'salary', 50_000)] })
  assert.equal(rest(both), 2_480_000)
  assert.equal(row(both, 't-subs'), 20_000)
  assert.equal(row(both, 't-liv'), 500_000)
  for (const id of ['salary', 'subs']) assert.deepEqual(end2(id, both), end2(id, base), id)
  // the map: the transfer back comes with the subscriptions target now, and no ribbon carries more than its target
  const f = flowAt(back, '2026-11')
  assert.deepEqual(f.links.filter((l) => l.to === 'tr:x-back').map((l) => [l.from, l.amount]), [['t:t-subs', 50_000]])
  // with no target on the pay account the item-12 rule stays: left out of the sender, from the account itself on the map
  const plain = st({ accounts: ACCS2, transfers: [xf('x-back', 'subs', 'salary', 50_000)] })
  assert.equal(row(plain, 't-subs'), 20_000)
  assert.equal(rest(plain), 2_480_000)
  assert.deepEqual(flowAt(plain, '2026-11').links.filter((l) => l.to === 'tr:x-back').map((l) => l.from), ['ac:subs'])
  // and a transfer out of a pay account no target carries pays what leaves the receiver's account (S-31, rc2-13b — it is
  // off the left over now; was 20,000: kept out of the receiver's amount)
  assert.equal(row(st({ accounts: ACCS2, transfers: [xf('x-ps', 'salary', 'subs', 40_000)] }), 't-subs'), 0)
})
