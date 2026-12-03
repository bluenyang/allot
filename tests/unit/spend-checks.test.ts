// spec 022 R-4, R-7 (지출): the month card's sums (이달 빠짐 · 확인됨 · 아직 예상, by 일반 / 할부 / 구독) and the 확인할 것
// list (an actual that differs from the expected amount; a past charge or round with nothing written down), read from the
// month's lines (`monthActuals`). No database: made-up lines, and the actuals fixture month for the whole path.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ActualAmount, Spending, SpendingRound, Subscription } from '../../src/data/types'
import { actualLine, monthActuals, type RoundActual, type SubActual } from '../../src/lib/calc'
import { lineAmount, spendChecks, spendSummary } from '../../src/lib/spend-checks'
import { state } from './fixtures/actuals-month'

const rec = (amount: number): ActualAmount => ({ id: `a${amount}`, subject: 'sub', subId: 'x', ym: '2026-11', amount, source: 'manual' })
const subOf = (id: string, name = id) => ({ id, name } as Subscription)
const spendOf = (id: string, how: Spending['how'], name = id) => ({ id, name, how } as Spending)
const roundOf = (no: number, date: string, amount: number, st: SpendingRound['state'] = 'left'): SpendingRound => ({ no, date, amount, state: st, edited: false })
const subLine = (id: string, dates: string[], expected: number, actual?: number): SubActual =>
  ({ ...actualLine(expected, actual === undefined ? undefined : rec(actual)), sub: subOf(id), ym: '2026-11', dates, offPay: false })
const roundLine = (id: string, how: Spending['how'], r: SpendingRound, actual?: number): RoundActual =>
  ({ ...actualLine(r.amount, actual === undefined ? undefined : rec(actual), r.state === 'paid'), spending: spendOf(id, how), round: r, ym: '2026-11', from: 'remainder', accountId: null })

test('a line counts its actual amount once confirmed, else its expected amount', () => {
  assert.equal(lineAmount(subLine('a', ['2026-11-03'], 10_000)), 10_000)
  assert.equal(lineAmount(subLine('a', ['2026-11-03'], 10_000, 10_500)), 10_500)
  // a round marked paid with nothing written down is confirmed at its own amount
  assert.equal(lineAmount(roundLine('p', 'installment', roundOf(1, '2026-11-14', 200_000, 'paid'))), 200_000)
})

test('the month\'s sums by kind, and confirmed + expected = total', () => {
  const m = {
    subs: [subLine('s1', ['2026-11-03'], 17_000, 17_000), subLine('s2', ['2026-11-10'], 30_000, 30_360), subLine('s3', ['2026-11-28'], 9_900)],
    rounds: [
      roundLine('lump', 'lump', roundOf(1, '2026-11-08', 14_650)),
      roundLine('lump2', 'lump', roundOf(1, '2026-11-19', 50_000), 50_000),
      roundLine('inst', 'installment', roundOf(7, '2026-11-28', 150_000)),
      roundLine('buf', 'buffer', roundOf(1, '2026-11-25', 100_000, 'paid')),
    ],
  }
  const s = spendSummary(m)
  assert.deepEqual(s.general, { n: 2, sum: 64_650 })
  assert.deepEqual(s.inst, { n: 2, sum: 250_000 })
  assert.deepEqual(s.subs, { n: 3, sum: 57_260 })
  assert.equal(s.total, 64_650 + 250_000 + 57_260)
  assert.equal(s.confirmed, 17_000 + 30_360 + 50_000 + 100_000)
  assert.equal(s.expected, 14_650 + 150_000 + 9_900)
  assert.equal(s.confirmed + s.expected, s.total)
  // an empty month
  assert.deepEqual(spendSummary({ subs: [], rounds: [] }), { general: { n: 0, sum: 0 }, inst: { n: 0, sum: 0 }, subs: { n: 0, sum: 0 }, total: 0, confirmed: 0, expected: 0 })
})

test('확인할 것: an actual that differs, then a past line with nothing written down; a future one or a same amount is no check', () => {
  const m = {
    subs: [
      subLine('same', ['2026-11-02'], 3_300, 3_300), // written down, same amount: nothing
      subLine('fx', ['2026-11-05'], 29_400, 29_640), // written down, differs: diff
      subLine('later', ['2026-11-27'], 10_900), // not yet charged: nothing
      subLine('due', ['2026-11-20', '2026-11-04'], 5_000), // its first charge has passed: missing (dated by the first)
      subLine('free', ['2026-11-01'], 0), // nothing expected: never missing
    ],
    rounds: [
      roundLine('book', 'lump', roundOf(1, '2026-11-08', 14_650)), // passed, none written: missing
      roundLine('today', 'split', roundOf(2, '2026-11-25', 50_000)), // today counts as passed
      roundLine('paid', 'installment', roundOf(3, '2026-11-14', 200_000, 'paid')), // paid mark: confirmed, no record: nothing
      roundLine('less', 'lump', roundOf(1, '2026-11-19', 50_000), 48_000), // differs: diff
    ],
  }
  const c = spendChecks(m, '2026-11-25')
  assert.deepEqual(c.map((x) => [x.kind, x.name, x.date]), [
    ['diff', 'fx', '2026-11-05'],
    ['diff', 'less', '2026-11-19'],
    ['missing', 'due', '2026-11-04'],
    ['missing', 'book', '2026-11-08'],
    ['missing', 'today', '2026-11-25'],
  ])
  const fx = c[0]!
  assert.equal(fx.expected, 29_400)
  assert.equal(fx.actual, 29_640)
  assert.equal(fx.diff, 240)
  assert.equal(fx.line.kind, 'sub')
  const book = c.find((x) => x.name === 'book')!
  assert.equal(book.actual, null)
  assert.equal(book.line.kind === 'round' && book.line.round.round.no, 1)
  // keys are unique per line
  assert.equal(new Set(c.map((x) => x.key)).size, c.length)
})

test('the fixture month through monthActuals: sums and checks follow what is written down', () => {
  const ym = '2026-11'
  const before = monthActuals(state(), ym)
  const s0 = spendSummary(before)
  // the month's lines are exactly the ones monthActuals lists
  assert.equal(s0.general.n + s0.inst.n, before.rounds.length)
  assert.equal(s0.subs.n, before.subs.length)
  assert.equal(s0.confirmed + s0.expected, s0.total)
  // every past, unwritten line is a check at the month's end; nothing differs yet
  const end = spendChecks(before, '2026-12-31')
  assert.ok(end.every((c) => c.kind === 'missing'))
  assert.equal(end.length, [...before.subs, ...before.rounds].filter((l) => !l.confirmed && l.expected > 0).length)
  // before anything is due there is nothing to check
  assert.deepEqual(spendChecks(before, '2026-09-01'), [])
  // an actual for the account subscription that differs: confirmed, counted at the actual, and a diff check
  const line = before.subs.find((x) => x.sub.id === 's-acc')!
  const after = monthActuals(state({ actuals: [{ id: 'w', subject: 'sub', subId: 's-acc', ym, amount: line.expected + 700, source: 'manual' }] }), ym)
  const s1 = spendSummary(after)
  assert.equal(s1.total, s0.total + 700)
  assert.equal(s1.confirmed, s0.confirmed + line.expected + 700)
  const diff = spendChecks(after, '2026-12-31').filter((c) => c.kind === 'diff')
  assert.deepEqual(diff.map((c) => [c.name, c.diff]), [[line.sub.name, 700]])
})
