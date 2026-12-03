// 0.1.10 UI rebuild (수입): what the old income page worked out inline, now pure functions in src/lib/income-page.ts —
// the confirmed and still-expected sums with their counts, the receipts of a line and their last date, the six months of
// the difference, the day a new 기타 수입 starts on. Synthetic data, no database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { IncomeExtra, IncomeItem, IncomeReceipt, Settings } from '../../src/data/types'
import { incomeAt, type MonthState } from '../../src/lib/calc'
import { averageDiff, incomeFigures, incomeHistory, incomeLedger, lastDate, newExtraDate, receiptsOf } from '../../src/lib/income-page'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25 }
const item = (over: Partial<IncomeItem>): IncomeItem => ({ id: 'i1', name: 'Side', cycle: 'monthly', month: null, day: 10, amount: 200_000, accountId: null, ...over })
let n = 0
const rc = (over: Partial<IncomeReceipt>): IncomeReceipt => ({ id: `r${++n}`, itemId: null, ym: '2026-11', amount: 0, date: null, ...over })
const ex = (over: Partial<IncomeExtra>): IncomeExtra => ({ id: `x${++n}`, date: '2026-11-05', name: 'Once', amount: 0, ...over })
const st = (over: Partial<MonthState> = {}) => ({ settings: S, incomes: [], incomeReceipts: [], incomeExtras: [], cards: [], ...over }) as unknown as MonthState

test('incomeFigures: confirmed = received + once-only, still expected = lines not received; the counts', () => {
  const s = st({
    incomes: [item({ id: 'a' }), item({ id: 'b', amount: 50_000 }), item({ id: 'y', cycle: 'yearly', month: 3, day: 1, amount: 900_000 })],
    // two receipts for the salary add up; one for `a`
    incomeReceipts: [rc({ amount: 1_000_000 }), rc({ amount: 2_100_000 }), rc({ itemId: 'a', amount: 180_000 })],
    incomeExtras: [ex({ amount: 45_000 })],
  })
  const at = incomeAt(s, '2026-11')
  const f = incomeFigures(at)
  assert.equal(f.got, 3_100_000 + 180_000 + 45_000)
  assert.equal(f.est, 50_000, 'only b is still expected')
  assert.equal(f.regular, 3, 'salary, a, b (the yearly one is of March)')
  assert.equal(f.confirmed, 2)
  assert.equal(f.waiting, 1)
  assert.equal(f.extras, 1)
  // confirmed + still expected is what the month counts
  assert.equal(f.got + f.est, at.total)
})

test('incomeFigures: a line with nothing expected and nothing received is not waiting', () => {
  const f = incomeFigures(incomeAt(st({ settings: { ...S, netPay: 0 } }), '2026-11'))
  assert.deepEqual([f.got, f.est, f.regular, f.confirmed, f.waiting], [0, 0, 0, 0, 0])
})

test('receiptsOf and lastDate: one line in one month; the latest date written, null when none has one', () => {
  const s = { incomeReceipts: [rc({ amount: 1, date: '2026-11-25' }), rc({ amount: 2, date: null }), rc({ amount: 3, date: '2026-11-27' }), rc({ itemId: 'a', amount: 4, date: '2026-11-30' }), rc({ ym: '2026-10', amount: 5 })] }
  const mine = receiptsOf(s, null, '2026-11')
  assert.deepEqual(mine.map((r) => r.amount), [1, 2, 3])
  assert.equal(lastDate(mine), '2026-11-27')
  assert.equal(lastDate(receiptsOf(s, null, '2026-10')), null)
  assert.deepEqual(receiptsOf({}, null, '2026-11'), [])
})

test('incomeHistory: six months ending at the month, each incomeAt\'s expected, total and difference', () => {
  const s = st({ incomeReceipts: [rc({ ym: '2026-09', amount: 2_900_000 }), rc({ ym: '2026-11', amount: 3_050_000 })] })
  const h = incomeHistory(s, '2026-11')
  assert.deepEqual(h.map((x) => x.ym), ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'])
  assert.deepEqual(h.map((x) => x.diff), [0, 0, 0, -100_000, 0, 50_000])
  for (const x of h) assert.deepEqual([x.expected, x.total, x.diff], [incomeAt(s, x.ym).expected, incomeAt(s, x.ym).total, incomeAt(s, x.ym).diff])
  // across a year
  assert.deepEqual(incomeHistory(s, '2027-02', 3).map((x) => x.ym), ['2026-12', '2027-01', '2027-02'])
})

test('newExtraDate: today in this month, else the first day of the month\'s period', () => {
  assert.equal(newExtraDate('2026-11', '2026-11', '2026-11-14', '2026-11-01'), '2026-11-14')
  assert.equal(newExtraDate('2026-12', '2026-11', '2026-11-14', '2026-11-25'), '2026-11-25')
})

test('incomeHistory: a month is written when a receipt or a once-only income is in it', () => {
  const s = st({ incomeReceipts: [rc({ ym: '2026-09', amount: 2_900_000 })], incomeExtras: [ex({ date: '2026-10-03', amount: 10_000 })] })
  assert.deepEqual(incomeHistory(s, '2026-11', 3).map((x) => x.written), [true, true, false])
})

test('incomeLedger: the months newest first, the lines that expect or got something, their receipts and last date, the extras', () => {
  const s = st({
    incomes: [item({ id: 'a' }), item({ id: 'y', cycle: 'yearly', month: 3, day: 1, amount: 900_000 })],
    incomeReceipts: [rc({ ym: '2026-11', amount: 1_000_000, date: '2026-11-25' }), rc({ ym: '2026-11', amount: 2_000_000, date: '2026-11-26' }), rc({ ym: '2026-10', itemId: 'y', amount: 50_000 })],
    incomeExtras: [ex({ date: '2026-11-05', amount: 45_000 })],
  })
  const l = incomeLedger(s, '2026-11', 2)
  assert.deepEqual(l.map((m) => m.ym), ['2026-11', '2026-10'])
  const nov = l[0]!
  assert.deepEqual(nov.lines.map((x) => [x.key, x.itemId, x.expected, x.received]), [['salary', null, 3_000_000, 3_000_000], ['a', 'a', 200_000, null]])
  assert.equal(nov.lines[0]!.receipts.length, 2)
  assert.equal(nov.lines[0]!.got, '2026-11-26')
  assert.equal(nov.extras.length, 1)
  // a yearly income of another month shows where something was written for it, with nothing expected
  assert.deepEqual(l[1]!.lines.map((x) => [x.key, x.expected, x.received]), [['salary', 3_000_000, null], ['a', 200_000, null], ['y', 0, 50_000]])
  // nothing expected and nothing written: no line
  assert.deepEqual(incomeLedger(st({ settings: { ...S, netPay: 0 } }), '2026-11', 1)[0]!.lines, [])
})

test('averageDiff: the written months before the last, rounded; null when none', () => {
  assert.deepEqual(averageDiff([{ diff: 100, written: true }, { diff: 0, written: false }, { diff: -51, written: true }, { diff: 999, written: true }]), { avg: 25, n: 2 })
  assert.equal(averageDiff([{ diff: 5, written: false }, { diff: 7, written: true }]), null)
  assert.equal(averageDiff([]), null)
})
