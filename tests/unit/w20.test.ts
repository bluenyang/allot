// spec 019 S-33…S-35 (W-20): the outgo cards in the month's money. A grouping, except that an item with no account of its
// own (a living item, a subscription with no way of paying said) leaves from its card's source: the money that came in
// (off the left over), the 나가는 만큼 target of that account, or nobody. Made-up data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Card, LivingItem, OutgoCard, Phase, Settings, Spending, Subscription } from '../../src/data/types'
import { flowAt, livingSplitAt, monthMoney, monthPlan, outgoCardsAt, outgoSourceOf, projectAccount, ctxOf, type AccountState } from '../../src/lib/calc'
import { overview, type Data } from '../../server/mcp/views'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 10, subRound: 1, payAccountId: 'salary' }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS: Account[] = [acc('salary'), acc('life'), acc('bills'), acc('card-pay'), acc('term')]
const PH: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-term': 300_000 } }]
const living = (id: string, amount: number): LivingItem => ({ id, name: id, kind: '', payMethod: '', amount, from: null, code: null, amounts: {} })
const sub = (id: string, amount: number, pay: Partial<Subscription> = {}): Subscription =>
  ({ id, name: id, plan: 'p', amount, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'tool', path: 'direct', nextDate: '2026-11-07', verified: false, ...pay }) as Subscription
const CARD: Card = { id: 'visa', name: 'Visa', last4: '', accountId: 'card-pay', billingDay: 14 }
const LAMP: Spending = {
  id: 'lamp', name: 'Lamp', category: '', bought: '2026-10-02', amount: 50_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'card', count: 1, fee: 0,
  interval: null, cancelled: false, cardId: 'visa', rounds: [{ no: 1, date: '2026-11-14', amount: 50_000, state: 'left', edited: false }],
} as Spending
const xf = (id: string, from: string, to: string, amount: number, day = 27): AccountTransfer => ({ id, name: id, fromAccountId: from, toAccountId: to, amount, day, fromYm: '2026-01', stopYm: null, shift: 'none' })
const TARGETS: AllocationTarget[] = [
  { id: 't-life', name: 'Life', kind: 'living', accountId: 'life', amountMode: 'outgo' },
  { id: 't-bills', name: 'Bills', kind: 'subscriptions', accountId: 'bills', amountMode: 'outgo' },
  { id: 't-term', name: 'Term', kind: 'fixed', accountId: 'term', amountMode: 'amount' },
]
const st = (outgoCards: OutgoCard[] = [], over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PH, targets: TARGETS, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [living('food', 400_000), living('rent', 600_000)], monthAdjusts: [],
  subscriptions: [sub('music', 11_000, { accountId: 'bills' }), sub('news', 7_000), sub('video', 13_000, { cardId: 'visa' })], planChanges: [], spendings: [LAMP], cards: [CARD],
  accounts: ACCS, transfers: [xf('x-term', 'card-pay', 'term', 50_000)], balances: ACCS.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-09-30', amount: 1_000_000 })), outgoCards, ...over,
})
const card = (id: string, kind: OutgoCard['kind'], src: Partial<OutgoCard>, items: OutgoCard['items'] = []): OutgoCard => ({ id, kind, name: id, items, ...src })
const row = (s: AccountState, id: string, ym = '2026-11') => monthMoney(s, ym).dist.rows.find((r) => r.key === id)?.amount ?? 0
const rest = (s: AccountState, ym = '2026-11') => monthMoney(s, ym).dist.remainder
const balances = (s: AccountState) => ACCS.map((a) => [a.id, projectAccount(a, s, new Set(), '2026-11', 3)!.map((p) => p.end)])

test('S-35: an item in a card of the account its target already carries changes nothing', () => {
  const none = st()
  const grouped = st([card('oc-life', 'regular', { sourceAccountId: 'life' }, [{ type: 'living', id: 'food' }, { type: 'living', id: 'rent' }]),
    card('oc-bills', 'regular', { sourceAccountId: 'bills' }, [{ type: 'subscription', id: 'music' }, { type: 'subscription', id: 'news' }]),
    card('oc-visa', 'general', { sourceAccountId: 'card-pay' }, [{ type: 'card', id: 'visa' }, { type: 'spending', id: 'lamp' }])])
  for (const ym of ['2026-10', '2026-11', '2026-12']) {
    assert.deepEqual(monthMoney(grouped, ym).dist, monthMoney(none, ym).dist, ym)
  }
  assert.deepEqual(balances(grouped), balances(none))
})

test('S-35: a living item in a card of the pay account (or of an income card) leaves the money that came in: off the left over, not the living target', () => {
  const none = st()
  for (const src of [{ sourceAccountId: 'salary' }, { sourceIncome: 'salary' }]) {
    const s = st([card('oc-pay', 'regular', src, [{ type: 'living', id: 'rent' }])])
    assert.equal(outgoSourceOf(s, 'living', 'rent'), 'salary')
    assert.equal(row(s, 't-life'), row(none, 't-life') - 600_000)
    assert.equal(rest(s), rest(none), 'the left over is the same: the item is off it either way')
    const m = monthMoney(s, '2026-11')
    assert.equal(m.dist.payOut, 600_000)
    assert.equal(m.dist.payOutLiving, 600_000)
    // the bar: in the living colour, not 지출; in = sent + spend + rest still holds
    const f = flowAt(s, '2026-11')
    assert.equal(f.parts.living - flowAt(none, '2026-11').parts.living, 0, 'the living part moves from the target to the pay account: same total')
    assert.equal(f.totals.in, f.totals.sent + f.totals.spend + f.totals.rest)
    assert.deepEqual(monthPlan(s, '2026-11', ctxOf(s)).payOut.items.map((i) => [i.kind, i.id, i.amount]), [['living', 'rent', 600_000]])
  }
  // no pay account named: an income card's items leave the unnamed pay account, off the left over the same way
  const noPay = (o: OutgoCard[]) => st(o, { settings: { ...S, payAccountId: null } })
  const s = noPay([card('oc-in', 'regular', { sourceIncome: 'salary' }, [{ type: 'living', id: 'rent' }])])
  assert.equal(outgoSourceOf(s, 'living', 'rent'), '')
  assert.equal(rest(s), rest(noPay([])))
  assert.equal(row(s, 't-life'), row(noPay([]), 't-life') - 600_000)
})

test('S-35: an item in a card of an account another 나가는 만큼 target carries goes with that target; of an account nobody carries, with nobody', () => {
  const none = st()
  const toBills = st([card('oc-b', 'regular', { sourceAccountId: 'bills' }, [{ type: 'living', id: 'food' }])])
  assert.equal(row(toBills, 't-bills'), row(none, 't-bills') + 400_000)
  assert.equal(row(toBills, 't-life'), row(none, 't-life') - 400_000)
  assert.equal(rest(toBills), rest(none))
  const toTerm = st([card('oc-t', 'regular', { sourceAccountId: 'term' }, [{ type: 'living', id: 'food' }])])
  assert.equal(row(toTerm, 't-life'), row(none, 't-life') - 400_000)
  assert.equal(rest(toTerm), rest(none) + 400_000, 'nobody sends it: it leaves the account\'s own money')
})

test('S-35: a subscription with no way of paying follows its card; one with its own account is only grouped', () => {
  const none = st()
  // 'news' (no way of paying said) goes with the subscriptions target as before; in a card of the pay account it is off the left over at its charge
  const s = st([card('oc-pay', 'regular', { sourceAccountId: 'salary' }, [{ type: 'subscription', id: 'news' }])])
  assert.equal(row(s, 't-bills'), row(none, 't-bills') - 7_000)
  assert.equal(monthMoney(s, '2026-11').dist.payOut, 7_000)
  assert.equal(rest(s), rest(none))
  // 'music' paid from bills stays with bills' target wherever its card hangs
  const g = st([card('oc-pay', 'regular', { sourceAccountId: 'salary' }, [{ type: 'subscription', id: 'music' }])])
  assert.deepEqual(monthMoney(g, '2026-11').dist, monthMoney(none, '2026-11').dist)
})

test('S-35: a card\'s month — items as charged, a credit card\'s bill, a deposit card what goes into its account', () => {
  const s = st([
    card('oc-r', 'regular', { sourceAccountId: 'bills' }, [{ type: 'subscription', id: 'music' }, { type: 'living', id: 'food' }]),
    card('oc-g', 'general', { sourceAccountId: 'card-pay' }, [{ type: 'card', id: 'visa' }]),
    card('oc-d', 'deposit', { sourceAccountId: 'salary', depositAccountId: 'term' }),
  ])
  const m = monthMoney(s, '2026-11')
  const ctx = ctxOf(s)
  const cards = outgoCardsAt(s, '2026-11', ctx, { plan: monthPlan(s, '2026-11', ctx), spend: m.spend, dist: m.dist })
  const of = (id: string) => cards.find((c) => c.card.id === id)!
  assert.equal(of('oc-r').amount, 11_000 + 400_000)
  assert.deepEqual(of('oc-r').parts.map((p) => [p.type, p.date]), [['subscription', '2026-11-07'], ['living', '2026-11-26']])
  // the Visa bill November's money pays (pay day 25): the one of 12-14 (`roundYm`; the 11-14 bill with the lamp is October's)
  const visa = of('oc-g').parts[0]!
  const bill = monthPlan(s, '2026-11', ctx).cards.find((b) => b.cardId === 'visa')!
  assert.equal(visa.type, 'card')
  assert.equal(visa.date, '2026-12-14')
  assert.equal(of('oc-g').amount, bill.subs + bill.spend + bill.refill)
  assert.equal(bill.spend, 0)
  assert.ok(bill.subs >= 13_000)
  const oct = outgoCardsAt(s, '2026-10', ctx, { plan: monthPlan(s, '2026-10', ctx), spend: monthMoney(s, '2026-10').spend, dist: monthMoney(s, '2026-10').dist })
  assert.equal(oct.find((c) => c.card.id === 'oc-g')!.parts[0]!.date, '2026-11-14')
  assert.ok(oct.find((c) => c.card.id === 'oc-g')!.amount >= 50_000)
  // the deposit card: the fixed target's 300,000 and the regular transfer of 50,000 into term
  assert.equal(of('oc-d').amount, 350_000)
  assert.deepEqual(of('oc-d').parts.map((p) => [p.type, p.amount]).sort(), [['target', 300_000], ['transfer', 50_000]])
  assert.equal(of('oc-d').source, 'salary')
})

test('S-37: a Savings item account also gets what a target linked to it sends (balance, the month column, a goal)', async () => {
  const { accountMonthIn } = await import('../../src/lib/accounts')
  const { accountSendIn } = await import('../../src/lib/goals')
  const saveAcc = acc('em', { group: 'saving', amount: 100_000 })
  const bal = [...ACCS, saveAcc].map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-09-30', amount: 1_000_000 }))
  const base = st([], { accounts: [...ACCS, saveAcc], balances: bal })
  const linked = st([], { accounts: [...ACCS, saveAcc], balances: bal, targets: [...TARGETS, { id: 't-em', name: 'Em', kind: 'fixed', accountId: 'em', amountMode: 'amount' }], phases: [{ ...PH[0]!, amounts: { ...PH[0]!.amounts, 't-em': 200_000 } }] })
  // no saving target: the item gets nothing of its own; the 고정 target's 200,000 comes in
  const end = (s: AccountState) => projectAccount(saveAcc, s, new Set(), '2026-11', 1)![0]!.inflow
  assert.equal(end(base), 0)
  assert.equal(end(linked), 200_000)
  assert.equal(accountMonthIn(saveAcc, linked, '2026-11'), 200_000)
  assert.equal(accountSendIn(saveAcc, linked, '2026-11'), 200_000)
})

// ---- migration 0062 (S-37): the data before W-20 and the same data moved, by hand as the migration moves it ----
test('S-37, migration 0062: the left over and every balance are the same for three months after the move', () => {
  const accounts: Account[] = [acc('salary'), acc('life'), acc('bills'), acc('card-pay'),
    acc('em', { group: 'saving', kind: 'parking', amount: 200_000 }), acc('term', { group: 'saving', kind: 'fixed', term: '12개월', from: '2026-01', amount: 300_000 }),
    acc('isa', { group: 'invest', ratio: 0.6 }), acc('stock', { group: 'invest', ratio: 0.4 })]
  const settings: Settings = { ...S, subRound: 10_000, savingSplit: 'amount', investSplit: 'ratio' }
  const subs = [sub('music', 11_000, { accountId: 'bills' }), sub('news', 7_000), sub('video', 13_000, { cardId: 'visa' })]
  const before = st([], {
    settings, accounts, subscriptions: subs, livingItems: [living('food', 300_000)],
    targets: [
      { id: 't-life', name: 'Life', kind: 'living', accountId: 'life', amountMode: 'outgo' },
      { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'bills', amountMode: 'outgo' },
      { id: 't-rent', name: 'Rent', kind: 'fixed', accountId: null, amountMode: 'amount' },
      { id: 't-save', name: 'Saving', kind: 'saving', accountId: null },
      { id: 't-inv', name: 'Invest', kind: 'invest', accountId: null },
    ],
    phases: [{ id: 'p1', label: '', name: 'one', from: '2020-01', to: null, amounts: { 't-rent': 500_000, 't-inv': 500_000 } }],
    monthAdjusts: [{ id: 'm1', ym: '2026-12', targetId: 't-save', amount: 600_000 }],
    transfers: [xf('x-term', 'card-pay', 'term', 50_000)],
    balances: accounts.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-10-31', amount: 1_000_000 })),
  })
  const after: AccountState = {
    ...before,
    livingItems: [living('food', 300_000), { ...living('rent', 0), amounts: { p1: 500_000 } }],
    targets: [
      before.targets[0]!, before.targets[1]!,
      // rc2-15b (S-25): 저축 / 투자 targets per item account, each sending its item; the ratio total on the first
      { id: 'n-em', name: 'em', kind: 'saving', accountId: 'em', amountMode: 'amount' },
      { id: 'n-term', name: 'term', kind: 'saving', accountId: 'term', amountMode: 'amount' },
      { id: 'n-isa', name: 'isa', kind: 'invest', accountId: 'isa', amountMode: 'amount' },
      { id: 'n-stock', name: 'stock', kind: 'invest', accountId: 'stock', amountMode: 'amount' },
    ],
    phases: [{ id: 'p1', label: '', name: 'one', from: '2020-01', to: null, amounts: { 'n-isa': 500_000 } }],
    monthAdjusts: [{ id: 'a1', ym: '2026-12', targetId: 'n-em', amount: 240_000 }, { id: 'a2', ym: '2026-12', targetId: 'n-term', amount: 360_000 },
      { id: 'a3', ym: '2026-12', targetId: 'n-isa', amount: 0 }, { id: 'a4', ym: '2026-12', targetId: 'n-stock', amount: 0 }].filter((x) => x.targetId === 'n-em' || x.targetId === 'n-term'),
    outgoCards: [
      card('oc-pay', 'regular', { sourceAccountId: 'salary' }, [{ type: 'living', id: 'rent' }]),
      card('oc-life', 'regular', { sourceAccountId: 'life' }, [{ type: 'living', id: 'food' }]),
      card('oc-bills', 'regular', { sourceAccountId: 'bills' }, [{ type: 'subscription', id: 'music' }, { type: 'subscription', id: 'news' }]),
      card('oc-visa', 'general', { sourceAccountId: 'card-pay' }, [{ type: 'card', id: 'visa' }]),
      card('oc-term', 'deposit', { sourceAccountId: 'salary', depositAccountId: 'term' }),
    ],
  }
  const nums = (s: AccountState) => ({
    rest: ['2026-11', '2026-12', '2027-01'].map((ym) => monthMoney(s, ym).dist.remainder),
    balances: accounts.map((a) => [a.id, projectAccount(a, s, new Set(), '2026-11', 3)!.map((p) => [p.inflow, p.outflow, p.end])]),
  })
  assert.deepEqual(nums(after), nums(before))
  // what changes is where it shows: the old 남김 is spending of the pay account now, the totals are each item's own target
  const b = monthMoney(before, '2026-11').dist
  const a = monthMoney(after, '2026-11').dist
  assert.equal(a.payOutLiving, 500_000)
  assert.equal(b.rows.find((r) => r.key === 't-save')?.amount, a.rows.filter((r) => r.key === 'n-em' || r.key === 'n-term').reduce((x, r) => x + r.amount, 0))
})

// ---- the map (S-32…S-36) ----
test('S-32…S-36: the map — income cards in column 0 feeding the allotment cards (the pay card among them), targets summed by account, outgo cards right of their source, a deposit account only as its card', () => {
  const s = st([
    card('oc-bills', 'regular', { sourceAccountId: 'bills' }, [{ type: 'subscription', id: 'music' }]),
    card('oc-term', 'deposit', { sourceAccountId: 'salary', depositAccountId: 'term' }),
    card('oc-side', 'regular', { sourceIncome: 'side' }, [{ type: 'subscription', id: 'news' }]),
  ], {
    incomes: [{ id: 'side', name: 'Side', cycle: 'monthly', day: 10, amount: 400_000, accountId: null }],
    targets: [...TARGETS, { id: 't-term2', name: 'Term 2', kind: 'fixed', accountId: 'term', amountMode: 'amount' },
      { id: 't-life2', name: 'Life 2', kind: 'fixed', accountId: 'life', amountMode: 'amount' }],
    phases: [{ ...PH[0]!, amounts: { ...PH[0]!.amounts, 't-life2': 100_000, 't-term2': 50_000 } }],
  })
  const f = flowAt(s, '2026-11')
  const m = f.map
  const at = (id: string) => m.cards.find((c) => c.id === id)
  assert.equal(at('in:salary')?.col, 0)
  assert.equal(at('in:side')?.col, 0)
  // rc2-15b: no hub — the pay card is an allotment card of column 1, fed by the incomes in proportion to them with
  // what stays in it (what came in less what the targets send to the other cards)
  assert.equal(at('pay')?.col, 1)
  const into = (id: string) => m.links.filter((l) => l.to === id)
  const sentElsewhere = m.links.filter((l) => l.from.startsWith('in:') && l.to !== 'pay' && !l.to.startsWith('oc:')).reduce((a, l) => a + l.amount, 0)
  // rc2-15c (review rc2-r10 F-2): the outgo card on the side income is drawn from it only — not in the pay card, and that
  // income feeds the allotment cards with what it has left (was: 3,400,000 − sent elsewhere, shares 400,000 / 3,400,000)
  const sideOut = at('oc:oc-side')!.amount
  assert.ok(sideOut > 0)
  assert.ok(Math.abs(at('pay')!.amount - (3_400_000 - sideOut - sentElsewhere)) < 1e-6)
  assert.deepEqual(into('pay').map((l) => l.from).sort(), ['in:salary', 'in:side'])
  assert.ok(Math.abs(into('pay').reduce((a, l) => a + l.amount, 0) - at('pay')!.amount) < 1e-6)
  const share = into('pay').find((l) => l.from === 'in:side')!.amount / at('pay')!.amount
  assert.ok(Math.abs(share - (400_000 - sideOut) / (3_400_000 - sideOut)) < 1e-9, 'each income feeds in proportion to what it has left')
  // two targets to the living account: one card, their amounts summed, both named in it
  const life = at('ac:life')!
  assert.deepEqual(life.targetIds, ['t-life', 't-life2'])
  assert.equal(life.amount, monthMoney(s, '2026-11').dist.rows.filter((r) => r.key === 't-life' || r.key === 't-life2').reduce((a, r) => a + r.amount, 0))
  assert.equal(life.col, 1)
  assert.ok(Math.abs(into('ac:life').reduce((a, l) => a + l.amount, 0) - life.amount) < 1e-6)
  assert.ok(!m.links.some((l) => l.from === 'pay' && l.to === 'ac:life'), 'no ribbon from the pay card to an allotment card')
  // an outgo card is one column right of the card it hangs off (an account, an income card)
  assert.equal(at('oc:oc-bills')?.col, (at('ac:bills')?.col ?? 0) + 1)
  assert.equal(at('oc:oc-side')?.col, 1)
  assert.ok(m.links.some((l) => l.from === 'in:side' && l.to === 'oc:oc-side'))
  // the term account is only its deposit card (S-36): the target's 300,000 + 50,000 and the transfer of 50,000
  assert.equal(at('ac:term'), undefined)
  assert.equal(at('oc:oc-term')?.amount, 400_000)
  assert.ok(m.links.some((l) => l.from === 'pay' && l.to === 'oc:oc-term'))
  // nothing is 남김: no card is kept, and every target with money is drawn in an account card or its own dashed card
  assert.ok(!m.cards.some((c) => c.kept))
})

// ---- 저축 / 투자 targets per account (spec 019 S-25, rc2-15b: they follow their items) ----
test('S-25 (rc2-15b): a 저축 target on an item account sends that item; changing the item\'s amount changes the split and the left over', async () => {
  const { groupAt } = await import('../../src/lib/calc')
  const accounts = [...ACCS, acc('em', { group: 'saving', amount: 200_000 }), acc('trip', { group: 'saving', amount: 100_000 }), acc('new', { group: 'saving', amount: 50_000 })]
  const per: AllocationTarget[] = [...TARGETS,
    { id: 's-em', name: 'em', kind: 'saving', accountId: 'em' },
    { id: 's-trip', name: 'trip', kind: 'saving', accountId: 'trip' }]
  const s = st([], { accounts, targets: per, settings: { ...S, savingSplit: 'amount' } })
  const g = groupAt('saving', accounts, s.phases, per, s.settings, '2026-11')
  // the item no target of its own covers ('new') goes with the menu's first target
  assert.deepEqual(g.byTarget, { 's-em': 250_000, 's-trip': 100_000 })
  assert.equal(row(s, 's-em'), 250_000)
  assert.equal(row(s, 's-trip'), 100_000)
  // one target alone (as up to W-20): every item
  const one = st([], { accounts, targets: [...TARGETS, { id: 's-all', name: 'all', kind: 'saving', accountId: 'em' }], settings: { ...S, savingSplit: 'amount' } })
  assert.equal(row(one, 's-all'), 350_000)
  assert.equal(rest(one), rest(s))
  // the item's amount changes in the 저축 menu: the target and the left over follow
  const more = st([], { accounts: accounts.map((a) => (a.id === 'trip' ? { ...a, amount: 160_000 } : a)), targets: per, settings: { ...S, savingSplit: 'amount' } })
  assert.equal(row(more, 's-trip'), 160_000)
  assert.equal(rest(more), rest(s) - 60_000)
  // a month adjustment of one target replaces only the items it covers
  const adj = st([], { accounts, targets: per, settings: { ...S, savingSplit: 'amount' }, monthAdjusts: [{ id: 'a', ym: '2026-11', targetId: 's-trip', amount: 30_000 }] })
  assert.equal(row(adj, 's-trip'), 30_000)
  assert.equal(row(adj, 's-em'), 250_000)
  // the balance: each item's account gets its own amount once (not twice through the target and the item)
  const bal = [...accounts].map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-09-30', amount: 1_000_000 }))
  const sb = st([], { accounts, targets: per, settings: { ...S, savingSplit: 'amount' }, balances: bal })
  assert.equal(projectAccount(accounts.find((a) => a.id === 'trip')!, sb, new Set(), '2026-11', 1)![0]!.inflow, 100_000)
})

test('S-34 (rc2-15b), migration 0064: a 여유 전부 target with no account is the left over staying in the pay account — without it every number is the same', () => {
  const rest0: AllocationTarget = { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: null }
  const withRest = st([], { targets: [...TARGETS, rest0] })
  const without = st([], { targets: TARGETS })
  for (const ym of ['2026-11', '2026-12', '2027-01']) assert.equal(monthMoney(withRest, ym).dist.remainder, monthMoney(without, ym).dist.remainder)
  assert.deepEqual(balances(withRest), balances(without))
})

test('S-34 (rc2-15c, review rc2-r10 F-1), migration 0064: the 여유 나누기 split is the user\'s setting — its amounts and the unallocated figure are the same with the released 여유 전부 target with no account and without it', () => {
  const rest0: AllocationTarget = { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: null }
  const split = [{ id: 'r1', name: 'Fund A', code: 'A', ratio: 0.6 }, { id: 'r2', name: 'Fund B', code: 'B', ratio: 0.4 }]
  const data = (s: AccountState) => ({ ...s, events: [], checks: [], debts: [], holidaySets: [], schedules: [], remainderSplit: split }) as unknown as Data
  const before = st([], { targets: [...TARGETS, rest0] }) // the released shape: 0064 deletes rest0
  const after = st([], { targets: TARGETS })
  for (const ym of ['2026-11', '2026-12', '2027-01']) {
    const a = overview(data(before), ym)
    const b = overview(data(after), ym)
    assert.ok(a.remainderSplit.length === 2 && a.remainderSplit.some((x) => x.amountKrw > 0), `${ym}: the split has amounts`)
    assert.deepEqual(b.remainderSplit, a.remainderSplit, `${ym}: the split's amounts`)
    assert.equal(b.distribution.unallocatedKrw, a.distribution.unallocatedKrw, `${ym}: unallocated`)
    assert.equal(b.leftOverKrw, a.leftOverKrw, `${ym}: the left over`)
  }
  // with no split rows, the left over with no target stays in the pay account: unallocated is the left over
  const none = overview({ ...data(after), remainderSplit: [] } as Data, '2026-11')
  assert.equal(none.distribution.unallocatedKrw, none.leftOverKrw)
})

test('S-32/S-35 (rc2-15c, review rc2-r10 F-2): an outgo card on an income card is drawn once — from that income card, not also inside the pay card; every income card sends out what came in', () => {
  // the reviewer's example: the rent (550,000) in a regular card on the salary's income card, beside a side income
  const over = (outgoCards: OutgoCard[]) => st(outgoCards, {
    livingItems: [living('food', 400_000), living('rent', 550_000)],
    incomes: [{ id: 'side', name: 'Side', cycle: 'monthly', day: 10, amount: 400_000, accountId: null }],
  })
  const rent = (src: Partial<OutgoCard>) => [card('oc-rent', 'regular', src, [{ type: 'living', id: 'rent' }])]
  const onIncome = flowAt(over(rent({ sourceIncome: 'salary' })), '2026-11')
  const onPay = flowAt(over(rent({ sourceAccountId: 'salary' })), '2026-11')
  // the numbers stay: the rent is off the left over either way
  assert.equal(onIncome.totals.rest, onPay.totals.rest)
  assert.equal(onIncome.dist.payOut, 550_000)
  const m = onIncome.map
  const at = (id: string) => m.cards.find((c) => c.id === id)!
  const out = (id: string) => m.links.filter((l) => l.from === id).reduce((a, l) => a + l.amount, 0)
  // one ribbon into the rent card, from the salary's income card
  assert.deepEqual(m.links.filter((l) => l.to === 'oc:oc-rent').map((l) => [l.from, l.amount]), [['in:salary', 550_000]])
  for (const id of ['in:salary', 'in:side']) assert.ok(Math.abs(out(id) - at(id).amount) < 1, `${id} sends out ${out(id)}, came in ${at(id).amount}`)
  // the pay card holds what stays in it, the rent not among it (on the pay account it hangs off the pay card and is in it)
  assert.equal(at('pay').amount, onPay.map.cards.find((c) => c.id === 'pay')!.amount - 550_000)
  // the allotment cards are the same
  for (const c of m.cards.filter((x) => x.kind === 'account')) assert.equal(c.amount, onPay.map.cards.find((x) => x.id === c.id)?.amount)
})

test('S-35 (rc2-15e): 생활\'s total line — what the living target sends and what leaves from each outgo card of another account', () => {
  // no card: every item with the living target
  assert.deepEqual(livingSplitAt(st(), '2026-11'), { byTarget: 1_000_000, cards: [] })
  // a card on the living target's own account: still the target's
  assert.deepEqual(livingSplitAt(st([card('oc-life', 'regular', { sourceAccountId: 'life' }, [{ type: 'living', id: 'rent' }])]), '2026-11'), { byTarget: 1_000_000, cards: [] })
  // a card on the pay account and one of an income card (it leaves the pay account too): each its own line
  const s = st([card('oc-pay', 'regular', { sourceAccountId: 'salary' }, [{ type: 'living', id: 'rent' }]), card('oc-bills', 'regular', { sourceAccountId: 'bills' }, [{ type: 'living', id: 'food' }])])
  assert.deepEqual(livingSplitAt(s, '2026-11'), { byTarget: 0, cards: [{ id: 'oc-pay', name: 'oc-pay', amount: 600_000 }, { id: 'oc-bills', name: 'oc-bills', amount: 400_000 }] })
  // the numbers are the calc's: what the living target sends is its row
  const one = st([card('oc-pay', 'regular', { sourceAccountId: 'salary' }, [{ type: 'living', id: 'rent' }])])
  assert.equal(livingSplitAt(one, '2026-11').byTarget, row(one, 't-life'))
})

test('S-35 (rc2-15f, review rc2-r11 F-1): the 생활 line\'s "보내요" amount is the living target\'s own row that month — 나가는 만큼, 고정, an adjustment, stopped', () => {
  const life = (t: Partial<AllocationTarget>, over: Partial<AccountState> = {}) =>
    st([], { targets: TARGETS.map((x) => (x.id === 't-life' ? { ...x, ...t } : x)), phases: [{ ...PH[0]!, amounts: { ...PH[0]!.amounts, 't-life': 300_000 } }], ...over })
  const payCard = card('oc-pay', 'regular', { sourceAccountId: 'salary' }, [{ type: 'living', id: 'rent' }])
  const cases: [string, AccountState, number, { id: string; name: string; amount: number }[]][] = [
    ['나가는 만큼', life({}), 1_000_000, []],
    ['나가는 만큼, the rent in the pay account\'s card', life({}, { outgoCards: [payCard] }), 400_000, [{ id: 'oc-pay', name: 'oc-pay', amount: 600_000 }]],
    ['고정 300,000', life({ amountMode: 'amount' }), 300_000, []],
    ['an adjustment of 800,000 this month', life({}, { monthAdjusts: [{ id: 'a', ym: '2026-11', targetId: 't-life', amount: 800_000 }] }), 800_000, []],
    ['stopped in 2026-10', life({ stopYm: '2026-10' }), 0, []],
  ]
  for (const [tag, s, want, cards] of cases) {
    const got = livingSplitAt(s, '2026-11')
    assert.equal(got.byTarget, want, tag)
    assert.equal(got.byTarget, row(s, 't-life'), `${tag}: the calc's row`)
    assert.deepEqual(got.cards, cards, tag)
  }
  // no living target: nothing is sent by it
  assert.equal(livingSplitAt(st([], { targets: TARGETS.filter((x) => x.kind !== 'living') }), '2026-11').byTarget, 0)
})

test('S-35 (rc2-16b): a spending or a subscription paid with a credit card that is in an outgo card counts once — in that card\'s bill, not again as an item (same card or another)', () => {
  const months = ['2026-10', '2026-11', '2026-12']
  const billOf = (s: AccountState, ym: string) => { const b = monthPlan(s, ym, ctxOf(s)).cards.find((x) => x.cardId === 'visa'); return b ? b.subs + b.spend + b.refill : 0 }
  const amountOf = (s: AccountState, ym: string, id: string) => flowAt(s, ym).outgo.find((m) => m.card.id === id)?.amount ?? 0
  // the card and its spending in the same card: the card's bill only
  const same = st([card('oc-gen', 'general', { sourceAccountId: 'card-pay' }, [{ type: 'card', id: 'visa' }, { type: 'spending', id: 'lamp' }])])
  // the card in one card, its spending and a subscription paid with it in another
  const two = st([
    card('oc-gen', 'general', { sourceAccountId: 'card-pay' }, [{ type: 'card', id: 'visa' }]),
    card('oc-reg', 'regular', { sourceAccountId: 'card-pay' }, [{ type: 'subscription', id: 'video' }]),
    card('oc-gen2', 'general', { sourceAccountId: 'card-pay' }, [{ type: 'spending', id: 'lamp' }]),
  ])
  // the spending alone (its card in no outgo card): it counts as its own item
  const alone = st([card('oc-gen2', 'general', { sourceAccountId: 'card-pay' }, [{ type: 'spending', id: 'lamp' }])])
  let seen = 0
  for (const ym of months) {
    const bill = billOf(same, ym)
    seen += bill
    assert.equal(amountOf(same, ym, 'oc-gen'), bill, `${ym}: the same card holds the bill once`)
    assert.ok(!flowAt(same, ym).outgo.find((m) => m.card.id === 'oc-gen')!.parts.some((p) => p.type === 'spending'), `${ym}: no spending part beside its card's bill`)
    assert.equal(amountOf(two, ym, 'oc-gen'), bill, `${ym}: the card's bill`)
    assert.equal(amountOf(two, ym, 'oc-reg'), 0, `${ym}: the subscription paid with that card adds nothing`)
    assert.equal(amountOf(two, ym, 'oc-gen2'), 0, `${ym}: the spending paid with that card adds nothing`)
    // the numbers do not move: the outgo cards are display only
    assert.equal(rest(two, ym), rest(st(), ym))
  }
  assert.ok(seen > 0, 'the card has a bill in one of the months')
  assert.ok(months.some((ym) => amountOf(alone, ym, 'oc-gen2') > 0), 'with its card in no outgo card, the spending counts as its own item')
})

// ---- rc2-16c (review rc2-r12 F-1): the reviewer's example — a credit card in no outgo card, its spending and a subscription in two ----
test('S-32/S-35 (rc2-16c): a credit card in no outgo card draws only the rest of its bill — its spending and subscription in outgo cards are drawn there; each won once (59,900)', () => {
  const R12S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 10, payAccountId: 'salary', subRound: 1_000 }
  const accs: Account[] = ['salary', 'live', 'subs'].map((id) => acc(id))
  const cc: Card = { id: 'cc', name: 'Credit', last4: '', accountId: 'live', billingDay: 14 }
  const sp: Spending = { id: 'sp', name: 'sp', category: '', bought: '2026-10-01', amount: 300_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'split', payBy: 'card', count: 6, fee: 0, interval: 'monthly', cancelled: false, cardId: 'cc',
    rounds: ['2026-11-14', '2026-12-14', '2027-01-14', '2027-02-14', '2027-03-14', '2027-04-14'].map((date, k) => ({ no: k + 1, date, amount: 50_000, state: 'left' as const, edited: false })) } as Spending
  const subs = [sub('s1', 10_000, { accountId: 'subs' }), sub('s-cc', 9_900, { cardId: 'cc', nextDate: '2026-11-02' })]
  const targets: AllocationTarget[] = [{ id: 't-live', name: 'Living', kind: 'living', accountId: 'live', amountMode: 'outgo' }, { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' }]
  const s = (outgoCards: OutgoCard[]) => st(outgoCards, { settings: R12S, accounts: accs, cards: [cc], spendings: [sp], subscriptions: subs, targets, transfers: [], phases: [{ ...PH[0]!, amounts: {} }],
    balances: accs.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-10-31', amount: 1_000_000 })) })
  const outOf = (st0: AccountState, id: string) => flowAt(st0, '2026-11').map.links.filter((l) => l.from === id)
  const sum = (ls: { amount: number }[]) => ls.reduce((a, l) => a + l.amount, 0)
  const none = s([])
  const held = s([card('g2', 'general', { sourceAccountId: 'live' }, [{ type: 'spending', id: 'sp' }]), card('r', 'regular', { sourceAccountId: 'live' }, [{ type: 'subscription', id: 's-cc' }])])
  // with no outgo card: the card's bill alone, 59,900 (the round of 50,000 and the charge of 9,900)
  assert.deepEqual(outOf(none, 'ac:live').map((l) => [l.to, l.amount]), [['cd:cc', 59_900]])
  // the spending and the subscription in outgo cards: drawn there, and the bill's card is gone (nothing else on it) — 59,900 once (was 119,800)
  const links = outOf(held, 'ac:live')
  assert.equal(sum(links), 59_900)
  assert.deepEqual(links.map((l) => [l.to, l.amount]).sort(), [['oc:g2', 50_000], ['oc:r', 9_900]])
  assert.ok(!flowAt(held, '2026-11').map.cards.some((c) => c.id === 'cd:cc'))
  // only the spending in an outgo card: the bill's card keeps the subscription's 9,900
  const half = s([card('g2', 'general', { sourceAccountId: 'live' }, [{ type: 'spending', id: 'sp' }])])
  assert.deepEqual(outOf(half, 'ac:live').map((l) => [l.to, l.amount]).sort(), [['cd:cc', 9_900], ['oc:g2', 50_000]])
  // the numbers stay
  assert.equal(rest(held), rest(none))
})
