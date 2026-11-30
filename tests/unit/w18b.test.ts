// rc2-10 (after W-18, spec 019 S-25…S-28): what the PM saw on W-18's screens and the leftover list. Every date and
// amount comes from the made-up data below (S-28: nothing fixed to a day). No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Card, Phase, Settings, Spending, Subscription } from '../../src/data/types'
import { cardBillsIn, drawnOf, flowAt, monthCtx, monthMoney, projectAccount, type AccountState } from '../../src/lib/calc'
import { store } from '../../src/lib/store'
import { calendarEvents } from '../../src/lib/calendar-events'
import { datesLabel, look } from '../../src/lib/flow-look'
import { accountSendIn } from '../../src/lib/goals'
import { targetIconOf } from '../../src/lib/icon-pick'
import { KIND_ICON } from '../../src/lib/home'
import { readFileSync } from 'node:fs'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 10 }
const card = (id: string, billingDay: number | null, over: Partial<Card> = {}): Card => ({ id, name: `Card ${id}`, last4: '', accountId: null, billingDay, ...over })
const none: ReadonlySet<string> = new Set()

test('item 1: the head\'s card bill is each card\'s own date, never the settings\' day alone; no card, nothing', () => {
  const ctx = monthCtx(S, [], none)
  assert.deepEqual(cardBillsIn([], '2026-12', S, ctx), [])
  // one card billing on the 7th (the settings say the 10th): the bill December's money pays, on the card's day
  const lastDay = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0).getDate()
  for (const day of [7, 25, 1, 14, 31]) {
    const all = cardBillsIn([card('a', day)], '2026-12', S, ctx)
    assert.equal(all.length, 1)
    const at = all[0]!.at
    assert.equal(Number(at.date.slice(8)), Math.min(day, lastDay(at.date)), `day ${day}: ${at.date}`)
  }
  // a card with no day of its own takes the settings' day: that is still the card's bill
  assert.equal(cardBillsIn([card('a', null)], '2026-12', S, ctx)[0]!.at.date.slice(8), '10')
  // several: nearest first, every card listed
  const two = cardBillsIn([card('late', 25), card('early', 7)], '2026-12', S, ctx)
  assert.equal(two.length, 2)
  assert.ok(two[0]!.at.date <= two[1]!.at.date, two.map((x) => x.at.date).join(' '))
  assert.deepEqual(new Set(two.map((x) => x.card.id)), new Set(['late', 'early']))
  // a weekend: the billing rule moves the card's date (2027-02-07 is a Sunday)
  const moved = cardBillsIn([card('a', 7)], '2027-01', { ...S, billingShift: 'after' }, monthCtx({ ...S, billingShift: 'after' }, [], none))[0]!
  assert.equal(moved.at.nominal.slice(8), '07')
  assert.equal(moved.at.shifted, moved.at.date === moved.at.nominal ? null : 'after')
})

test('item 1: the calendar draws a card bill per card on its own day, named by the card; none without a card', () => {
  const keep = { cards: store.cards, settings: { ...store.settings } }
  try {
    Object.assign(store.settings, { payDay: 25, transferDay: 26, billingDay: 10, payShift: 'none', transferShift: 'none', billingShift: 'none' })
    store.cards = []
    assert.deepEqual(calendarEvents('2026-11-01', '2026-12-01').filter((e) => e.kind === 'billing'), [])
    store.cards = [card('a', 7), card('b', 25)]
    const bills = calendarEvents('2026-11-01', '2026-12-01').filter((e) => e.kind === 'billing').map((e) => [e.date, e.title])
    assert.deepEqual(bills, [['2026-11-07', '카드 결제 Card a'], ['2026-11-25', '카드 결제 Card b']])
  } finally {
    store.cards = keep.cards
    Object.assign(store.settings, keep.settings)
  }
})

// ---------- a small month of made-up data (the targets, accounts and subscriptions the later tests share) ----------
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS: Account[] = [acc('salary'), acc('subs'), acc('trip'), acc('fund', { group: 'invest' }), acc('rest')]
const TG: AllocationTarget[] = [
  { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
  { id: 't-trip', name: 'Trip', kind: 'fixed', accountId: 'trip', amountMode: 'amount' },
  { id: 't-fund', name: 'Fund', kind: 'fixed', accountId: 'fund', amountMode: 'amount' },
  { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest' },
]
const PH: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-trip': 200_000, 't-fund': 300_000 } }]
const sub = (id: string, day: string, over: Partial<Subscription> = {}): Subscription =>
  ({ id, name: `Sub ${id}`, plan: 'p', amount: 10_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: `2026-11-${day}`, verified: false, accountId: 'subs', ...over })
const st = (over: Partial<AccountState> = {}): AccountState => ({
  settings: { ...S, payAccountId: 'salary' }, phases: PH, targets: TG, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [], monthAdjusts: [],
  subscriptions: [sub('a', '03'), sub('b', '05')], planChanges: [], spendings: [], cards: [], accounts: ACCS, balances: [], transfers: [], ...over,
})

test('item 2: the map\'s 구독료 card keeps each charge\'s day — \'3·5일\', more than three the first two and \'외 n\'', () => {
  const f = flowAt(st(), '2026-11')
  const n = f.nodes.find((x) => x.kind === 'subs')!
  assert.deepEqual(n.dates, ['2026-11-03', '2026-11-05'])
  assert.equal(n.date, '2026-11-03')
  const period = f.period
  assert.equal(datesLabel(n.dates, period), '3·5일')
  assert.equal(datesLabel(['2026-11-05'], period), '5일')
  assert.equal(datesLabel(['2026-11-03', '2026-11-05', '2026-11-09'], period), '3·5·9일')
  assert.equal(datesLabel(['2026-11-03', '2026-11-05', '2026-11-09', '2026-11-20'], period), '3·5일 외 2')
  // the same day twice is one day; a day of the next month keeps its words
  assert.equal(datesLabel(['2026-11-05', '2026-11-05'], period), '5일')
  assert.equal(datesLabel(['2026-11-28', '2026-12-02'], period), '28일 · 다음 달 2일')
  // four subscriptions on their own days: the node lists them all
  const four = flowAt(st({ subscriptions: [sub('a', '03'), sub('b', '05'), sub('c', '09'), sub('d', '20')] }), '2026-11').nodes.find((x) => x.kind === 'subs')!
  assert.deepEqual(four.dates, ['2026-11-03', '2026-11-05', '2026-11-09', '2026-11-20'])
  assert.equal(datesLabel(four.dates, period), '3·5일 외 2')
})

test('item 4: one target, one icon — its own, else its account\'s, else its label\'s default; the map and 현황 call the same function', () => {
  const accounts = [acc('subs'), acc('trip', { icon: 'plane' }), acc('fund', { group: 'invest' })]
  // the subscriptions target with nothing of its own: the label's default (현황 drew a bank, the map arrows)
  assert.equal(targetIconOf({ kind: 'subscriptions', accountId: 'subs', icon: null }, accounts), 'repeat')
  assert.equal(KIND_ICON.subscriptions, 'repeat')
  assert.equal(targetIconOf({ kind: 'fixed', accountId: 'trip', icon: null }, accounts), 'plane') // the account's
  assert.equal(targetIconOf({ kind: 'fixed', accountId: 'trip', icon: 'gift' }, accounts), 'gift') // its own
  assert.equal(targetIconOf({ kind: 'living', accountId: null, icon: 'home' }, accounts), 'k-home')
  // the map's card of a target draws that icon
  const keep = { targets: store.targets, accounts: store.accounts }
  try {
    store.accounts = accounts
    store.targets = [{ id: 't-s', name: 'S', kind: 'subscriptions', accountId: 'subs', icon: null }]
    assert.equal(look({ id: 't:t-s', col: 1, kind: 'target', amount: 1, tone: 'spend', targetId: 't-s', accountId: 'subs' }, { payAccountId: null }).icon, 'repeat')
  } finally {
    store.targets = keep.targets
    store.accounts = keep.accounts
  }
  // 현황's rows use the same function (no second copy of the rule)
  const home = readFileSync(new URL('../../src/components/home/useHome.ts', import.meta.url), 'utf8')
  assert.match(home, /targetIconOf\(tg, store\.accounts\)/)
  assert.doesNotMatch(home, /ownIcon\(/)
})

test('item 9: one rule for a share — above 0 and under 1% \'1% 미만\', else the whole percent; a set ratio is written as set', async () => {
  const { shareText } = await import('../../src/lib/format')
  const { pctOf } = await import('../../src/lib/budget-page')
  const T = 3_000_000
  assert.equal(shareText(0, T, 'ko'), '0%')
  for (const v of [1, 3_000, 15_000, 29_970]) assert.equal(shareText(v, T, 'ko'), '1% 미만', `${(v / T) * 100}%`) // 0.00003% … 0.999%
  assert.equal(shareText(30_000, T, 'ko'), '1%')
  assert.equal(shareText(44_000, T, 'ko'), '1%') // 1.47%
  assert.equal(shareText(46_000, T, 'ko'), '2%') // 1.53%
  assert.equal(shareText(2_985_000, T, 'ko'), '100%') // 99.5%
  assert.equal(shareText(15_000, T, 'en'), 'under 1%')
  // the ratio a user set for a place of the left over: as set, the same on 현황 and 돈의 흐름
  assert.equal(pctOf(0.3333), 33.33)
  assert.equal(pctOf(0.004), 0.4)
  const home = readFileSync(new URL('../../src/components/home/useHome.ts', import.meta.url), 'utf8')
  assert.match(home, /ratioOf', \{ pct: pctOf\(x\.ratio\) \}/)
})

test('item 10: a stopped target is under 이번 달에 없음 in the month it stopped and the next only, and never once its account is gone', () => {
  const absentIn = (over: Partial<AccountState>, ym: string) => drawnOf(flowAt(st(over), ym)).absent.map((n) => n.targetId)
  // Trip stops at 2026-11 (its own stop month): listed in 2026-11 and 2026-12, then nowhere
  const stopped = TG.map((t) => (t.id === 't-trip' ? { ...t, stopYm: '2026-11' } : t))
  assert.deepEqual(absentIn({ targets: stopped }, '2026-10'), []) // it still sends
  assert.deepEqual(absentIn({ targets: stopped }, '2026-11'), ['t-trip'])
  assert.deepEqual(absentIn({ targets: stopped }, '2026-12'), ['t-trip'])
  assert.deepEqual(absentIn({ targets: stopped }, '2027-01'), [])
  assert.deepEqual(absentIn({ targets: stopped }, '2028-06'), [])
  // its account stopped (stopFrom): the same months
  const accStop = ACCS.map((a) => (a.id === 'trip' ? { ...a, stopFrom: '2026-12' } : a))
  assert.deepEqual(absentIn({ accounts: accStop }, '2026-12'), ['t-trip'])
  assert.deepEqual(absentIn({ accounts: accStop }, '2027-01'), ['t-trip'])
  assert.deepEqual(absentIn({ accounts: accStop }, '2027-02'), [])
  // its account removed (the API unlinks the target): never, not even in the month it stopped
  const unlinked = stopped.map((t) => (t.id === 't-trip' ? { ...t, accountId: null } : t))
  assert.deepEqual(absentIn({ targets: unlinked }, '2026-11'), [])
  // a target with no amount this month but not stopped stays reachable there, every month (S-17 as before)
  const noAmount = [{ ...PH[0]!, amounts: { 't-fund': 300_000 } }]
  assert.deepEqual(absentIn({ phases: noAmount }, '2026-11'), ['t-trip'])
  assert.deepEqual(absentIn({ phases: noAmount }, '2029-11'), ['t-trip'])
  // the numbers do not change: a gone target was 0 anyway
  assert.equal(flowAt(st({ targets: stopped }), '2027-01').totals.rest, flowAt(st({ targets: TG.filter((t) => t.id !== 't-trip') }), '2027-01').totals.rest)
})

const xf = (id: string, from: string, to: string, amount: number, day = 27): AccountTransfer => ({ id, name: id, fromAccountId: from, toAccountId: to, amount, day, fromYm: '2026-01', stopYm: null, shift: 'none' })

test('item 12 (review rc2-r5): a regular transfer back to the pay account is not sent by the 나가는 만큼 target — the left over keeps it', () => {
  const base = st({ transfers: [xf('x-fund', 'subs', 'fund', 100_000)] })
  const back = st({ transfers: [xf('x-fund', 'subs', 'fund', 100_000), xf('x-back', 'subs', 'salary', 50_000)] })
  const row = (s: AccountState) => monthMoney(s, '2026-11').dist.rows.find((r) => r.key === 't-subs')!.amount
  // the subscriptions target sends its subscriptions (20,000 rounded up) and the transfer to the fund, not the one back
  assert.equal(row(back), row(base))
  assert.equal(monthMoney(back, '2026-11').dist.remainder, monthMoney(base, '2026-11').dist.remainder)
  assert.ok(!flowAt(back, '2026-11').plan.byTarget['t-subs']!.items.some((i) => i.id === 'x-back'))
  // the money back leaves the subscriptions account's own balance (what the user set up)
  const bal = (s: AccountState) => projectAccount(ACCS.find((a) => a.id === 'subs')!, { ...s, balances: [{ id: 'b', accountId: 'subs', date: '2026-10-31', amount: 1_000_000 }] }, new Set(), '2026-11', 1)![0]!.end
  assert.equal(bal(back), bal(base) - 50_000)
  // with no account named for the salary, nothing goes back to it: the rule does not apply
  const unnamed = st({ settings: { ...S, payAccountId: null }, transfers: [xf('x-back', 'subs', 'salary', 50_000)] })
  assert.ok(flowAt(unnamed, '2026-11').plan.byTarget['t-subs']!.items.some((i) => i.id === 'x-back'))
})

test('item 12 (review rc2-r5): the stop preview\'s \'what the account gets\' counts every sending label linked to it, card money included', () => {
  const subs = ACCS.find((a) => a.id === 'subs')!
  // the subscriptions target (나가는 만큼) sends to the subscriptions account: up to rc2-10 only 기타 targets counted (0)
  const s = st()
  const sent = monthMoney(s, '2026-11').dist.rows.find((r) => r.key === 't-subs')!.amount
  assert.ok(sent > 0)
  assert.equal(accountSendIn(subs, s, '2026-11'), sent)
  // review rc2-r6 F-2: a stop of the account ends what a 고정 target sends — the 나가는 만큼 subscriptions target keeps
  // sending (was 0 in the preview's 'after'); the trip account's 고정 target stops
  assert.equal(accountSendIn(subs, st({ accounts: ACCS.map((a) => (a.id === 'subs' ? { ...a, stopFrom: '2026-11' } : a)) }), '2026-11'), sent)
  assert.equal(accountSendIn(ACCS.find((a) => a.id === 'trip')!, st({ accounts: ACCS.map((a) => (a.id === 'trip' ? { ...a, stopFrom: '2026-11' } : a)) }), '2026-11'), 0)
  // a 기타 target as before
  assert.equal(accountSendIn(ACCS.find((a) => a.id === 'trip')!, s, '2026-11'), 200_000)
})

test('item 12 (review rc2-r5, first): a card\'s ribbon never leaves a target that does not send that month — gone with W-18 (carriers are the month\'s)', () => {
  const cards: Card[] = [card('c', 7, { accountId: 'subs' })]
  const lamp: Spending = {
    id: 'lamp', name: 'Lamp', category: '', bought: '2026-10-02', amount: 123_000, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'card', count: 1, fee: 0,
    interval: null, cancelled: false, cardId: 'c', rounds: [{ no: 1, date: '2026-11-07', amount: 123_000, state: 'left', edited: false }],
  }
  const from = (over: Partial<AccountState>, ym: string) => flowAt(st({ cards, spendings: [lamp], ...over }), ym).links.find((l) => l.to === 'cd:c')?.from
  // sending: the card's money comes with the subscriptions target
  const live = flowAt(st({ cards, spendings: [lamp] }), '2026-10').plan.cards.find((b) => b.cardId === 'c')!
  assert.equal(live.spend, 123_000) // billed 11-07, after the 10-25 pay: October's money
  assert.equal(live.carrier, 't-subs')
  assert.equal(from({}, '2026-10'), 't:t-subs')
  // stopped (its own stop month): the ribbon comes from the pay account (off the left over). Review rc2-r6 F-2: an account's
  // stop no longer stops a 나가는 만큼 target (was the second case here), so it still carries the card
  assert.equal(flowAt(st({ cards, spendings: [lamp], accounts: ACCS.map((a) => (a.id === 'subs' ? { ...a, stopFrom: '2026-10' } : a)) }), '2026-10').plan.cards.find((x) => x.cardId === 'c')!.carrier, 't-subs')
  for (const over of [
    { targets: TG.map((t) => (t.id === 't-subs' ? { ...t, stopYm: '2026-10' } : t)) },
  ] as Partial<AccountState>[]) {
    const f = flowAt(st({ cards, spendings: [lamp], ...over }), '2026-10')
    const b = f.plan.cards.find((x) => x.cardId === 'c')!
    assert.equal(b.spend, 123_000)
    assert.equal(b.carrier, undefined)
    assert.equal(from(over, '2026-10'), 'pay')
  }
})
