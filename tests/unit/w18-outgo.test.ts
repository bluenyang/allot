// spec 019 S-25…S-29 (W-18): the kind is a label, the amount has one mode (고정 / 나가는 만큼 / 여유 전부), 나가는 만큼 is
// what leaves the account, the map's cards move on the data's own dates. Made-up values; no database.
// The "same numbers" data set (A) was run through the code of 6b36425 (before W-18) and the numbers it gave are written
// here as they came out (the script and its output: .loctx/reports/0.1.10/w18/compare.ts, compare.out — local).
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Balance, Card, LivingItem, Phase, Settings, Spending, Subscription } from '../../src/data/types'
import { cardBillIn, ctxOf, flowAt, modeOf, monthMoney, outgoCarriers, projectAccount, type AccountState } from '../../src/lib/calc'
import { target, targetBody, targetMode } from '../../server/validation'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_600_000, payDay: 25, transferDay: 26, billingDay: 14, subRound: 10_000, fxRate: 1_400, fxBuffer: 5, payAccountId: 'salary' }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS: Account[] = [acc('salary'), acc('live'), acc('subs'), acc('trip'), acc('rest'), acc('fund', { group: 'saving', amount: 300_000 })]
// the old shape: no amountMode (as every target up to rc.2 but fixed ones)
const OLD: AllocationTarget[] = [
  { id: 't-live', name: 'Living', kind: 'living', accountId: 'live' },
  { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs' },
  { id: 't-trip', name: 'Trip', kind: 'fixed', accountId: 'trip' },
  { id: 't-save', name: 'Saving', kind: 'saving' },
  { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest' },
]
/** what migration 0058 writes: the mode of the kind */
const MIGRATED = OLD.map((t) => ({ ...t, amountMode: modeOf(t) }))
const PHASES: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-trip': 150_000 } }]
const LIVING: LivingItem[] = [
  { id: 'l1', name: 'Food', kind: '', payMethod: '', amount: 400_000, from: null, code: 'food', amounts: {} },
  { id: 'l2', name: 'Bus', kind: '', payMethod: '', amount: 70_000, from: null, code: 'transit', amounts: {} },
]
const sub = (id: string, over: Partial<Subscription>): Subscription =>
  ({ id, name: id, plan: 'p', amount: 10_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: '2026-11-05', verified: false, ...over })
const SUBS_A: Subscription[] = [
  sub('video', { amount: 13_900, nextDate: '2026-11-05' }), // no way of paying said
  sub('cloud', { amount: 9.9, currency: 'USD', vat: 10, nextDate: '2026-11-20', accountId: 'subs' }),
  sub('music', { amount: 99_000, cycle: 'yearly', nextDate: '2027-01-11', accountId: 'subs' }),
]
const CARDS_A: Card[] = [{ id: 'c-pay', name: 'Main card', last4: '', accountId: 'salary', billingDay: 14 }]
const spend = (id: string, card: string, bought: string, date: string, amount: number): Spending => ({
  id, name: id, category: '', bought, amount, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'card', count: 1, fee: 0, interval: null,
  cancelled: false, cardId: card, rounds: [{ no: 1, date, amount, state: 'left', edited: false }],
})
const SPEND_A: Spending[] = [spend('shoes', 'c-pay', '2026-11-30', '2026-12-14', 89_000)]
const XF_A: AccountTransfer[] = [{ id: 'x-trip', name: 'To fund', fromAccountId: 'trip', toAccountId: 'fund', amount: 50_000, day: 2, fromYm: '2026-01', stopYm: null, shift: 'none' }]
const BAL: Balance[] = ACCS.map((a) => ({ id: `b-${a.id}`, accountId: a.id, date: '2026-10-31', amount: 1_000_000 }) as Balance)
// B: the subscriptions account also pays a card (a spending and a subscription on it) and sends a regular transfer
const CARDS_B: Card[] = [...CARDS_A, { id: 'c-subs', name: 'Subs card', last4: '', accountId: 'subs', billingDay: 7 }]
const SUBS_B: Subscription[] = [...SUBS_A, sub('news', { amount: 8_000, nextDate: '2026-11-09', cardId: 'c-subs' })]
const SPEND_B: Spending[] = [...SPEND_A, spend('lamp', 'c-subs', '2026-11-03', '2026-12-07', 123_000)]
const XF_B: AccountTransfer[] = [...XF_A, { id: 'x-subs', name: 'Subs to fund', fromAccountId: 'subs', toAccountId: 'fund', amount: 100_000, day: 27, fromYm: '2026-01', stopYm: null, shift: 'none' }]
const MONTHS = ['2026-11', '2026-12', '2027-01']

const st = (set: 'A' | 'B', targets: AllocationTarget[] = MIGRATED, over: Partial<AccountState> = {}): AccountState => ({
  settings: S, phases: PHASES, targets, living: { food: 0, transit: 0, allowance: 0 }, livingItems: LIVING,
  subscriptions: set === 'A' ? SUBS_A : SUBS_B, planChanges: [], spendings: set === 'A' ? SPEND_A : SPEND_B,
  cards: set === 'A' ? CARDS_A : CARDS_B, accounts: ACCS, balances: BAL, transfers: set === 'A' ? XF_A : XF_B, ...over,
})
const rowsOf = (s: AccountState, ym: string) => Object.fromEntries(monthMoney(s, ym).dist.rows.map((r) => [r.key, r.amount]))
const proj = (s: AccountState, id: string) => projectAccount(ACCS.find((a) => a.id === id)!, s, new Set(), '2026-11', 3)!.map((r) => [r.ym, r.inflow, r.outflow, r.end])

test('S-29: migration 0058\'s mapping — living and subscriptions 나가는 만큼, remainder 여유 전부, the others 고정 (a fixed 나가는 만큼 kept)', () => {
  assert.deepEqual(OLD.map(modeOf), ['outgo', 'outgo', 'amount', 'amount', 'remainder'])
  assert.equal(modeOf({ kind: 'fixed', amountMode: 'outgo' }), 'outgo')
  assert.equal(modeOf({ kind: 'subscriptions', amountMode: 'amount' }), 'amount') // a choice made after the upgrade stays
  assert.equal(modeOf({ kind: 'remainder', amountMode: 'amount' }), 'remainder')
})

test('S-29, old input: a body that leaves amountMode out gets its kind\'s old meaning, or the saved mode while the kind stays', () => {
  // a new target: the kind's meaning up to rc.2
  assert.equal(targetMode({ kind: 'subscriptions' }, null), 'outgo')
  assert.equal(targetMode({ kind: 'living' }, null), 'outgo')
  assert.equal(targetMode({ kind: 'fixed' }, null), 'amount')
  assert.equal(targetMode({ kind: 'saving' }, null), 'amount')
  assert.equal(targetMode({ kind: 'remainder' }, null), 'remainder')
  // an update that keeps the kind keeps what the user chose
  assert.equal(targetMode({ kind: 'subscriptions' }, { kind: 'subscriptions', amountMode: 'amount' }), 'amount')
  assert.equal(targetMode({ kind: 'fixed' }, { kind: 'fixed', amountMode: 'outgo' }), 'outgo')
  // an old client changing the kind gets what that kind meant (a subscriptions target made fixed: its phase amount)
  assert.equal(targetMode({ kind: 'fixed' }, { kind: 'subscriptions', amountMode: 'outgo' }), 'amount')
  assert.equal(targetMode({ kind: 'living' }, { kind: 'fixed', amountMode: 'amount' }), 'outgo')
  // named: as named; the remainder target is always 여유 전부
  assert.equal(targetMode({ kind: 'living', amountMode: 'amount' }, null), 'amount')
  assert.equal(targetMode({ kind: 'remainder', amountMode: 'outgo' }, null), 'remainder')
  // the body: 여유 전부 is the remainder target (saved as kind remainder); the dropped keys are still taken
  // (rc2-12: read with the saved row, `targetBody`, where the API writes it — a new target, or a fixed target's mode change)
  assert.equal(targetBody(target.parse({ name: 'x', kind: 'fixed', amountMode: 'remainder' }), null).kind, 'remainder')
  const old = target.parse({ name: 'x', kind: 'subscriptions', accountId: 'a', sendsCardBills: true, sendsTransfers: false })
  assert.equal(old.kind, 'subscriptions')
  assert.equal(old.amountMode, undefined)
})

test('rc2-12: 여유 전부 is the remainder target, and an old client moving the remainder target to another kind keeps that meaning', () => {
  const body = (kind: string, amountMode?: 'amount' | 'outgo' | 'remainder') => target.parse({ name: 'x', kind, ...(amountMode ? { amountMode } : {}) })
  const REST = { kind: 'remainder', amountMode: 'remainder' }
  // the new screen: a new 여유 전부 target, a fixed or living target switched to 여유 전부, the remainder target kept
  assert.deepEqual([body('fixed', 'remainder'), body('living', 'remainder')].map((x) => [targetBody(x, null).kind, targetBody(x, null).amountMode]), [['remainder', 'remainder'], ['remainder', 'remainder']])
  assert.equal(targetBody(body('fixed', 'remainder'), { kind: 'fixed', amountMode: 'amount' }).kind, 'remainder')
  assert.equal(targetBody(body('living', 'remainder'), { kind: 'living', amountMode: 'outgo' }).kind, 'remainder')
  assert.equal(targetBody(body('remainder', 'remainder'), REST).kind, 'remainder')
  // the new screen leaving 여유 전부: another mode with the kind it picked
  for (const [kind, mode] of [['fixed', 'amount'], ['fixed', 'outgo'], ['living', 'outgo']] as const) {
    const x = targetBody(body(kind, mode), REST)
    assert.deepEqual([x.kind, targetMode(x, REST)], [kind, mode])
  }
  // an old client: what /api/state answered (amountMode 'remainder') with only the kind changed — the target moves to that
  // kind with the mode the kind meant up to rc.2, as before W-18
  for (const [kind, mode] of [['fixed', 'amount'], ['living', 'outgo'], ['subscriptions', 'outgo'], ['saving', 'amount'], ['invest', 'amount']] as const) {
    const x = targetBody(body(kind, 'remainder'), REST)
    assert.equal(x.kind, kind)
    assert.equal('amountMode' in x, false)
    assert.equal(targetMode(x, REST), mode)
  }
  // a body that names nothing new is left as it is
  const plain = body('fixed')
  assert.equal(targetBody(plain, REST), plain)
  assert.equal(targetBody(plain, null), plain)
})

test('S-29: accounts that pay nothing but their own subscriptions and living items — the same numbers as 6b36425', () => {
  // what 6b36425 gave for data set A (before W-18), month by month and account by account
  const BEFORE: Record<string, { rows: Record<string, number>; remainder: number; totals: Record<string, number> }> = {
    '2026-11': { rows: { 't-live': 470_000, 't-subs': 40_000, 't-trip': 150_000, 't-save': 300_000, 't-rest': 2_551_000 }, remainder: 2_551_000, totals: { in: 3_600_000, sent: 960_000, left: 2_640_000, spend: 89_000, rest: 2_551_000 } },
    '2026-12': { rows: { 't-live': 470_000, 't-subs': 40_000, 't-trip': 150_000, 't-save': 300_000, 't-rest': 2_640_000 }, remainder: 2_640_000, totals: { in: 3_600_000, sent: 960_000, left: 2_640_000, spend: 0, rest: 2_640_000 } },
    '2027-01': { rows: { 't-live': 470_000, 't-subs': 40_000, 't-trip': 150_000, 't-save': 300_000, 't-rest': 2_640_000 }, remainder: 2_640_000, totals: { in: 3_600_000, sent: 960_000, left: 2_640_000, spend: 0, rest: 2_640_000 } },
  }
  const PROJ: Record<string, (string | number)[][]> = {
    salary: [['2026-11', 3_600_000, 3_511_000, 1_089_000], ['2026-12', 3_600_000, 3_689_000, 1_000_000], ['2027-01', 3_600_000, 3_600_000, 1_000_000]],
    live: [['2026-11', 470_000, 0, 1_470_000], ['2026-12', 470_000, 0, 1_940_000], ['2027-01', 470_000, 0, 2_410_000]],
    subs: [['2026-11', 40_000, 15_246, 1_024_754], ['2026-12', 40_000, 15_246, 1_049_508], ['2027-01', 40_000, 114_246, 975_262]],
    trip: [['2026-11', 150_000, 50_000, 1_100_000], ['2026-12', 150_000, 50_000, 1_200_000], ['2027-01', 150_000, 50_000, 1_300_000]],
    rest: [['2026-11', 2_551_000, 0, 3_551_000], ['2026-12', 2_640_000, 0, 6_191_000], ['2027-01', 2_640_000, 0, 8_831_000]],
    fund: [['2026-11', 350_000, 0, 1_350_000], ['2026-12', 350_000, 0, 1_700_000], ['2027-01', 350_000, 0, 2_050_000]],
  }
  for (const targets of [OLD, MIGRATED]) {
    for (const ym of MONTHS) {
      const s = st('A', targets)
      assert.deepEqual(rowsOf(s, ym), BEFORE[ym]!.rows, ym)
      assert.equal(monthMoney(s, ym).dist.remainder, BEFORE[ym]!.remainder, ym)
      assert.deepEqual(flowAt(s, ym).totals, BEFORE[ym]!.totals, ym)
    }
    for (const id of Object.keys(PROJ)) assert.deepEqual(proj(st('A', targets), id), PROJ[id], id)
  }
})

test('S-26, S-29: the subscriptions account also pays a card and sends a transfer — the target sends it all, the left over drops by the transfer only', () => {
  const b = st('B')
  // 6b36425 on data set B: Subs 50,000 / 50,000 / 50,000, left over 2,418,000 / 2,630,000 / 2,630,000
  assert.deepEqual(MONTHS.map((ym) => rowsOf(b, ym)['t-subs']), [273_000, 150_000, 150_000])
  assert.deepEqual(MONTHS.map((ym) => monthMoney(b, ym).dist.remainder), [2_318_000, 2_530_000, 2_530_000])
  // the card bill (123,000 of 12-07, counted in November: the pay before it is 11-25) is off the left over either way,
  // so the left over is lower by the transfer 100,000 alone
  const nov = monthMoney(b, '2026-11').dist
  assert.deepEqual(nov.rows.find((r) => r.key === 't-subs')!.along, { base: 150_000, card: 123_000 })
  assert.equal(nov.alongCard, 123_000)
  assert.equal(flowAt(b, '2026-11').totals.spend, 89_000) // the other card's bill, from the salary account
  // the account it sends to is funded now: it ends each month higher by the transfer it sends (was: lower)
  assert.deepEqual(proj(b, 'subs').map((r) => r[3]), [1_149_754, 1_053_508, 981_262])
})

test('S-26: 나가는 만큼 in parts — each subscription, the card, the transfer, the round-up, each with its date; living items with the living target', () => {
  const f = flowAt(st('B'), '2026-11')
  const parts = f.plan.byTarget['t-subs']!
  assert.equal(parts.own + parts.card, 273_000)
  assert.deepEqual(parts.items.map((i) => [i.kind, i.id, Math.round(i.amount), i.date ?? null]), [
    ['sub', 'cloud', 15_246, '2026-11-20'], // 9.9 USD + 10% VAT at 1,400 (the 5% buffer is in the round-up line)
    ['sub', 'video', 13_900, '2026-11-05'],
    ['sub', 'music', 8_250, null], // yearly: a twelfth a month, no charge in November
    ['sub', 'news', 8_000, '2026-12-07'], // on the card: the card's bill date
    ['round', '', 4_604, null], // 50,000 − the four above
    ['transfer', 'x-subs', 100_000, '2026-11-27'],
    ['card', 'c-subs', 123_000, '2026-12-07'],
  ])
  assert.equal(parts.items.reduce((a, i) => a + i.amount, 0), 273_000)
  const live = f.plan.byTarget['t-live']!
  assert.deepEqual(live.items.map((i) => [i.kind, i.name, i.amount]), [['living', 'Food', 400_000], ['living', 'Bus', 70_000]])
  // a target that pays nothing: none
  assert.equal(f.plan.byTarget['t-trip'], undefined)
  // the box's node carries them; a 0-won part is not listed (the yearly one in a month with nothing to share would be)
  assert.equal(f.nodes.find((n) => n.id === 't:t-subs')!.outgo, parts)
})

test('S-26: two 나가는 만큼 targets on one account — the first in the list sends it all, the second gets nothing', () => {
  const two = [...MIGRATED.slice(0, 2), { id: 't-also', name: 'Also', kind: 'fixed' as const, accountId: 'subs', amountMode: 'outgo' as const }, ...MIGRATED.slice(2)]
  assert.equal(outgoCarriers(two, ACCS, '2026-12').get('subs'), 't-subs')
  const r = rowsOf(st('B', two), '2026-12')
  assert.equal(r['t-subs'], 150_000)
  assert.equal(r['t-also'], undefined) // 0: not a row, and the map lists it under '이번 달에 없음'
  assert.equal(monthMoney(st('B', two), '2026-12').dist.remainder, monthMoney(st('B'), '2026-12').dist.remainder)
  // the first one stops (its own months): the second sends what leaves the account from then on — all but the video,
  // whose way of paying is said nowhere: it goes with the subscriptions target, which sends nothing then (150,000 − 10,000)
  const stops = two.map((t) => (t.id === 't-subs' ? { ...t, stopYm: '2027-01' } : t))
  assert.equal(rowsOf(st('B', stops), '2027-01')['t-also'], 140_000)
  // 고정 on the subscriptions label: its phase amount; the account's outgo is then the other one's
  const fixed = two.map((t) => (t.id === 't-subs' ? { ...t, amountMode: 'amount' as const } : t))
  const ph = [{ ...PHASES[0]!, amounts: { ...PHASES[0]!.amounts, 't-subs': 77_000 } }]
  const rf = rowsOf(st('B', fixed, { phases: ph }), '2026-12')
  assert.equal(rf['t-subs'], 77_000)
  // the subscriptions with no way of paying said go with the subscriptions label only while it is 나가는 만큼: here the
  // other target sends what leaves the account — cloud 15,246 + music 8,250 + news 8,000 + the 5% buffer on cloud, up to
  // 40,000, and the transfer 100,000 — and the video, said nowhere, is sent by nobody
  assert.equal(rf['t-also'], 140_000)
})

test('S-27, S-28: a card\'s bill date comes from its billing day, the weekend and holiday rule and the pay before it', () => {
  const s1 = { ...S, payDay: 1 }
  const at = (day: number, ym: string, over: Partial<Settings> = {}, off: string[] = []) => {
    const set = { ...s1, ...over }
    return cardBillIn({ billingDay: day }, ym, set, ctxOf({ settings: set }, new Set(off)))
  }
  // a 30-day month (November 2026), pay day 1: the bill counts in the month of the last pay before it
  assert.deepEqual([1, 14, 25, 31].map((d) => at(d, '2026-11')), ['2026-12-01', '2026-11-14', '2026-11-25', '2026-11-30'])
  // February 2027
  assert.deepEqual([1, 14, 25, 31].map((d) => at(d, '2027-02')), ['2027-03-01', '2027-02-14', '2027-02-25', '2027-02-28'])
  // the billing rule moves a weekend (11-14 is a Saturday, 02-28 a Sunday) and a holiday (11-25 here) — 02-28 into March
  assert.equal(at(14, '2026-11', { billingShift: 'after' }), '2026-11-16')
  assert.equal(at(25, '2026-11', { billingShift: 'after' }, ['2026-11-25']), '2026-11-26')
  assert.equal(at(14, '2026-11', { billingShift: 'before' }), '2026-11-13')
  assert.equal(at(31, '2027-02', { billingShift: 'after' }), '2027-03-01')
  // pay day 25: the bills the month's pay covers fall in the next month (the map says '다음 달 n일')
  assert.deepEqual([1, 14, 25].map((d) => cardBillIn({ billingDay: d }, '2026-11', S, ctxOf({ settings: S }))), ['2026-12-01', '2026-12-14', '2026-12-25'])
  // no billing day of its own: the settings'
  assert.equal(cardBillIn({ billingDay: null }, '2026-11', s1, ctxOf({ settings: s1 })), '2026-11-14')
})

test('S-27: the map — one card per card, named by it, on its bill date, after the target that sends it, in date order', () => {
  const f = flowAt(st('B'), '2026-11')
  const card = f.nodes.find((n) => n.id === 'cd:c-subs')!
  assert.deepEqual([card.kind, card.cardId, card.accountId, card.date, card.amount, card.carrier], ['card', 'c-subs', 'subs', '2026-12-07', 131_000, 't-subs'])
  assert.equal(card.date! > f.period.end, true) // next month
  assert.equal(f.links.find((l) => l.to === 'cd:c-subs')!.from, 't:t-subs')
  // the card of the salary account: its bill nobody sends comes from the pay card (off the left over)
  assert.equal(f.links.find((l) => l.to === 'cd:c-pay')!.from, 'pay')
  // after the subscriptions target, by date: its direct subscriptions (11-05), the transfer (11-27), the card (12-07)
  const after = f.links.filter((l) => l.from === 't:t-subs').map((l) => l.to)
  assert.deepEqual(after, ['sb:subs', 'tr:x-subs', 'cd:c-subs'])
  const sb = f.nodes.find((n) => n.id === 'sb:subs')!
  assert.equal(sb.date, '2026-11-05')
  // 0-won parts: no node — a card with nothing this month draws nothing
  assert.equal(flowAt(st('B', MIGRATED, { spendings: [], subscriptions: SUBS_A }), '2026-11').nodes.some((n) => n.kind === 'card'), false)
  // the old W-17 cards are gone
  assert.equal(f.nodes.some((n) => n.id.startsWith('po:') || n.id.startsWith('ps:')), false)
})
