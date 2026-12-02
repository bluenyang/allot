// rc2-11 (spec 019, after rc2-10): the last three things rc2-10 saw on its screens. Every date and amount comes from the
// made-up data below (S-28: nothing fixed to a day). No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AccountTransfer, AllocationTarget, Card, Phase, Settings, Spending, Subscription } from '../../src/data/types'
import { ctxOf, drawnOf, flowAt, monthMoney, outgoPlan, type AccountState } from '../../src/lib/calc'
import { homeFigures, outItems } from '../../src/lib/home'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 10 }
const acc = (id: string, over: Partial<Account> = {}): Account =>
  ({ id, name: id, role: '', inflow: '', outflow: '', buffer: 0, goal: null, annualLimit: null, group: null, amount: 0, ratio: null, from: null, stopFrom: null, goalAck: null, amounts: {}, ...over })
const ACCS: Account[] = [acc('salary'), acc('subs'), acc('trip'), acc('rest')]
const TG: AllocationTarget[] = [
  { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
  { id: 't-trip', name: 'Trip', kind: 'fixed', accountId: 'trip', amountMode: 'amount' },
  { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest' },
]
const PH: Phase[] = [{ id: 'p1', label: '', name: 'one', from: '2026-01', to: null, amounts: { 't-trip': 200_000 } }]
const sub = (id: string, day: string, over: Partial<Subscription> = {}): Subscription =>
  ({ id, name: `Sub ${id}`, plan: 'p', amount: 10_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'content', path: 'direct', nextDate: `2026-11-${day}`, verified: false, accountId: 'subs', ...over })
const card = (id: string, billingDay: number, accountId: string | null): Card => ({ id, name: `Card ${id}`, last4: '', accountId, billingDay })
const lump = (id: string, cardId: string, date: string, amount: number): Spending => ({
  id, name: `Thing ${id}`, category: '', bought: date, amount, currency: 'KRW', fxRate: null, fxBuffer: null, how: 'lump', payBy: 'card', count: 1, fee: 0,
  interval: null, cancelled: false, cardId, rounds: [{ no: 1, date, amount, state: 'left', edited: false }],
})
const st = (over: Partial<AccountState> = {}): AccountState => ({
  settings: { ...S, payAccountId: 'salary' }, phases: PH, targets: TG, living: { food: 0, transit: 0, allowance: 0 }, livingItems: [], monthAdjusts: [],
  subscriptions: [sub('a', '03')], planChanges: [], spendings: [], cards: [], accounts: ACCS, balances: [], transfers: [], ...over,
})
/** What 현황 reads for 빠짐 (useHome): the amount, and the spendings its count and list are made of. */
const out = (s: AccountState, ym: string) => {
  const m = monthMoney(s, ym)
  const items = outItems(m.spend.items, outgoPlan(s, ym, ctxOf(s), m.spend).cards, s.targets)
  return { amount: homeFigures(m).out, n: items.length, sum: items.reduce((a, o) => a + o.amount, 0), ids: items.map((o) => o.spending.id) }
}

test('item 1: 빠짐 counts the spendings its amount is made of — not the card money a 나가는 만큼 target sends', () => {
  // card 'c' is paid from the subscriptions account (the subscriptions target sends its money); card 'p' from the pay account
  const cards = [card('c', 7, 'subs'), card('p', 7, 'salary')]
  // billed 11-07, after the 10-25 pay: October's money
  const carried = lump('carried', 'c', '2026-11-07', 86_000)
  const own = lump('own', 'p', '2026-11-07', 41_000)
  // only the carried one: ₩0 and 0 spendings (rc2-10 saw '₩0' over '1 spending')
  const one = out(st({ cards, spendings: [carried] }), '2026-10')
  assert.deepEqual(one, { amount: 0, n: 0, sum: 0, ids: [] })
  // both: the one nobody sends, its amount and its count
  const both = out(st({ cards, spendings: [carried, own] }), '2026-10')
  assert.deepEqual(both, { amount: 41_000, n: 1, sum: 41_000, ids: ['own'] })
  // the target stopped: nobody sends card 'c' any more, so both are off the left over and both are counted
  const stopped = TG.map((t) => (t.id === 't-subs' ? { ...t, stopYm: '2026-10' } : t))
  const off = out(st({ cards, spendings: [carried, own], targets: stopped }), '2026-10')
  assert.deepEqual(off, { amount: 127_000, n: 2, sum: 127_000, ids: ['carried', 'own'] })
  // a 고정 subscriptions target carries nothing (only 나가는 만큼 sends what leaves its account)
  const fixed = TG.map((t) => (t.id === 't-subs' ? { ...t, amountMode: 'amount' as const } : t))
  const amt = out(st({ cards, spendings: [carried, own], targets: fixed, phases: [{ ...PH[0]!, amounts: { ...PH[0]!.amounts, 't-subs': 50_000 } }] }), '2026-10')
  assert.deepEqual(amt, { amount: 127_000, n: 2, sum: 127_000, ids: ['carried', 'own'] })
})

const xf = (id: string, from: string, to: string, amount: number, day = 27): AccountTransfer => ({ id, name: id, fromAccountId: from, toAccountId: to, amount, day, fromYm: '2026-01', stopYm: null, shift: 'none' })

test('item 3: a regular transfer\'s ribbon comes from what funds its account that month — never a ₩0 target; else the account itself', () => {
  const accounts = [...ACCS, acc('save', { group: 'saving' })]
  // the subscriptions target stops in 2026-11 (보내는 통장 바꾸기 made a transfer from the trip account instead)
  const targets = TG.map((t) => (t.id === 't-subs' ? { ...t, stopYm: '2026-11' } : t))
  const transfers = [xf('x-in', 'trip', 'subs', 50_000, 20), xf('x-out', 'subs', 'save', 100_000)]
  const f = (ym: string, over: Partial<AccountState> = {}) => flowAt(st({ accounts, targets, transfers, ...over }), ym)
  const from = (fl: ReturnType<typeof f>, to: string) => fl.links.filter((l) => l.to === to).map((l) => l.from)
  // before the stop the subscriptions target sends what leaves its account: the ribbon is its — review rc2-r6 F-4 with
  // rc2-11b F-1: the 50,000 that comes in from the trip account pays that much of it, so that part leaves the account's
  // own balance (the target gets 60,000: the subscription 10,000 and 50,000 of the transfer)
  const oct = f('2026-10')
  assert.equal(oct.nodes.find((n) => n.id === 't:t-subs')!.amount, 60_000)
  assert.deepEqual(oct.links.filter((l) => l.to === 'tr:x-out').map((l) => [l.from, l.amount]), [['t:t-subs', 50_000], ['ac:subs', 50_000]])
  // stopped: nobody sends the account money that month — the ribbon starts at the account (its own balance), was the ₩0 target
  const nov = f('2026-11')
  assert.deepEqual(from(nov, 'tr:x-out'), ['ac:subs'])
  const own = nov.nodes.find((n) => n.id === 'ac:subs')!
  assert.deepEqual([own.kind, own.col, own.amount, own.tone, own.accountId], ['account', 1, 100_000, 'bal', 'subs'])
  assert.equal(nov.links.some((l) => l.to === 'ac:subs'), false) // nothing from the pay card
  assert.equal(nov.links.some((l) => l.from === 't:t-subs' && l.to !== 'ac:subs' && !l.to.startsWith('t:')), false)
  assert.deepEqual(drawnOf(nov).absent.map((n) => n.targetId), ['t-subs']) // '이번 달에 없음', not drawn with a ribbon
  // the transfer into it still comes from the target that funds the trip account
  assert.deepEqual(from(nov, 'tr:x-in'), ['t:t-trip'])
  // a target that sends the account money this month (기타 · 고정 30,000) is what funds it
  const more = [...targets, { id: 't-more', name: 'More', kind: 'fixed' as const, accountId: 'subs', amountMode: 'amount' as const }]
  const ph = [{ ...PH[0]!, amounts: { ...PH[0]!.amounts, 't-more': 30_000 } }]
  // (review rc2-r6 F-4: it gets 30,000, so the other 70,000 of the transfer leaves the account's own balance)
  assert.deepEqual(f('2026-11', { targets: more, phases: ph }).links.filter((l) => l.to === 'tr:x-out').map((l) => [l.from, l.amount]), [['t:t-more', 30_000], ['ac:subs', 70_000]])
  // the same with 0 in the phase: not what funds it — the account itself again
  assert.deepEqual(from(f('2026-11', { targets: more }), 'tr:x-out'), ['ac:subs'])
  // the pay account's own transfers leave the pay card, as before
  assert.deepEqual(from(f('2026-11', { transfers: [xf('x-pay', 'salary', 'save', 70_000)] }), 'tr:x-pay'), ['pay'])
  // the numbers do not change: the totals are the distribution's
  assert.deepEqual(nov.totals, flowAt(st({ accounts, targets, transfers: [] }), '2026-11').totals)
})
