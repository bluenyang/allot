// spec 020 (0.1.10-rc.3) plan 1: actual amounts — what was really paid in place of the expected amount (R-1, R-2,
// D-1…D-4). No database: the calc over a made-up month (tests/unit/fixtures/actuals-month.ts), the request schemas and
// the resource's row rules. The API check (tests/api/actuals.mjs) writes them through the server.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import * as v from '../../server/validation'
import type { ActualAmount } from '../../src/data/types'
import * as calc from '../../src/lib/calc'
import {
  actualFor,
  actualLine,
  flowAt,
  incomeActualLine,
  monthActuals,
  monthMoney,
  outgoOf,
  ctxOf,
  projectAccount,
  roundActual,
  roundLine,
} from '../../src/lib/calc'
import {
  ACCOUNTS,
  CARDS,
  MONTHS,
  numbersOf,
  SPENDINGS,
  SUBS,
  state,
  type CalcLike,
} from './fixtures/actuals-month'

// server/ops.ts reads the database module: a URL that is never connected to (as tests/unit/api-docs.test.ts)
process.env.DATABASE_URL ??= 'postgres://nobody@127.0.0.1:1/none'
const { RESOURCES } = await import('../../server/ops')

/**
 * Every number of the fixture as the calc gave it before spec 020 (src/lib/calc.ts of commit efc800d, the commit before
 * the actuals were read): `numbersOf` run with that file. With no actual written down, every number must stay this.
 */
const BEFORE = JSON.parse(
  readFileSync(new URL('./fixtures/actuals-month.before.json', import.meta.url), 'utf8'),
)
const C = calc as unknown as CalcLike
const none: ReadonlySet<string> = new Set()
const a = (
  over: Partial<ActualAmount> & Pick<ActualAmount, 'subject' | 'amount'>,
): ActualAmount => ({ id: `a-${Math.random()}`, source: 'manual', ...over })
const remainderOf = (st: ReturnType<typeof state>, ym: string) => monthMoney(st, ym).dist.remainder
const transferOf = (st: ReturnType<typeof state>, ym: string) =>
  monthMoney(st, ym).transfer.transfer
const endsOf = (st: ReturnType<typeof state>, id: string) =>
  projectAccount(
    ACCOUNTS.find((x) => x.id === id)!,
    st,
    none,
    '2026-11',
    4,
  )!.map((p) => p.end)

test('an actual equal to the expected amount changes nothing, wherever it is (R-2)', () => {
  const same = state({
    actuals: [
      a({ subject: 'spend', spendingId: 'sp-lump', amount: 100_000 }),
      a({ subject: 'round', spendingId: 'sp-inst', roundNo: 2, amount: 200_000 }),
      a({ subject: 'spend', spendingId: 'sp-subs', amount: 30_000 }),
      a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_000 }),
      a({ subject: 'sub', subId: 's-usd', ym: '2026-11', amount: 30_360 }),
    ],
  })
  assert.deepEqual(numbersOf(C, same), BEFORE)
})

test("a lump-sum card spending's actual moves the left over of the month that counts it; the transfer stays (R-2, D-3)", () => {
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
  assert.deepEqual(
    endsOf(st, 'cardacc').slice(1),
    BEFORE.balances
      .find((b: [string]) => b[0] === 'cardacc')[1]
      .slice(1)
      .map((p: number[]) => p[3]),
  )
  // the left-over account gets 500 less in November and keeps that
  const rest = BEFORE.balances
    .find((b: [string]) => b[0] === 'rest')[1]
    .map((p: number[]) => p[3] - 500)
  assert.deepEqual(endsOf(st, 'rest'), rest)
})

test("an installment round's actual moves only its month's left over (R-2)", () => {
  const st = state({
    actuals: [a({ subject: 'round', spendingId: 'sp-inst', roundNo: 3, amount: 198_000 })],
  })
  assert.equal(remainderOf(st, '2026-12'), BEFORE.months[2].remainder + 2_000)
  assert.equal(remainderOf(st, '2026-11'), BEFORE.months[1].remainder)
  assert.equal(remainderOf(st, '2027-01'), BEFORE.months[3].remainder)
  // a 'spend' row is a lump sum's: on an installment it is not read
  assert.deepEqual(
    numbersOf(C, state({ actuals: [a({ subject: 'spend', spendingId: 'sp-inst', amount: 1 })] })),
    BEFORE,
  )
})

test("a lump sum reads its 'spend' row, else a 'round' row of round 1 (D-1)", () => {
  const lump = SPENDINGS.find((x) => x.id === 'sp-lump')!
  const spend = a({ subject: 'spend', spendingId: 'sp-lump', amount: 7 })
  const round = a({ subject: 'round', spendingId: 'sp-lump', roundNo: 1, amount: 8 })
  assert.equal(roundActual([round], lump, lump.rounds[0]!)?.amount, 8)
  assert.equal(roundActual([round, spend], lump, lump.rounds[0]!)?.amount, 7)
  const inst = SPENDINGS.find((x) => x.id === 'sp-inst')!
  assert.equal(
    roundActual(
      [a({ subject: 'round', spendingId: 'sp-inst', roundNo: 2, amount: 9 })],
      inst,
      inst.rounds[1]!,
    )?.amount,
    9,
  )
  assert.equal(
    roundActual(
      [a({ subject: 'round', spendingId: 'sp-inst', roundNo: 2, amount: 9 })],
      inst,
      inst.rounds[0]!,
    ),
    undefined,
  )
})

test("a subscription's actual moves only the account it leaves: not the transfer, not the left over (R-2, D-3)", () => {
  const st = state({
    actuals: [a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_600 })],
  })
  const got = numbersOf(C, st)
  // everything but the subscription account's balance is as before
  assert.deepEqual(
    { ...got, balances: got.balances.filter((b) => b[0] !== 'subs') },
    { ...BEFORE, balances: BEFORE.balances.filter((b: [string]) => b[0] !== 'subs') },
  )
  // that account pays 600 more on 11-03 and keeps that difference
  const before = BEFORE.balances
    .find((b: [string]) => b[0] === 'subs')[1]
    .map((p: number[]) => p[3])
  assert.deepEqual(
    endsOf(st, 'subs'),
    before.map((x: number) => x - 600),
  )
  // the money flow says how much less stays in it, and so does the month's line
  assert.deepEqual(flowAt(st, '2026-11').actualDiff, { subs: 600 })
  assert.deepEqual(flowAt(st, '2026-12').actualDiff, {})
  const m = monthActuals(st, '2026-11')
  const line = m.subs.find((x) => x.sub.id === 's-acc')!
  assert.deepEqual(
    [line.expected, line.actual, line.diff, line.confirmed],
    [17_000, 17_600, 600, true],
  )
  assert.deepEqual(m.accounts, { subs: 600 })
  assert.equal(m.leftOver, 50_000) // the salary's receipt only: the subscription does not move the left over
})

test("a subscription charged from the salary account (no transfer fills it): its difference is the left over's (Q-7)", () => {
  // one paid straight from the pay account, one with a card the pay account pays
  const payCard = { id: 'c-pay', name: 'Pay card', last4: '', accountId: 'pay', billingDay: 14 }
  const direct = {
    ...SUBS[0]!,
    id: 's-pay',
    name: 'Sub s-pay',
    amount: 12_000,
    nextDate: '2026-11-07',
    accountId: 'pay',
  }
  const onCard = {
    ...SUBS[0]!,
    id: 's-paycard',
    name: 'Sub s-paycard',
    amount: 8_000,
    nextDate: '2026-11-08',
    accountId: null,
    cardId: 'c-pay',
  }
  const base = (actuals: ActualAmount[] = []) =>
    state({ subscriptions: [...SUBS, direct, onCard], cards: [...CARDS, payCard], actuals })
  // an actual equal to the expected one: every number as with none
  assert.deepEqual(
    numbersOf(
      C,
      base([
        a({ subject: 'sub', subId: 's-pay', ym: '2026-11', amount: 12_000 }),
        a({ subject: 'sub', subId: 's-paycard', ym: '2026-11', amount: 8_000 }),
      ]),
    ),
    numbersOf(C, base()),
  )
  const st = base([
    a({ subject: 'sub', subId: 's-pay', ym: '2026-11', amount: 12_500 }),
    a({ subject: 'sub', subId: 's-paycard', ym: '2026-11', amount: 7_700 }),
  ])
  const plain = base()
  // the left over pays the difference: 500 more on the direct one in November, 300 less on the card one in its bill's month
  const moved = MONTHS.map((ym) => remainderOf(st, ym) - remainderOf(plain, ym))
  assert.ok(moved[1]! <= -500 + 300 && moved[1]! >= -500, moved.join(','))
  assert.equal(
    moved.reduce((x, y) => x + y, 0),
    -500 + 300,
    moved.join(','),
  )
  // no transfer changes, and the money flow keeps no difference on the pay account (it is the left over's)
  for (const ym of MONTHS) {
    assert.equal(transferOf(st, ym), transferOf(plain, ym), ym)
    assert.equal(flowAt(st, ym).actualDiff.pay, undefined, ym)
  }
  // the month's lines say where it goes, and the left over's change is the distribution's
  const m = monthActuals(st, '2026-11')
  const line = m.subs.find((x) => x.sub.id === 's-pay')!
  assert.deepEqual(
    [line.expected, line.actual, line.diff, line.offPay],
    [12_000, 12_500, 500, true],
  )
  assert.equal(m.subs.find((x) => x.sub.id === 's-acc')!.offPay, false)
  assert.equal(m.accounts.pay, undefined)
  for (const ym of MONTHS) {
    const plainM = monthActuals(plain, ym)
    assert.equal(
      monthActuals(st, ym).leftOver - plainM.leftOver,
      remainderOf(st, ym) - remainderOf(plain, ym),
      ym,
    )
  }
  // a subscription charged from an account a transfer fills keeps its difference there (D-3, unchanged)
  const subs = state({
    actuals: [a({ subject: 'sub', subId: 's-acc', ym: '2026-11', amount: 17_600 })],
  })
  assert.equal(remainderOf(subs, '2026-11'), BEFORE.months[1].remainder)
  assert.deepEqual(flowAt(subs, '2026-11').actualDiff, { subs: 600 })
})

test("a card subscription's actual leaves the card's paying account on the bill date (D-3)", () => {
  // USD 20 + 10% VAT at 1,380 = 30,360, charged 11-10, billed 12-14 from the card account
  const st = state({
    actuals: [a({ subject: 'sub', subId: 's-usd', ym: '2026-11', amount: 31_000 })],
  })
  const got = numbersOf(C, st)
  assert.deepEqual(got.months, BEFORE.months)
  const before = BEFORE.balances
    .find((b: [string]) => b[0] === 'cardacc')[1]
    .map((p: number[]) => p[3])
  assert.deepEqual(endsOf(st, 'cardacc'), [
    before[0],
    before[1] - 640,
    before[2] - 640,
    before[3] - 640,
  ])
  const diffs = MONTHS.map((ym) => flowAt(st, ym).actualDiff.cardacc ?? 0)
  assert.equal(
    diffs.reduce((x, y) => x + y, 0),
    640,
    diffs.join(','),
  )
})

test("a spending paid from the subscription account: the transfer sends the round's amount, the account pays the actual (D-3)", () => {
  const st = state({ actuals: [a({ subject: 'spend', spendingId: 'sp-subs', amount: 30_300 })] })
  const got = numbersOf(C, st)
  assert.deepEqual(got.months, BEFORE.months)
  assert.equal(transferOf(st, '2026-11'), 100_000)
  const before = BEFORE.balances
    .find((b: [string]) => b[0] === 'subs')[1]
    .map((p: number[]) => p[3])
  assert.deepEqual(
    endsOf(st, 'subs'),
    before.map((x: number) => x - 300),
  )
  assert.deepEqual(flowAt(st, '2026-11').actualDiff, { subs: 300 })
  const o = outgoOf(st, ctxOf(st)).find((x) => x.spending.id === 'sp-subs')!
  assert.deepEqual([o.amount, o.actual], [30_000, 30_300])
})

test('a paid round is confirmed at its round amount; an actual takes its place (D-4)', () => {
  const inst = SPENDINGS.find((x) => x.id === 'sp-inst')!
  const paid = inst.rounds[0]!
  const left = inst.rounds[1]!
  assert.deepEqual(roundLine(state(), inst, paid), {
    expected: 200_000,
    actual: 200_000,
    diff: 0,
    confirmed: true,
  })
  assert.deepEqual(roundLine(state(), inst, left), {
    expected: 200_000,
    actual: null,
    diff: 0,
    confirmed: false,
  })
  const rec = a({
    subject: 'round',
    spendingId: 'sp-inst',
    roundNo: 1,
    amount: 201_000,
    source: 'receipt',
    date: '2026-11-14',
  })
  const line = roundLine(state({ actuals: [rec] }), inst, paid)
  assert.deepEqual(
    [line.actual, line.diff, line.confirmed, line.record?.source],
    [201_000, 1_000, true, 'receipt'],
  )
  // the paid round's actual counts in its month (October: the pay before 11-14 is 10-25)
  assert.equal(
    remainderOf(state({ actuals: [rec] }), '2026-10'),
    BEFORE.months[0].remainder - 1_000,
  )
})

test('the month line by line: subscriptions, rounds and incomes, with what the actuals move (R-3)', () => {
  const st = state({ actuals: [a({ subject: 'spend', spendingId: 'sp-lump', amount: 100_500 })] })
  const m = monthActuals(st, '2026-11')
  // the subscriptions charged in November's period; a yearly one in December is not, a cancelled one is not charged
  assert.deepEqual(
    m.subs.map((x) => [x.sub.id, x.expected, x.confirmed]),
    [
      ['s-acc', 17_000, false],
      ['s-usd', 30_360, false],
      ['s-none', 9_900, false],
    ],
  )
  // the rounds November counts
  assert.deepEqual(
    m.rounds.map((x) => [x.spending.id, x.round.no, x.expected, x.actual, x.confirmed, x.from]),
    [
      ['sp-lump', 1, 100_000, 100_500, true, 'remainder'],
      ['sp-inst', 2, 200_000, null, false, 'remainder'],
      ['sp-split', 1, 50_000, null, false, 'remainder'],
      ['sp-subs', 1, 30_000, null, false, 'subs'],
    ],
  )
  // the salary's receipt (3,250,000 for 3,200,000) and the side income still expected
  assert.deepEqual(
    m.incomes.map((x) => [x.key, x.expected, x.actual, x.diff, x.confirmed]),
    [
      ['salary', 3_200_000, 3_250_000, 50_000, true],
      ['i-side', 200_000, null, 0, false],
    ],
  )
  assert.equal(m.leftOver, 50_000 - 500)
  assert.deepEqual(m.accounts, {})
  // the left over moved by exactly that from what it would be with nothing received and nothing paid differently
  const plain = state({ incomeReceipts: [] })
  assert.equal(remainderOf(st, '2026-11') - remainderOf(plain, '2026-11'), m.leftOver)
})

test('a line: expected, actual, difference, confirmed (R-3)', () => {
  assert.deepEqual(actualLine(1_000, undefined), {
    expected: 1_000,
    actual: null,
    diff: 0,
    confirmed: false,
  })
  const rec = a({ subject: 'sub', subId: 's', ym: '2026-11', amount: 900 })
  assert.deepEqual(actualLine(1_000, rec), {
    expected: 1_000,
    actual: 900,
    diff: -100,
    confirmed: true,
    record: rec,
  })
  assert.deepEqual(incomeActualLine({ expected: 10, received: null }), {
    expected: 10,
    actual: null,
    diff: 0,
    confirmed: false,
  })
  assert.deepEqual(incomeActualLine({ expected: 10, received: 0 }), {
    expected: 10,
    actual: 0,
    diff: -10,
    confirmed: true,
  })
})

test('the request body: no new limit — amount 0 or more, any date or none, the source kept (Q-2, R-1)', () => {
  const ok = (x: unknown) => v.actual.safeParse(x)
  for (const date of [undefined, null, '1990-01-01', '2099-12-31']) {
    const r = ok({
      subject: 'sub',
      subId: 's1',
      ym: '2026-11',
      amount: 0,
      ...(date === undefined ? {} : { date }),
    })
    assert.ok(r.success, String(date))
  }
  for (const source of ['receipt', 'manual', 'agent'] as const) {
    const r = ok({ subject: 'round', spendingId: 'sp', roundNo: 2, amount: 1, source })
    assert.equal(r.success && r.data.source, source)
  }
  assert.equal(ok({ subject: 'spend', spendingId: 'sp', amount: 1 }).success, true)
  // the key of its subject is needed (the same message whatever is missing)
  for (const body of [
    { subject: 'sub', ym: '2026-11' },
    { subject: 'sub', subId: 's1' },
    { subject: 'spend' },
    { subject: 'round', spendingId: 'sp' },
  ]) {
    const r = ok({ ...body, amount: 1 })
    assert.equal(r.success, false, JSON.stringify(body))
    assert.equal(r.error!.issues[0]!.message, 'actualKeyReq')
  }
  // the amount rule is the received amount's (an existing rule): whole KRW, not negative
  assert.equal(ok({ subject: 'spend', spendingId: 'sp', amount: -1 }).success, false)
  assert.equal(ok({ subject: 'spend', spendingId: 'sp', amount: 1.5 }).success, false)
})

test("the row written: only its subject's key, the source only when sent (an update keeps the saved one) (D-1)", () => {
  const toRow = RESOURCES.actuals.toRow!
  assert.deepEqual(
    toRow(
      v.actual.parse({
        subject: 'round',
        spendingId: 'sp',
        roundNo: 2,
        subId: 'other',
        ym: '2026-11',
        amount: 5,
        note: '',
      }) as never,
      null,
    ),
    {
      subject: 'round',
      spendingId: 'sp',
      roundNo: 2,
      subId: null,
      ym: null,
      amount: 5,
      date: null,
      note: null,
    },
  )
  assert.deepEqual(
    toRow(
      v.actual.parse({
        subject: 'sub',
        subId: 's1',
        ym: '2026-11',
        spendingId: 'x',
        roundNo: 1,
        amount: 5,
        date: '2026-11-03',
        source: 'agent',
        note: 'n',
      }) as never,
      null,
    ),
    {
      subject: 'sub',
      subId: 's1',
      ym: '2026-11',
      spendingId: null,
      roundNo: null,
      amount: 5,
      date: '2026-11-03',
      note: 'n',
      source: 'agent',
    },
  )
  // a create for a key that is saved goes to that row (the resource knows how to find it)
  assert.equal(typeof RESOURCES.actuals.sameKey, 'function')
})

test("an income receipt's source: optional, kept when sent, not written when left out (D-2)", () => {
  const body = { itemId: null, ym: '2026-11', amount: 3_250_000 }
  assert.equal(v.incomeReceipt.safeParse(body).success, true)
  const toRow = RESOURCES['income-receipts'].toRow!
  assert.equal('source' in toRow(v.incomeReceipt.parse(body) as never, null), false)
  assert.equal(
    toRow(v.incomeReceipt.parse({ ...body, source: 'receipt' }) as never, null).source,
    'receipt',
  )
})

// ---------- the MCP read tools and the proposal preview (R-6) ----------
const data = async (over: Parameters<typeof state>[0] = {}) => {
  const { overview, incomeView, subscriptionList, spendingList } =
    await import('../../server/mcp/views')
  const d = {
    ...state(over),
    events: [],
    checks: [],
    debts: [],
    remainderSplit: [],
    holidaySets: [],
    preferences: { timezone: 'Asia/Seoul' },
  }
  return { d, overview, incomeView, subscriptionList, spendingList }
}
