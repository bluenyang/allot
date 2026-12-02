// spec 020 (0.1.10-rc.3) plan 1: actual amounts — what was really paid in place of the expected amount (R-1, R-2,
// D-1…D-4). No database: the calc over a made-up month (tests/unit/fixtures/actuals-month.ts), the request schemas and
// the resource's row rules. The API check (tests/api/actuals.mjs) writes them through the server.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { ActualAmount } from '../../src/data/types'
import * as calc from '../../src/lib/calc'
import { actualFor, actualLine, flowAt, incomeActualLine, monthActuals, monthMoney, outgoOf, ctxOf, projectAccount, roundActual, roundLine } from '../../src/lib/calc'
import { ACCOUNTS, CARDS, MONTHS, numbersOf, SPENDINGS, SUBS, state, type CalcLike } from './fixtures/actuals-month'
import * as v from '../../server/validation'

// server/ops.ts reads the database module: a URL that is never connected to (as tests/unit/api-docs.test.ts)
process.env.DATABASE_URL ??= 'postgres://nobody@127.0.0.1:1/none'
const { RESOURCES } = await import('../../server/ops')

/**
 * Every number of the fixture as the calc gave it before spec 020 (src/lib/calc.ts of commit efc800d, the commit before
 * the actuals were read): `numbersOf` run with that file. With no actual written down, every number must stay this.
 */
const BEFORE = JSON.parse(readFileSync(new URL('./fixtures/actuals-month.before.json', import.meta.url), 'utf8'))
const C = calc as unknown as CalcLike
const none: ReadonlySet<string> = new Set()
const a = (over: Partial<ActualAmount> & Pick<ActualAmount, 'subject' | 'amount'>): ActualAmount => ({ id: `a-${Math.random()}`, source: 'manual', ...over })
const remainderOf = (st: ReturnType<typeof state>, ym: string) => monthMoney(st, ym).dist.remainder
const transferOf = (st: ReturnType<typeof state>, ym: string) => monthMoney(st, ym).transfer.transfer
const endsOf = (st: ReturnType<typeof state>, id: string) => projectAccount(ACCOUNTS.find((x) => x.id === id)!, st, none, '2026-11', 4)!.map((p) => p.end)

test('no actual written down: every number of the month is the one the calc gave before spec 020 (R-2)', () => {
  // the fixture has every kind of subscription and spending, a paid round, a receipt and the money flow's cards
  assert.deepEqual(numbersOf(C, state()), BEFORE)
  // an empty list is the same as none
  assert.deepEqual(numbersOf(C, state({ actuals: [] })), BEFORE)
  // a row for something else (a subscription that is gone, a round that is not there) moves nothing
  assert.deepEqual(numbersOf(C, state({ actuals: [a({ subject: 'sub', subId: 'nope', ym: '2026-11', amount: 1 }), a({ subject: 'round', spendingId: 'sp-inst', roundNo: 9, amount: 1 })] })), BEFORE)
})

test('an actual equal to the expected amount changes nothing, wherever it is (R-2)', () => {
  const same = state({ actuals: [
    a({ subject: 'spend', spendingId: 'sp-lump', amount: 100_000 }),
    a({ subject: 'round', spendingId: 'sp-inst', roundNo: 2, amount: 200_000 }),
    a({ subject: 'spend', spendingId: 'sp-subs', amount: 30_000 }),
    a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_000 }),
    a({ subject: 'sub', subId: 's-usd', ym: '2026-11', amount: 30_360 }),
  ] })
  assert.deepEqual(numbersOf(C, same), BEFORE)
})

test('a lump-sum card spending\'s actual moves the left over of the month that counts it; the transfer stays (R-2, D-3)', () => {
  const st = state({ actuals: [a({ subject: 'spend', spendingId: 'sp-lump', amount: 100_500 })] })
  // its bill (12-14) is paid with the pay of 11-25: November counts it
  assert.equal(remainderOf(st, '2026-11'), BEFORE.months[1].remainder - 500)
  for (const [i, ym] of MONTHS.entries()) {
    assert.equal(transferOf(st, ym), BEFORE.months[i].transfer, ym)
    if (ym !== '2026-11') assert.equal(remainderOf(st, ym), BEFORE.months[i].remainder, ym)
  }
  const o = outgoOf(st, ctxOf(st)).find((x) => x.spending.id === 'sp-lump')!
  assert.equal(o.amount, 100_500)
  assert.equal(o.actual, 100_500)
  // the card's account gets the actual with the transfer and pays it on the bill date: its balance ends the same
  assert.deepEqual(endsOf(st, 'cardacc').slice(1), BEFORE.balances.find((b: [string]) => b[0] === 'cardacc')[1].slice(1).map((p: number[]) => p[3]))
  // the left-over account gets 500 less in November and keeps that
  const rest = BEFORE.balances.find((b: [string]) => b[0] === 'rest')[1].map((p: number[]) => p[3] - 500)
  assert.deepEqual(endsOf(st, 'rest'), rest)
})

test('an installment round\'s actual moves only its month\'s left over (R-2)', () => {
  const st = state({ actuals: [a({ subject: 'round', spendingId: 'sp-inst', roundNo: 3, amount: 198_000 })] })
  assert.equal(remainderOf(st, '2026-12'), BEFORE.months[2].remainder + 2_000)
  assert.equal(remainderOf(st, '2026-11'), BEFORE.months[1].remainder)
  assert.equal(remainderOf(st, '2027-01'), BEFORE.months[3].remainder)
  // a 'spend' row is a lump sum's: on an installment it is not read
  assert.deepEqual(numbersOf(C, state({ actuals: [a({ subject: 'spend', spendingId: 'sp-inst', amount: 1 })] })), BEFORE)
})

test('a lump sum reads its \'spend\' row, else a \'round\' row of round 1 (D-1)', () => {
  const lump = SPENDINGS.find((x) => x.id === 'sp-lump')!
  const spend = a({ subject: 'spend', spendingId: 'sp-lump', amount: 7 })
  const round = a({ subject: 'round', spendingId: 'sp-lump', roundNo: 1, amount: 8 })
  assert.equal(roundActual([round], lump, lump.rounds[0]!)?.amount, 8)
  assert.equal(roundActual([round, spend], lump, lump.rounds[0]!)?.amount, 7)
  const inst = SPENDINGS.find((x) => x.id === 'sp-inst')!
  assert.equal(roundActual([a({ subject: 'round', spendingId: 'sp-inst', roundNo: 2, amount: 9 })], inst, inst.rounds[1]!)?.amount, 9)
  assert.equal(roundActual([a({ subject: 'round', spendingId: 'sp-inst', roundNo: 2, amount: 9 })], inst, inst.rounds[0]!), undefined)
})

test('a subscription\'s actual moves only the account it leaves: not the transfer, not the left over (R-2, D-3)', () => {
  const st = state({ actuals: [a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_600 })] })
  const got = numbersOf(C, st)
  // everything but the subscription account's balance is as before
  assert.deepEqual({ ...got, balances: got.balances.filter((b) => b[0] !== 'subs') }, { ...BEFORE, balances: BEFORE.balances.filter((b: [string]) => b[0] !== 'subs') })
  // that account pays 600 more on 11-03 and keeps that difference
  const before = BEFORE.balances.find((b: [string]) => b[0] === 'subs')[1].map((p: number[]) => p[3])
  assert.deepEqual(endsOf(st, 'subs'), before.map((x: number) => x - 600))
  // the money flow says how much less stays in it, and so does the month's line
  assert.deepEqual(flowAt(st, '2026-11').actualDiff, { subs: 600 })
  assert.deepEqual(flowAt(st, '2026-12').actualDiff, {})
  const m = monthActuals(st, '2026-11')
  const line = m.subs.find((x) => x.sub.id === 's-acc')!
  assert.deepEqual([line.expected, line.actual, line.diff, line.confirmed], [17_000, 17_600, 600, true])
  assert.deepEqual(m.accounts, { subs: 600 })
  assert.equal(m.leftOver, 50_000) // the salary's receipt only: the subscription does not move the left over
})

test('a subscription charged from the salary account (no transfer fills it): its difference is the left over\'s (Q-7)', () => {
  // one paid straight from the pay account, one with a card the pay account pays
  const payCard = { id: 'c-pay', name: 'Pay card', last4: '', accountId: 'pay', billingDay: 14 }
  const direct = { ...SUBS[0]!, id: 's-pay', name: 'Sub s-pay', amount: 12_000, nextDate: '2026-11-07', accountId: 'pay' }
  const onCard = { ...SUBS[0]!, id: 's-paycard', name: 'Sub s-paycard', amount: 8_000, nextDate: '2026-11-08', accountId: null, cardId: 'c-pay' }
  const base = (actuals: ActualAmount[] = []) => state({ subscriptions: [...SUBS, direct, onCard], cards: [...CARDS, payCard], actuals })
  // an actual equal to the expected one: every number as with none
  assert.deepEqual(numbersOf(C, base([a({ subject: 'sub', subId: 's-pay', ym: '2026-11', amount: 12_000 }), a({ subject: 'sub', subId: 's-paycard', ym: '2026-11', amount: 8_000 })])), numbersOf(C, base()))
  const st = base([a({ subject: 'sub', subId: 's-pay', ym: '2026-11', amount: 12_500 }), a({ subject: 'sub', subId: 's-paycard', ym: '2026-11', amount: 7_700 })])
  const plain = base()
  // the left over pays the difference: 500 more on the direct one in November, 300 less on the card one in its bill's month
  const moved = MONTHS.map((ym) => remainderOf(st, ym) - remainderOf(plain, ym))
  assert.ok(moved[1]! <= -500 + 300 && moved[1]! >= -500, moved.join(','))
  assert.equal(moved.reduce((x, y) => x + y, 0), -500 + 300, moved.join(','))
  // no transfer changes, and the money flow keeps no difference on the pay account (it is the left over's)
  for (const ym of MONTHS) {
    assert.equal(transferOf(st, ym), transferOf(plain, ym), ym)
    assert.equal(flowAt(st, ym).actualDiff.pay, undefined, ym)
  }
  // the month's lines say where it goes, and the left over's change is the distribution's
  const m = monthActuals(st, '2026-11')
  const line = m.subs.find((x) => x.sub.id === 's-pay')!
  assert.deepEqual([line.expected, line.actual, line.diff, line.offPay], [12_000, 12_500, 500, true])
  assert.equal(m.subs.find((x) => x.sub.id === 's-acc')!.offPay, false)
  assert.equal(m.accounts.pay, undefined)
  for (const ym of MONTHS) {
    const plainM = monthActuals(plain, ym)
    assert.equal(monthActuals(st, ym).leftOver - plainM.leftOver, remainderOf(st, ym) - remainderOf(plain, ym), ym)
  }
  // a subscription charged from an account a transfer fills keeps its difference there (D-3, unchanged)
  const subs = state({ actuals: [a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_600 })] })
  assert.equal(remainderOf(subs, '2026-11'), BEFORE.months[1].remainder)
  assert.deepEqual(flowAt(subs, '2026-11').actualDiff, { subs: 600 })
})

test('a card subscription\'s actual leaves the card\'s paying account on the bill date (D-3)', () => {
  // USD 20 + 10% VAT at 1,380 = 30,360, charged 11-10, billed 12-14 from the card account
  const st = state({ actuals: [a({ subject: 'sub', subId: 's-usd', ym: '2026-11', amount: 31_000 })] })
  const got = numbersOf(C, st)
  assert.deepEqual(got.months, BEFORE.months)
  const before = BEFORE.balances.find((b: [string]) => b[0] === 'cardacc')[1].map((p: number[]) => p[3])
  assert.deepEqual(endsOf(st, 'cardacc'), [before[0], before[1] - 640, before[2] - 640, before[3] - 640])
  const diffs = MONTHS.map((ym) => flowAt(st, ym).actualDiff.cardacc ?? 0)
  assert.equal(diffs.reduce((x, y) => x + y, 0), 640, diffs.join(','))
})

test('a spending paid from the subscription account: the transfer sends the round\'s amount, the account pays the actual (D-3)', () => {
  const st = state({ actuals: [a({ subject: 'spend', spendingId: 'sp-subs', amount: 30_300 })] })
  const got = numbersOf(C, st)
  assert.deepEqual(got.months, BEFORE.months)
  assert.equal(transferOf(st, '2026-11'), 100_000)
  const before = BEFORE.balances.find((b: [string]) => b[0] === 'subs')[1].map((p: number[]) => p[3])
  assert.deepEqual(endsOf(st, 'subs'), before.map((x: number) => x - 300))
  assert.deepEqual(flowAt(st, '2026-11').actualDiff, { subs: 300 })
  const o = outgoOf(st, ctxOf(st)).find((x) => x.spending.id === 'sp-subs')!
  assert.deepEqual([o.amount, o.actual], [30_000, 30_300])
})

test('a paid round is confirmed at its round amount; an actual takes its place (D-4)', () => {
  const inst = SPENDINGS.find((x) => x.id === 'sp-inst')!
  const paid = inst.rounds[0]!
  const left = inst.rounds[1]!
  assert.deepEqual(roundLine(state(), inst, paid), { expected: 200_000, actual: 200_000, diff: 0, confirmed: true })
  assert.deepEqual(roundLine(state(), inst, left), { expected: 200_000, actual: null, diff: 0, confirmed: false })
  const rec = a({ subject: 'round', spendingId: 'sp-inst', roundNo: 1, amount: 201_000, source: 'receipt', date: '2026-11-14' })
  const line = roundLine(state({ actuals: [rec] }), inst, paid)
  assert.deepEqual([line.actual, line.diff, line.confirmed, line.record?.source], [201_000, 1_000, true, 'receipt'])
  // the paid round's actual counts in its month (October: the pay before 11-14 is 10-25)
  assert.equal(remainderOf(state({ actuals: [rec] }), '2026-10'), BEFORE.months[0].remainder - 1_000)
})

test('the month line by line: subscriptions, rounds and incomes, with what the actuals move (R-3)', () => {
  const st = state({ actuals: [a({ subject: 'spend', spendingId: 'sp-lump', amount: 100_500 })] })
  const m = monthActuals(st, '2026-11')
  // the subscriptions charged in November's period; a yearly one in December is not, a cancelled one is not charged
  assert.deepEqual(m.subs.map((x) => [x.sub.id, x.expected, x.confirmed]), [['s-acc', 17_000, false], ['s-usd', 30_360, false], ['s-none', 9_900, false]])
  // the rounds November counts
  assert.deepEqual(m.rounds.map((x) => [x.spending.id, x.round.no, x.expected, x.actual, x.confirmed, x.from]), [
    ['sp-lump', 1, 100_000, 100_500, true, 'remainder'], ['sp-inst', 2, 200_000, null, false, 'remainder'], ['sp-split', 1, 50_000, null, false, 'remainder'], ['sp-subs', 1, 30_000, null, false, 'subs'],
  ])
  // the salary's receipt (3,250,000 for 3,200,000) and the side income still expected
  assert.deepEqual(m.incomes.map((x) => [x.key, x.expected, x.actual, x.diff, x.confirmed]), [['salary', 3_200_000, 3_250_000, 50_000, true], ['i-side', 200_000, null, 0, false]])
  assert.equal(m.leftOver, 50_000 - 500)
  assert.deepEqual(m.accounts, {})
  // the left over moved by exactly that from what it would be with nothing received and nothing paid differently
  const plain = state({ incomeReceipts: [] })
  assert.equal(remainderOf(st, '2026-11') - remainderOf(plain, '2026-11'), m.leftOver)
})

test('a line: expected, actual, difference, confirmed (R-3)', () => {
  assert.deepEqual(actualLine(1_000, undefined), { expected: 1_000, actual: null, diff: 0, confirmed: false })
  const rec = a({ subject: 'sub', subId: 's', ym: '2026-11', amount: 900 })
  assert.deepEqual(actualLine(1_000, rec), { expected: 1_000, actual: 900, diff: -100, confirmed: true, record: rec })
  assert.deepEqual(incomeActualLine({ expected: 10, received: null }), { expected: 10, actual: null, diff: 0, confirmed: false })
  assert.deepEqual(incomeActualLine({ expected: 10, received: 0 }), { expected: 10, actual: 0, diff: -10, confirmed: true })
})

test('one row per key: the picker finds a subscription\'s row by its month only (D-1)', () => {
  const nov = a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 1 })
  const dec = a({ subject: 'sub', subId: 's-acc', ym: '2026-12', amount: 2 })
  assert.equal(actualFor([nov, dec], { subject: 'sub', subId: 's-acc', ym: '2026-12' }), dec)
  assert.equal(actualFor([nov, dec], { subject: 'sub', subId: 's-acc', ym: '2027-01' }), undefined)
  assert.equal(actualFor(undefined, { subject: 'spend', spendingId: 'x' }), undefined)
})

test('the request body: no new limit — amount 0 or more, any date or none, the source kept (Q-2, R-1)', () => {
  const ok = (x: unknown) => v.actual.safeParse(x)
  for (const date of [undefined, null, '1990-01-01', '2099-12-31']) {
    const r = ok({ subject: 'sub', subId: 's1', ym: '2026-11', amount: 0, ...(date === undefined ? {} : { date }) })
    assert.ok(r.success, String(date))
  }
  for (const source of ['receipt', 'manual', 'agent'] as const) {
    const r = ok({ subject: 'round', spendingId: 'sp', roundNo: 2, amount: 1, source })
    assert.equal(r.success && r.data.source, source)
  }
  assert.equal(ok({ subject: 'spend', spendingId: 'sp', amount: 1 }).success, true)
  // the key of its subject is needed (the same message whatever is missing)
  for (const body of [{ subject: 'sub', ym: '2026-11' }, { subject: 'sub', subId: 's1' }, { subject: 'spend' }, { subject: 'round', spendingId: 'sp' }]) {
    const r = ok({ ...body, amount: 1 })
    assert.equal(r.success, false, JSON.stringify(body))
    assert.equal(r.error!.issues[0]!.message, 'actualKeyReq')
  }
  // the amount rule is the received amount's (an existing rule): whole KRW, not negative
  assert.equal(ok({ subject: 'spend', spendingId: 'sp', amount: -1 }).success, false)
  assert.equal(ok({ subject: 'spend', spendingId: 'sp', amount: 1.5 }).success, false)
})

test('the row written: only its subject\'s key, the source only when sent (an update keeps the saved one) (D-1)', () => {
  const toRow = RESOURCES.actuals.toRow!
  assert.deepEqual(toRow(v.actual.parse({ subject: 'round', spendingId: 'sp', roundNo: 2, subId: 'other', ym: '2026-11', amount: 5, note: '' }) as never, null),
    { subject: 'round', spendingId: 'sp', roundNo: 2, subId: null, ym: null, amount: 5, date: null, note: null })
  assert.deepEqual(toRow(v.actual.parse({ subject: 'sub', subId: 's1', ym: '2026-11', spendingId: 'x', roundNo: 1, amount: 5, date: '2026-11-03', source: 'agent', note: 'n' }) as never, null),
    { subject: 'sub', subId: 's1', ym: '2026-11', spendingId: null, roundNo: null, amount: 5, date: '2026-11-03', note: 'n', source: 'agent' })
  // a create for a key that is saved goes to that row (the resource knows how to find it)
  assert.equal(typeof RESOURCES.actuals.sameKey, 'function')
})

test('an income receipt\'s source: optional, kept when sent, not written when left out (D-2)', () => {
  const body = { itemId: null, ym: '2026-11', amount: 3_250_000 }
  assert.equal(v.incomeReceipt.safeParse(body).success, true)
  const toRow = RESOURCES['income-receipts'].toRow!
  assert.equal('source' in toRow(v.incomeReceipt.parse(body) as never, null), false)
  assert.equal(toRow(v.incomeReceipt.parse({ ...body, source: 'receipt' }) as never, null).source, 'receipt')
})

// ---------- the MCP read tools and the proposal preview (R-6) ----------
const data = async (over: Parameters<typeof state>[0] = {}) => {
  const { overview, incomeView, subscriptionList, spendingList } = await import('../../server/mcp/views')
  const d = { ...state(over), events: [], checks: [], debts: [], remainderSplit: [], holidaySets: [], preferences: { timezone: 'Asia/Seoul' } }
  return { d, overview, incomeView, subscriptionList, spendingList }
}

test('get_overview: each payment and round with expected, actual and difference; what the actuals move (R-6)', async () => {
  const rec = a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_600, source: 'agent', date: '2026-11-03' })
  const { d, overview } = await data({ actuals: [rec, a({ subject: 'spend', spendingId: 'sp-lump', amount: 100_500 })] })
  const o = overview(d, '2026-11')
  const pay = o.payments.find((p) => p.subscriptionId === 's-acc')!
  assert.deepEqual([pay.amountKrw, pay.expectedKrw, pay.actualKrw, pay.diffKrw, pay.confirmed], [17_000, 17_000, 17_600, 600, true])
  assert.deepEqual(pay.actual, { id: rec.id, source: 'agent', date: '2026-11-03' })
  const usd = o.payments.find((p) => p.subscriptionId === 's-usd')!
  assert.deepEqual([usd.actualKrw, usd.confirmed], [null, false])
  const lump = o.spendingRounds.find((r) => r.spendingId === 'sp-lump')!
  assert.deepEqual([lump.amountKrw, lump.expectedKrw, lump.actualKrw, lump.diffKrw, lump.confirmed], [100_000, 100_000, 100_500, 500, true])
  assert.equal(o.leftOverKrw, BEFORE.months[1].remainder - 500)
  assert.equal(o.actuals.leftOverKrw, 50_000 - 500)
  assert.deepEqual(o.actuals.accounts, [{ accountId: 'subs', account: 'subs', diffKrw: 600 }])
  // with none: every line expected but the paid round and the salary's receipt; the numbers are the same as before
  const { d: d0 } = await data()
  const o0 = overview(d0, '2026-11')
  assert.equal(o0.leftOverKrw, BEFORE.months[1].remainder)
  assert.ok(o0.payments.every((p) => !p.confirmed && p.actualKrw === null && p.diffKrw === 0))
})

test('get_income: confirmed per line and the receipts\' source (R-6, D-2)', async () => {
  const { d, incomeView } = await data({ incomeReceipts: [{ id: 'rc1', itemId: null, ym: '2026-11', amount: 3_250_000, date: '2026-11-25', source: 'receipt' }] })
  const g = incomeView(d, '2026-11')
  assert.deepEqual(g.incomes.map((r) => [r.incomeId, r.expectedKrw, r.receivedKrw, r.diffKrw, r.confirmed]), [[null, 3_200_000, 3_250_000, 50_000, true], ['i-side', 200_000, null, 0, false]])
  assert.equal(g.incomes[0]!.receipts[0]!.source, 'receipt')
})

test('list_subscriptions: this month\'s charge with expected and actual; receiptVerified stays the plan\'s check (R-6, Q-1 a)', async () => {
  const { d, subscriptionList } = await data({ actuals: [a({ subject: 'sub', subId: 's-usd', ym: '2026-11', amount: 31_000 })] })
  const list = subscriptionList(d, new Date(2026, 10, 18))
  assert.equal(list.month, '2026-11')
  const usd = list.subscriptions.find((x) => x.id === 's-usd')!
  assert.deepEqual(usd.thisMonth && [usd.thisMonth.dates, usd.thisMonth.expectedKrw, usd.thisMonth.actualKrw, usd.thisMonth.diffKrw, usd.thisMonth.confirmed], [['2026-11-10'], 30_360, 31_000, 640, true])
  assert.equal(usd.receiptVerified, false)
  // a yearly subscription not charged this month, a cancelled one
  assert.equal(list.subscriptions.find((x) => x.id === 's-year')!.thisMonth, null)
  assert.equal(list.subscriptions.find((x) => x.id === 's-gone')!.thisMonth, null)
})

test('list_spendings: every round with expected, actual and confirmed — a paid one at its amount (R-6, D-4)', async () => {
  const { d, spendingList } = await data({ actuals: [a({ subject: 'round', spendingId: 'sp-inst', roundNo: 2, amount: 199_000, source: 'receipt' })] })
  const inst = spendingList(d, new Date(2026, 10, 18)).spendings.find((x) => x.id === 'sp-inst')!
  assert.deepEqual(inst.rounds.map((r) => [r.round, r.amountKrw, r.actualKrw, r.diffKrw, r.confirmed]), [[1, 200_000, 200_000, 0, true], [2, 200_000, 199_000, -1_000, true], [3, 200_000, null, 0, false]])
  assert.equal(inst.rounds[1]!.actual?.source, 'receipt')
  assert.equal(inst.rounds[0]!.actual, undefined) // confirmed by its paid state, nothing written down
})

test('the proposal preview words an actual amount: what it is for, and the left over of the month a round counts in (R-6)', async () => {
  const { incomeLine } = await import('../../server/preview')
  const { d } = await data()
  const row = { subject: 'spend', spendingId: 'sp-lump', subId: null, roundNo: null, ym: null, amount: 100_500, date: '2026-12-14', source: 'agent', note: null }
  const { d: after } = await data({ actuals: [a({ subject: 'spend', spendingId: 'sp-lump', amount: 100_500 })] })
  const line = incomeLine({ table: 'actual_amount', op: 'insert', before: null, after: row }, d, after)!
  assert.match(line, /^New actual amount for spending "Spend sp-lump": 100,500 KRW on 2026-12-14 \(agent\); left over of 2026-11: /)
  assert.ok(line.includes(`${BEFORE.months[1].remainder.toLocaleString('en-US')} KRW → ${(BEFORE.months[1].remainder - 500).toLocaleString('en-US')} KRW`), line)
  const sub = incomeLine({ table: 'actual_amount', op: 'insert', before: null, after: { subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_600, source: 'receipt' } }, d, d)!
  assert.match(sub, /subscription "Sub s-acc" in 2026-11: 17,600 KRW \(receipt\); the transfer and the left over stay/)
})

test('a target\'s 남는 돈 on the money flow takes the actual difference of its account off (D-3)', async () => {
  const { leftHere } = await import('../../src/lib/flow-look')
  const subsNode = (st: ReturnType<typeof state>) => { const f = flowAt(st, '2026-11'); return { f, n: f.nodes.find((x) => x.kind === 'target' && x.accountId === 'subs')! } }
  const plain = subsNode(state())
  const paid = subsNode(state({ actuals: [a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_600 })] }))
  assert.equal(paid.n.amount, plain.n.amount) // the transfer stays
  assert.equal(leftHere(paid.f, paid.n)! - leftHere(plain.f, plain.n)!, -600)
  // no target: no 남는 돈
  assert.equal(leftHere(plain.f, plain.f.nodes.find((x) => x.kind === 'pay')!), null)
})

test('the dialog\'s figures: expected amount, where a difference goes and what changes, before → after (R-3, D-3, Q-7)', async () => {
  const { effectOf, expectedOf, goesTo, withAmount } = await import('../../src/lib/actuals')
  type St = Parameters<typeof effectOf>[2]
  const st = state() as unknown as St
  const sAcc = SUBS.find((x) => x.id === 's-acc')!
  // a subscription paid from an account a transfer fills: that account's 남는 돈, the left over stays
  const sub = { kind: 'sub' as const, sub: sAcc, ym: '2026-11' }
  assert.equal(expectedOf(sub, st), 17_000)
  assert.deepEqual(goesTo(sub, st), { kind: 'account', accountId: 'subs' })
  const e = effectOf(sub, 17_600, st)
  assert.equal(e.kind, 'account')
  if (e.kind === 'account') {
    assert.equal(e.diff, 600)
    assert.equal(e.before! - e.after!, 600)
  }
  assert.equal(monthMoney(withAmount(sub, 17_600, st), '2026-11').dist.remainder, BEFORE.months[1].remainder)
  // the salary (a receipt of 3,250,000 is there): replacing it moves the left over by the change
  const rc = { id: 'rc1', itemId: null, ym: '2026-11', amount: 3_250_000, date: '2026-11-25' }
  const sal = { kind: 'income' as const, itemId: null, ym: '2026-11', receipt: rc }
  assert.equal(expectedOf(sal, st), 3_200_000)
  const l = effectOf(sal, 3_200_000, st)
  assert.deepEqual(l.kind === 'left' && [l.ym, l.before - l.after], ['2026-11', 50_000])
  // back to 예상 (null): as with no receipt
  assert.equal(effectOf(sal, null, st).kind === 'left' && (effectOf(sal, null, st) as { after: number }).after, remainderOf(state({ incomeReceipts: [] }), '2026-11'))
  // an installment round off the left over: the month that counts it (December for round 2)
  const inst = SPENDINGS.find((x) => x.id === 'sp-inst')!
  const r2 = { kind: 'round' as const, spending: inst, round: inst.rounds[1]! }
  const rr = effectOf(r2, 201_000, st)
  assert.deepEqual(rr.kind === 'left' && [rr.ym, rr.after - rr.before], ['2026-11', -1_000])
})

test('a foreign charge\'s date field says the date is the day in the user\'s time zone (R-8)', async () => {
  const { foreignDateHint } = await import('../../src/lib/now')
  const { store } = await import('../../src/lib/store')
  const tz = store.preferences.timezone
  try {
    store.preferences.timezone = 'America/New_York'
    assert.match(foreignDateHint(), /America\/New_York \(UTC-0[45]:00\)/)
    store.preferences.timezone = ''
    assert.match(foreignDateHint(), /Asia\/Seoul \(UTC\+09:00\)/)
  } finally {
    store.preferences.timezone = tz
  }
})

test('a month\'s period with two charges: the actual is the month\'s total, its difference counted once (D-1, review 1 F-2)', async () => {
  // pay basis, pay day moved before a weekend: November runs 2026-10-23 → 2026-11-24 (33 days), so a monthly charge on
  // the 23rd falls in it twice
  const two = { ...SUBS[0]!, id: 's-23', name: 'Sub s-23', amount: 10_000, nextDate: '2026-10-23', accountId: 'subs' }
  // the subscription account's balance written down before both charges, so the projection moves by both
  const balances = state().balances.map((b) => (b.accountId === 'subs' ? { ...b, date: '2026-10-01' } : b))
  const over = (actuals: ActualAmount[] = []) => ({ settings: { ...state().settings, monthBasis: 'pay' as const, payShift: 'before' as const }, subscriptions: [...SUBS, two], balances, actuals })
  const row = (amount: number) => [a({ subject: 'sub', subId: 's-23', ym: '2026-11', amount })]
  const plain = state(over())
  assert.deepEqual(calc.periodOf('2026-11', ctxOf(plain)), { ym: '2026-11', start: '2026-10-23', end: '2026-11-24' })
  const subsEnds = (st: ReturnType<typeof state>) => projectAccount(ACCOUNTS.find((x) => x.id === 'subs')!, st, none, '2026-10', 4)!.map((p) => p.end)
  const overviewPays = async (actuals: ActualAmount[]) => {
    const { d, overview } = await data(over(actuals))
    return overview(d, '2026-11').payments.filter((p) => p.subscriptionId === 's-23').map((p) => [p.date, p.expectedKrw, p.actualKrw, p.diffKrw])
  }
  // the actual equals the month's expected sum (two charges of 10,000): nothing moves anywhere
  const same = state(over(row(20_000)))
  const line = monthActuals(same, '2026-11').subs.find((x) => x.sub.id === 's-23')!
  assert.deepEqual([line.dates, line.expected, line.actual, line.diff], [['2026-10-23', '2026-11-23'], 20_000, 20_000, 0])
  assert.deepEqual(flowAt(same, '2026-11').actualDiff, {})
  assert.deepEqual(monthActuals(same, '2026-11').accounts, {})
  assert.deepEqual(subsEnds(same), subsEnds(plain))
  assert.deepEqual(await overviewPays(row(20_000)), [['2026-10-23', 10_000, 10_000, 0], ['2026-11-23', 10_000, 10_000, 0]])
  // 25,000: the line, the money flow, the month's accounts and the balance all count a difference of 5,000, once
  const more = state(over(row(25_000)))
  const l2 = monthActuals(more, '2026-11').subs.find((x) => x.sub.id === 's-23')!
  assert.deepEqual([l2.expected, l2.actual, l2.diff], [20_000, 25_000, 5_000])
  assert.deepEqual(flowAt(more, '2026-11').actualDiff, { subs: 5_000 })
  assert.deepEqual(monthActuals(more, '2026-11').accounts, { subs: 5_000 })
  const moved = subsEnds(more).map((x, i) => x - subsEnds(plain)[i]!)
  assert.equal(moved.at(-1), -5_000, moved.join(','))
  // each charge shows its share, scaled by its expected amount; together they are the actual
  assert.deepEqual(await overviewPays(row(25_000)), [['2026-10-23', 10_000, 12_500, 2_500], ['2026-11-23', 10_000, 12_500, 2_500]])
  assert.deepEqual(['2026-10-23', '2026-11-23'].map((d) => calc.subChargeActual(more, two, d, ctxOf(more))), [12_500, 12_500])
})

test('the proposal preview: a subscription charged from the salary account moves the left over, and says so (Q-7, review 1 F-1)', async () => {
  const { incomeLine } = await import('../../server/preview')
  const payCard = { id: 'c-pay', name: 'Pay card', last4: '', accountId: 'pay', billingDay: 14 }
  const direct = { ...SUBS[0]!, id: 's-pay', name: 'Sub s-pay', amount: 12_000, nextDate: '2026-11-07', accountId: 'pay' }
  const onCard = { ...SUBS[0]!, id: 's-paycard', name: 'Sub s-paycard', amount: 8_000, nextDate: '2026-11-08', accountId: null, cardId: 'c-pay' }
  const over = (actuals: ActualAmount[] = []) => ({ subscriptions: [...SUBS, direct, onCard], cards: [...CARDS, payCard], actuals })
  const { d } = await data(over())
  const lineOf = async (subId: string, amount: number) => {
    const row = { subject: 'sub', subId, ym: '2026-11', amount, source: 'receipt' }
    const { d: after } = await data(over([a({ subject: 'sub', subId, ym: '2026-11', amount })]))
    return { line: incomeLine({ table: 'actual_amount', op: 'insert', before: null, after: row }, d, after)!, after }
  }
  const remainder = (x: typeof d, ym: string) => Math.round(monthMoney(x, ym).dist.remainder).toLocaleString('en-US')
  // paid straight from the pay account: November's left over, 500 less
  const p = await lineOf('s-pay', 12_500)
  assert.match(p.line, /^New actual amount for subscription "Sub s-pay" in 2026-11: 12,500 KRW \(receipt\); the transfer stays, the difference is the left over's \(it is charged from the account the salary comes into\): left over of 2026-11: /)
  assert.ok(p.line.includes(`${remainder(d, '2026-11')} KRW → ${remainder(p.after, '2026-11')} KRW`), p.line)
  assert.equal(monthMoney(p.after, '2026-11').dist.remainder - monthMoney(d, '2026-11').dist.remainder, -500)
  assert.doesNotMatch(p.line, /left over stay/)
  // with a card the pay account pays: the left over of the month of the card's bill (the same month the calc counts it in)
  const c = await lineOf('s-paycard', 7_700)
  const billed = MONTHS.filter((ym) => monthMoney(c.after, ym).dist.remainder !== monthMoney(d, ym).dist.remainder)
  assert.equal(billed.length, 1, billed.join(','))
  assert.ok(c.line.includes(`left over of ${billed[0]}: ${remainder(d, billed[0]!)} KRW → ${remainder(c.after, billed[0]!)} KRW`), c.line)
  // a subscription charged from an account a transfer fills: the left over stays (D-3)
  const s = await lineOf('s-acc', 17_600)
  assert.match(s.line, /; the transfer and the left over stay, only what stays in the account it is paid from changes\.$/)
})
