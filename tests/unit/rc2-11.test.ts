// rc2-11 (spec 019, after rc2-10): the last three things rc2-10 saw on its screens. Every date and amount comes from the
// made-up data below (S-28: nothing fixed to a day). No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Account, AllocationTarget, Card, Phase, Settings, Spending, Subscription } from '../../src/data/types'
import { ctxOf, monthMoney, outgoPlan, type AccountState } from '../../src/lib/calc'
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
