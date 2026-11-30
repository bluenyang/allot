// spec 019 S-23 (W-17): what a target linked to an account also sends there, chosen per target — the account's card
// bills and refills, its regular transfers out. Made-up data shaped like the user's second screen check: a
// subscriptions account that takes the subscription transfer (₩180,000), pays a card (₩123,000 of card spending a
// month) and sends a regular transfer of ₩100,000 to a savings account. No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Balance, Card, Phase, Settings, Spending, Subscription } from '../../src/data/types'
import { alongCarriers, flowAt, monthMoney, projectAccount, type AccountState } from '../../src/lib/calc'
import { accountMonthIn } from '../../src/lib/accounts'
import { homeBar, homeFigures } from '../../src/lib/home'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 5_000_000, payDay: 25, transferDay: 26, billingDay: 14, payAccountId: 'salary', subRound: 10_000 }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS = [acc('salary'), acc('subs'), acc('hub'), acc('rent'), acc('save')]
// two subscriptions paid from the subscriptions account: 175,500 a month → the transfer rounds up to 180,000
const SUBS: Subscription[] = [
  { id: 's1', name: 'Video', plan: 'basic', amount: 95_500, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: '2026-11-03', verified: false, accountId: 'subs' },
  { id: 's2', name: 'Cloud', plan: 'basic', amount: 80_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'tool', path: 'direct', nextDate: '2026-11-09', verified: false, accountId: 'subs' },
]
const CARDS: Card[] = [{ id: 'c', name: 'Card', last4: '', accountId: 'subs', billingDay: 14 }]
// a card spending of 123,000 a month: billed on the 14th of the next month, which the month's pay pays (calendar basis)
const bill = (ym: string, next: string): Spending => ({
  id: `sp-${ym}`, name: `card ${ym}`, category: '', bought: `${ym}-05`, amount: 123_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'card', count: 1, fee: 0, interval: null,
  cancelled: false, cardId: 'c', rounds: [{ no: 1, date: `${next}-14`, amount: 123_000, state: 'left', edited: false }],
})
const SPEND = [bill('2026-11', '2026-12'), bill('2026-12', '2027-01'), bill('2027-01', '2027-02'), bill('2027-02', '2027-03')]
const XF: AccountTransfer[] = [{ id: 'x', name: 'To savings', fromAccountId: 'subs', toAccountId: 'save', amount: 100_000, day: 27, fromYm: '2026-01', stopYm: null, shift: 'none' }]
const PH: Phase[] = [{ id: 'p', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-rent': 700_000, 't-keep': 300_000 } }]
// the targets as saved up to rc.2: no keys for the new choices
const OLD: AllocationTarget[] = [
  { id: 't-live', name: 'Living', kind: 'living', accountId: 'hub' },
  { id: 't-subs', name: 'Subscriptions', kind: 'subscriptions', accountId: 'subs' },
  { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: 'rent' },
  { id: 't-keep', name: 'Keep', kind: 'fixed', accountId: 'salary' },
]
const BAL: Balance[] = ACCS.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-10-31', amount: 1_000_000 }) as Balance)
const st = (targets: AllocationTarget[], over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PH, targets, living: { food: 0, transit: 0, allowance: 0 },
  livingItems: [{ id: 'li', name: 'Food', kind: '', payMethod: '', amount: 600_000, from: null, code: null, amounts: {} }],
  subscriptions: SUBS, planChanges: [], spendings: SPEND, cards: CARDS, accounts: ACCS, balances: BAL, transfers: XF, ...over,
})
const choose = (over: Partial<AllocationTarget>, id = 't-subs') => OLD.map((t) => (t.id === id ? { ...t, ...over } : t))
const MONTHS = ['2026-11', '2026-12', '2027-01', '2027-02']
const proj = (s: AccountState, id: string) => projectAccount(ACCS.find((a) => a.id === id)!, s, new Set(), '2026-11', 4)!

test('nothing chosen: the old shape and migration 0056 (both false) give every number of today', () => {
  const old = st(OLD)
  const migrated = st(OLD.map((t) => ({ ...t, sendsCardBills: false, sendsTransfers: false })))
  for (const ym of MONTHS) {
    const [a, b] = [monthMoney(old, ym), monthMoney(migrated, ym)]
    assert.deepEqual(b.dist, a.dist, ym)
    assert.deepEqual(flowAt(migrated, ym).totals, flowAt(old, ym).totals, ym)
    assert.deepEqual(flowAt(migrated, ym).parts, flowAt(old, ym).parts, ym)
  }
  for (const a of ACCS) assert.deepEqual(proj(migrated, a.id), proj(old, a.id), a.id)
  // the numbers themselves: the subscription transfer 180,000; left over 5,000,000 − 600,000 − 180,000 − 700,000 − 300,000 − 123,000
  const d = monthMoney(old, '2026-12').dist
  assert.equal(d.rows.find((r) => r.key === 't-subs')!.amount, 180_000)
  assert.equal(d.remainder, 3_097_000)
  assert.equal('alongCard' in d, false)
  assert.equal(d.rows.some((r) => 'along' in r), false)
  assert.deepEqual(d.payouts, [{ accountId: 'subs', subscriptions: 180_000, card: 123_000, refill: 0, total: 303_000 }])
})

test('the map: the subscription charges and the card bill are two cards; with no carrier the card bill comes from the pay account', () => {
  const f = flowAt(st(OLD), '2026-12')
  const ps = f.nodes.find((n) => n.id === 'ps:subs')!
  const po = f.nodes.find((n) => n.id === 'po:subs')!
  assert.deepEqual([ps.kind, ps.part, ps.amount], ['payout', 'subs', 180_000])
  assert.deepEqual([po.kind, po.part, po.amount, po.carrier], ['payout', 'card', 123_000, undefined])
  assert.equal(f.links.find((l) => l.to === 'ps:subs')!.from, 't:t-subs')
  assert.equal(f.links.find((l) => l.to === 'po:subs')!.from, 'pay')
  // the subscriptions card sends what it gets; the totals add up
  assert.equal(f.nodes.find((n) => n.id === 't:t-subs')!.amount, 180_000)
  assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
  assert.equal(f.totals.spend, 123_000)
})

test('the card bill chosen: the target sends fee + card bill, the left over and every balance stay the same', () => {
  const old = st(OLD)
  const card = st(choose({ sendsCardBills: true }))
  for (const ym of MONTHS) {
    const [a, b] = [monthMoney(old, ym).dist, monthMoney(card, ym).dist]
    const row = b.rows.find((r) => r.key === 't-subs')!
    assert.equal(row.amount, 303_000, ym)
    assert.deepEqual(row.along, { base: 180_000, card: 123_000, transfers: 0 }, ym)
    assert.equal(b.remainder, a.remainder, ym)
    assert.equal(b.alongCard, 123_000, ym)
    assert.deepEqual(b.payouts, a.payouts, ym)
    const [fa, fb] = [flowAt(old, ym), flowAt(card, ym)]
    assert.equal(fb.totals.sent, fa.totals.sent + 123_000, ym)
    assert.equal(fb.totals.spend, fa.totals.spend - 123_000, ym)
    assert.equal(fb.totals.rest, fa.totals.rest, ym)
    assert.equal(fb.totals.in, fb.totals.sent + fb.totals.spend + fb.totals.rest, ym)
    assert.deepEqual(fb.parts, fa.parts, ym) // the bar: the card money is spending either way
  }
  // the card bill card now comes from the subscriptions target, which carries it
  const f = flowAt(card, '2026-12')
  assert.equal(f.links.find((l) => l.to === 'po:subs')!.from, 't:t-subs')
  assert.equal(f.nodes.find((n) => n.id === 'po:subs')!.carrier, 't-subs')
  assert.deepEqual(f.nodes.find((n) => n.id === 't:t-subs')!.along, { base: 180_000, card: 123_000, transfers: 0 })
  // the same money arrives on the same day: every account's projection and month column as before
  for (const a of ACCS) {
    assert.deepEqual(proj(card, a.id), proj(old, a.id), a.id)
    assert.equal(accountMonthIn(a, card, '2026-12'), accountMonthIn(a, old, '2026-12'), a.id)
  }
  // 현황: in = sent + out + rest, and the bar is the same
  const [ha, hb] = [monthMoney(old, '2026-12'), monthMoney(card, '2026-12')]
  const fig = homeFigures(hb)
  assert.equal(fig.in, fig.send + fig.out + fig.rest)
  assert.equal(fig.rest, homeFigures(ha).rest)
  assert.deepEqual(homeBar(hb, card.targets, ACCS), homeBar(ha, old.targets, ACCS))
})

test('the regular transfers chosen: the target sends fee + transfer, the left over is lower by it, the account keeps its balance', () => {
  const old = st(OLD)
  const xf = st(choose({ sendsTransfers: true }))
  for (const ym of MONTHS) {
    const [a, b] = [monthMoney(old, ym).dist, monthMoney(xf, ym).dist]
    assert.deepEqual(b.rows.find((r) => r.key === 't-subs')!.along, { base: 180_000, card: 0, transfers: 100_000 }, ym)
    assert.equal(b.rows.find((r) => r.key === 't-subs')!.amount, 280_000, ym)
    assert.equal(b.remainder, a.remainder - 100_000, ym)
    assert.equal('alongCard' in b, false, ym)
  }
  // the subscriptions account gets 100,000 more each month (what leaves it is now sent there); the pay account sends it
  const [sa, sb] = [proj(old, 'subs'), proj(xf, 'subs')]
  sb.forEach((m, i) => assert.equal(m.end, sa[i]!.end + 100_000 * (i + 1), m.ym))
  const [pa, pb] = [proj(old, 'salary'), proj(xf, 'salary')]
  pb.forEach((m, i) => assert.equal(m.end, pa[i]!.end - 100_000 * (i + 1), m.ym))
  assert.deepEqual(proj(xf, 'save'), proj(old, 'save'))
})

test('both chosen, then neither: fee + card bill + transfer; back to today\'s numbers', () => {
  const both = st(choose({ sendsCardBills: true, sendsTransfers: true }))
  const d = monthMoney(both, '2027-01').dist
  assert.equal(d.rows.find((r) => r.key === 't-subs')!.amount, 403_000)
  assert.equal(d.remainder, monthMoney(st(OLD), '2027-01').dist.remainder - 100_000)
  const off = st(choose({ sendsCardBills: false, sendsTransfers: false }))
  assert.deepEqual(monthMoney(off, '2027-01').dist, monthMoney(st(OLD), '2027-01').dist)
})

test('a living or fixed target can carry them too; one carrier per account, the first in the list', () => {
  // a fixed target to the subscriptions account in front of the subscriptions target: it carries the card bill
  const T: AllocationTarget[] = [{ id: 't-extra', name: 'Extra', kind: 'fixed', accountId: 'subs', sendsCardBills: true }, ...choose({ sendsCardBills: true })]
  const s = st(T, { phases: [{ ...PH[0]!, amounts: { ...PH[0]!.amounts, 't-extra': 50_000 } }] })
  const d = monthMoney(s, '2026-12').dist
  assert.deepEqual(d.rows.find((r) => r.key === 't-extra')!.along, { base: 50_000, card: 123_000, transfers: 0 })
  assert.deepEqual(d.rows.find((r) => r.key === 't-subs')!.along, { base: 180_000, card: 0, transfers: 0 })
  assert.equal(d.remainder, monthMoney(st(OLD), '2026-12').dist.remainder - 50_000) // the card bill only once
  assert.deepEqual(alongCarriers(T, ACCS).card, new Map([['subs', 't-extra']]))
  // a living target carries the transfers of its account
  const L = st(choose({ sendsTransfers: true }, 't-live'), { transfers: [...XF, { ...XF[0]!, id: 'y', fromAccountId: 'hub', amount: 40_000 }] })
  assert.deepEqual(monthMoney(L, '2026-12').dist.rows.find((r) => r.key === 't-live')!.along, { base: 600_000, card: 0, transfers: 40_000 })
  // the remainder, saving and invest targets carry nothing; a target with no account or a gone one neither
  assert.equal(alongCarriers([{ id: 'r', name: 'R', kind: 'remainder', accountId: 'subs', sendsCardBills: true }], ACCS).card.size, 0)
  assert.equal(alongCarriers([{ id: 'g', name: 'G', kind: 'fixed', accountId: 'gone', sendsCardBills: true }], ACCS).card.size, 0)
})

test('나가는 만큼 counts the transfers already: no target carries them again; a fixed target outside its months carries nothing', () => {
  const T: AllocationTarget[] = [...choose({ sendsTransfers: true }), { id: 't-out', name: 'Out', kind: 'fixed', accountId: 'subs', amountMode: 'outgo', sendsTransfers: true }]
  const d = monthMoney(st(T), '2026-12').dist
  assert.deepEqual(d.rows.find((r) => r.key === 't-subs')!.along, { base: 180_000, card: 0, transfers: 0 })
  // its own amount is what leaves the account (the transfer; the subscriptions come with the subscription transfer)
  assert.deepEqual(d.rows.find((r) => r.key === 't-out')!.along, { base: 100_000, card: 0, transfers: 0 })
  const stopped = st(OLD.map((t) => (t.id === 't-rent' ? { ...t, accountId: 'subs', sendsCardBills: true, stopYm: '2026-12' } : t)))
  const dd = monthMoney(stopped, '2026-12').dist
  assert.equal(dd.rows.find((r) => r.key === 't-rent'), undefined)
  assert.equal(dd.remainder, monthMoney(st(OLD), '2026-12').dist.remainder + 700_000)
})

test('the screen\'s changes: picking a part another target of the account has moves it in one set; the card bill\'s carrier is set in place', async () => {
  const { alongOps, cardCarrierOps } = await import('../../src/lib/send-change')
  const T: AllocationTarget[] = [...choose({ sendsCardBills: true }), { id: 't-x', name: 'X', kind: 'fixed', accountId: 'subs' }]
  // nobody else has it: saved alone
  assert.deepEqual(alongOps(T, { ...T[1]!, sendsTransfers: true }), [])
  // t-x takes the card bill: t-subs loses it, in the same set
  assert.deepEqual(alongOps(T, { ...T[4]!, sendsCardBills: true }), [
    { key: 'targets', action: 'update', id: 't-x', data: { name: 'X', kind: 'fixed', accountId: 'subs', sendsCardBills: true } },
    { key: 'targets', action: 'update', id: 't-subs', data: { name: 'Subscriptions', kind: 'subscriptions', accountId: 'subs', sendsCardBills: false } },
  ])
  // a new target too
  const fresh = { id: '', name: 'N', kind: 'living' as const, accountId: 'subs', sendsCardBills: true }
  assert.deepEqual(alongOps(T, fresh)[0], { key: 'targets', action: 'create', data: { name: 'N', kind: 'living', accountId: 'subs', sendsCardBills: true } })
  // the box: t-x carries it → two changes; none → only t-subs changes; t-subs again → nothing to save
  assert.deepEqual(cardCarrierOps(T, 'subs', 't-x').map((o) => [o.id, (o.data as AllocationTarget).sendsCardBills]), [['t-subs', false], ['t-x', true]])
  assert.deepEqual(cardCarrierOps(T, 'subs', null).map((o) => [o.id, (o.data as AllocationTarget).sendsCardBills]), [['t-subs', false]])
  assert.deepEqual(cardCarrierOps(T, 'subs', 't-subs'), [])
})

// review rc2-r5 F-1: the 조정 dialog works on the target's own amount; what it also sends is beside it, never added twice
test('F-1: 조정 opens on the own amount 300,000; saved unchanged nothing moves; 350,000 previews own 350,000 + 100,000', async () => {
  const { adjustPreview, adjustStart } = await import('../../src/lib/budget-page')
  const T: AllocationTarget[] = [{ id: 't-hub', name: 'Hub', kind: 'fixed', accountId: 'hub', sendsTransfers: true }, { id: 't-rest', name: 'Rest', kind: 'remainder' }]
  const XH: AccountTransfer[] = [{ ...XF[0]!, fromAccountId: 'hub' }]
  const s = st(T, { phases: [{ id: 'p', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-hub': 300_000 } }], transfers: XH, spendings: [], subscriptions: [] })
  const before = monthMoney(s, '2026-12').dist
  assert.equal(before.rows.find((r) => r.key === 't-hub')!.amount, 400_000)
  const start = adjustStart(s, '2026-12', T[0]!)
  assert.deepEqual(start, { base: 300_000, current: 300_000, total: false })
  // saved unchanged as 이번 달만: the same row and left over
  const saved = st(T, { ...s, monthAdjusts: [{ id: 'a', ym: '2026-12', targetId: 't-hub', amount: start.current }] })
  const after = monthMoney(saved, '2026-12').dist
  assert.equal(after.rows.find((r) => r.key === 't-hub')!.amount, 400_000)
  assert.equal(after.remainder, before.remainder)
  // "이 구간 끝까지" with the start value: the same too
  const ph = adjustPreview(s, '2026-12', 't-hub', start.current, 'phase')
  assert.deepEqual(ph, { base: 300_000, current: 300_000, before: before.remainder, after: before.remainder, value: 300_000, parts: 100_000 })
  // 350,000 typed: own 350,000, the 100,000 beside it; the left over 50,000 lower
  const pv = adjustPreview(s, '2026-12', 't-hub', 350_000, 'month')
  assert.deepEqual(pv, { base: 300_000, current: 300_000, before: before.remainder, after: before.remainder - 50_000, value: 350_000, parts: 100_000 })
})

// review rc2-r5 F-3: the carrier is picked per month, among the targets that send that month
test('F-3: a fixed carrier that stops hands the transfers to the next chooser; the hub stays funded every month', () => {
  const S5: Settings = { ...S, netPay: 5_000_000 }
  const A5 = [acc('salary'), acc('hub'), acc('save'), acc('other')]
  const X5: AccountTransfer[] = [{ id: 'x', name: 'To savings', fromAccountId: 'hub', toAccountId: 'save', amount: 100_000, day: 27, fromYm: '2026-01', stopYm: null, shift: 'none' }]
  const T: AllocationTarget[] = [
    { id: 't-hub', name: 'Hub', kind: 'fixed', accountId: 'hub', sendsTransfers: true, stopYm: '2027-01' },
    { id: 't-live', name: 'Living', kind: 'living', accountId: 'hub', sendsTransfers: true },
    { id: 't-rest', name: 'Rest', kind: 'remainder' },
  ]
  const s = st(T, { settings: S5, accounts: A5, transfers: X5, spendings: [], subscriptions: [], cards: [], phases: [{ id: 'p', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-hub': 300_000 } }],
    balances: [{ id: 'b', accountId: 'hub', date: '2026-10-31', amount: 1_000_000 } as Balance] })
  const row = (ym: string, id: string) => monthMoney(s, ym).dist.rows.find((r) => r.key === id)
  // 2026-12: the fixed target (first) carries it; from 2027-01 it does not send, and the living target does
  assert.deepEqual(row('2026-12', 't-hub')!.along, { base: 300_000, card: 0, transfers: 100_000 })
  assert.deepEqual(row('2026-12', 't-live')!.along, { base: 600_000, card: 0, transfers: 0 })
  assert.equal(monthMoney(s, '2026-12').dist.remainder, 4_000_000)
  for (const ym of ['2027-01', '2027-02']) {
    assert.equal(row(ym, 't-hub'), undefined, ym)
    assert.deepEqual(row(ym, 't-live')!.along, { base: 600_000, card: 0, transfers: 100_000 }, ym)
    assert.equal(monthMoney(s, ym).dist.remainder, 4_300_000, ym) // was 4,400,000: nobody carried the transfer
  }
  assert.deepEqual([...alongCarriers(T, A5, '2027-01').transfers], [['hub', 't-live']])
  assert.deepEqual([...alongCarriers(T, A5, '2026-12').transfers], [['hub', 't-hub']])
  // the hub gets what leaves it every month: after the stop it gains the living 600,000 (and the 100,000 that comes and
  // goes); without the fix it would gain only 500,000, the transfer unfunded
  const p = projectAccount(A5[1]!, s, new Set(), '2026-12', 3)!
  assert.deepEqual(p.map((m) => [m.ym, m.inflow, m.outflow]), [['2026-12', 1_000_000, 100_000], ['2027-01', 700_000, 100_000], ['2027-02', 700_000, 100_000]])
})

// review rc2-r5 F-2: 보내는 통장 바꾸기 of a target that also sends its account's card bills and transfers
test('F-2: moving a carrying target to a hub keeps the left over and every balance as they were, month by month', async () => {
  const { targetToTransfers } = await import('../../src/lib/send-change')
  const A6 = [acc('salary'), acc('home'), acc('hub'), acc('save'), acc('rest')]
  const C6: Card[] = [{ id: 'c', name: 'Card', last4: '', accountId: 'home', billingDay: 14 }]
  const X6: AccountTransfer[] = [
    { id: 'x', name: 'To savings', fromAccountId: 'home', toAccountId: 'save', amount: 100_000, day: 27, fromYm: '2026-01', stopYm: null, shift: 'none' },
    // a second transfer that starts later: the runs follow it
    { id: 'y', name: 'More', fromAccountId: 'home', toAccountId: 'save', amount: 20_000, day: 27, fromYm: '2027-02', stopYm: null, shift: 'none' },
  ]
  const T: AllocationTarget[] = [
    { id: 't-home', name: 'Home', kind: 'fixed', accountId: 'home', sendsTransfers: true, sendsCardBills: true },
    { id: 't-hub', name: 'Hub', kind: 'fixed', accountId: 'hub', amountMode: 'outgo' },
    { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest' },
  ]
  const P6: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: '2026-12', amounts: { 't-home': 300_000 } }, { id: 'p2', label: '', name: 'two', from: '2027-01', to: null, amounts: { 't-home': 250_000 } }]
  const card = (ym: string, next: string): Spending => ({ ...bill(ym, next), id: `h-${ym}`, cardId: 'c' })
  const before = st(T, {
    accounts: A6, cards: C6, transfers: X6, phases: P6, subscriptions: [], livingItems: [],
    spendings: [card('2026-11', '2026-12'), card('2026-12', '2027-01'), card('2027-01', '2027-02'), card('2027-02', '2027-03'), card('2027-03', '2027-04')],
    balances: A6.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-10-31', amount: 1_000_000 }) as Balance),
  })
  const plan = targetToTransfers(before, T[0]!, 'hub', '2026-12')
  // own 300,000 (phase one) then 250,000 (phase two), each with the 100,000 transfer, and from 2027-02 the 20,000 one too
  assert.deepEqual(plan.runs, [
    { fromYm: '2026-12', stopYm: '2027-01', amount: 400_000 },
    { fromYm: '2027-01', stopYm: '2027-02', amount: 350_000 },
    { fromYm: '2027-02', stopYm: null, amount: 370_000 },
  ])
  assert.equal(plan.carriedTransfers, 100_000)
  // apply the operations as the API does
  const after = structuredClone(before)
  for (const op of plan.ops) {
    const data = op.data as Record<string, unknown>
    if (op.key === 'transfers' && op.action === 'create') after.transfers!.push({ ...(data as object), id: `n${after.transfers!.length}` } as AccountTransfer)
    if (op.key === 'targets' && op.action === 'update') after.targets = after.targets.map((x) => (x.id === op.id ? { ...(data as object), id: x.id } as AllocationTarget : x))
  }
  assert.equal(after.targets.find((x) => x.id === 't-home')!.stopYm, '2026-12')
  for (const ym of ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03']) {
    assert.equal(monthMoney(after, ym).dist.remainder, monthMoney(before, ym).dist.remainder, ym)
    assert.equal(flowAt(after, ym).totals.rest, flowAt(before, ym).totals.rest, ym)
  }
  // every account's balance at each month's end as it was (the hub now takes the money in and sends it on, the same day)
  for (const a of A6) {
    const [pa, pb] = [projectAccount(a, before, new Set(), '2026-11', 5)!, projectAccount(a, after, new Set(), '2026-11', 5)!]
    assert.deepEqual(pb.map((m) => m.end), pa.map((m) => m.end), a.id)
    if (a.id !== 'hub') assert.deepEqual(pb, pa, a.id)
  }
  // a target that does not carry the transfers: its own amount only, as before
  assert.deepEqual(targetToTransfers(before, { ...T[0]!, sendsTransfers: false }, 'hub', '2026-12').runs, [
    { fromYm: '2026-12', stopYm: '2027-01', amount: 300_000 }, { fromYm: '2027-01', stopYm: null, amount: 250_000 },
  ])
})
