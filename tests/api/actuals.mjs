// API check for spec 020 (0.1.10-rc.3) plan 1: actual amounts (/api/actuals, D-1) and the source of a receipt (D-2) —
// create, the second write for the same key changing the first (no refusal, Q-2), an update moved onto another row's key,
// no new limit (any date or none, amount 0), what it is for must be one of the user's rows, the delete of a spending
// taking its actual amounts and its revert bringing them back, a delete and its revert (예상 again, then 확인됨), and
// isolation from a second user.
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/actuals.mjs
// A is the test account (an admin); B is a second account A creates through the admin API (e2e-… @example.com) and
// deletes at the end. Every row made is removed in `finally`; the change history stays, so run it on the throwaway
// test server only. Exit code 0 only when every check passed.
import { arm, cleanupStep, disarm, failures, ok, settle, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://localhost:15174'
const MARK = 'E2E-actuals'
const YM = '2090-01'

function client() {
  let cookie = ''
  return async function api(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: { 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = res.headers.getSetCookie?.() ?? []
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ')
    const text = await res.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = text
    }
    return { status: res.status, json }
  }
}
const A = client()
const B = client()
const made = [] // [client, path, id]
const track = (c, path, r) => {
  if (r.status === 201 && r.json?.id && !made.some((m) => m[2] === r.json.id))
    made.push([c, path, r.json.id])
  return r
}
const sa = await A('POST', '/api/auth/sign-in/email', {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
})
const bEmail = `e2e-actuals-${Date.now()}@example.com`
const bPw = `e2e-actuals-${Math.random().toString(36).slice(2)}-Pw1`
const bMade = await A('POST', '/api/auth/admin/create-user', {
  email: bEmail,
  password: bPw,
  name: 'E2E actuals B',
  role: 'user',
})
const bId = bMade.json?.user?.id
const sb = await B('POST', '/api/auth/sign-in/email', { email: bEmail, password: bPw })
ok(
  sa.status === 200 && bMade.status === 200 && sb.status === 200,
  `sign-in A ${sa.status}, create B ${bMade.status}, sign-in B ${sb.status}`,
)
if (failures()) {
  if (bId) {
    const r = await A('DELETE', `/api/admin/users/${bId}`, { confirmEmail: bEmail })
    console.log(`cleanup: delete B → ${r.status}`)
  }
  process.exit(1)
}

const state = async () => (await A('GET', '/api/state')).json
arm()
try {
  const post = (c, path, body) => c('POST', path, body).then((r) => track(c, path, r))
  const round = (no, date, amount) => ({ no, date, amount, state: 'left', edited: false })
  const spending = (over) => ({
    name: MARK,
    category: 'other',
    bought: '2090-01-10',
    amount: 50000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'lump',
    payBy: 'salary',
    count: 1,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: null,
    refillFrom: null,
    rounds: [round(1, '2090-01-10', 50000)],
    ...over,
  })

  // what the actuals are for
  const sub = await post(A, '/api/subscriptions', {
    name: MARK,
    category: 'other',
    plan: 'p',
    amount: 17000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    nextDate: '2090-01-05',
    path: 'direct',
    verified: false,
    note: '',
  })
  const lump = await post(A, '/api/spendings', spending({}))
  const split = await post(
    A,
    '/api/spendings',
    spending({
      name: `${MARK}-split`,
      amount: 60000,
      how: 'split',
      count: 2,
      interval: 'monthly',
      rounds: [round(1, '2090-01-15', 30000), round(2, '2090-02-15', 30000)],
    }),
  )
  ok(
    sub.status === 201 && lump.status === 201 && split.status === 201,
    `subscription, lump sum and split → ${sub.status} ${lump.status} ${split.status}`,
  )

  // create; a second write for the same key changes the first (no refusal)
  const a1 = await post(A, '/api/actuals', {
    subject: 'sub',
    subId: sub.json.id,
    ym: YM,
    amount: 17600,
    date: '2090-01-05',
    source: 'agent',
    note: MARK,
  })
  ok(
    a1.status === 201 &&
      a1.json.amount === 17600 &&
      a1.json.source === 'agent' &&
      a1.json.subId === sub.json.id &&
      a1.json.ym === YM &&
      a1.json.spendingId === null &&
      a1.json.roundNo === null,
    `actual of the subscription's month → ${a1.status} ${JSON.stringify(a1.json)}`,
  )
  const a1again = await post(A, '/api/actuals', {
    subject: 'sub',
    subId: sub.json.id,
    ym: YM,
    amount: 17700,
    note: MARK,
  })
  ok(
    (a1again.status === 201 || a1again.status === 200) &&
      a1again.json.id === a1.json.id &&
      a1again.json.amount === 17700,
    `the same key again → ${a1again.status}, the same row with the new amount (${a1again.json?.id === a1.json.id ? 'same id' : 'another id'})`,
  )
  ok(
    a1again.json.source === 'agent' && a1again.json.date === null,
    `left out: the source stays (${a1again.json.source}), the date is cleared (${a1again.json.date})`,
  )
  const st1 = await state()
  ok(
    st1.actuals.filter((x) => x.subId === sub.json.id).length === 1,
    'one row for that key in /api/state',
  )
  // another month of the same subscription is another row
  const a1feb = await post(A, '/api/actuals', {
    subject: 'sub',
    subId: sub.json.id,
    ym: '2090-02',
    amount: 17000,
    note: MARK,
  })
  ok(
    a1feb.status === 201 && a1feb.json.id !== a1.json.id,
    `the next month → ${a1feb.status}, its own row`,
  )

  // a lump sum ('spend') and a round; the fields of another subject are not stored
  const a2 = await post(A, '/api/actuals', {
    subject: 'spend',
    spendingId: lump.json.id,
    roundNo: 5,
    ym: YM,
    subId: sub.json.id,
    amount: 50500,
    source: 'receipt',
    note: MARK,
  })
  ok(
    a2.status === 201 &&
      a2.json.spendingId === lump.json.id &&
      a2.json.roundNo === null &&
      a2.json.ym === null &&
      a2.json.subId === null &&
      a2.json.source === 'receipt',
    `actual of a lump sum, other subjects' fields not stored → ${a2.status} ${JSON.stringify(a2.json)}`,
  )
  const r1 = await post(A, '/api/actuals', {
    subject: 'round',
    spendingId: split.json.id,
    roundNo: 1,
    amount: 29000,
    note: MARK,
  })
  const r2 = await post(A, '/api/actuals', {
    subject: 'round',
    spendingId: split.json.id,
    roundNo: 2,
    amount: 31000,
    note: MARK,
  })
  ok(
    r1.status === 201 && r2.status === 201 && r1.json.source === 'manual' && r1.json.roundNo === 1,
    `actuals of rounds 1 and 2 → ${r1.status} ${r2.status}, source left out = ${r1.json?.source}`,
  )

  // no new limit: any date or none, amount 0
  for (const [label, body] of [
    ['amount 0', { amount: 0 }],
    ['a date long before', { amount: 1, date: '1990-01-01' }],
    ['a date long after', { amount: 1, date: '2199-12-31' }],
    ['no date', { amount: 1, date: null }],
  ]) {
    const r = await A('PUT', `/api/actuals/${r2.json.id}`, {
      subject: 'round',
      spendingId: split.json.id,
      roundNo: 2,
      ...body,
    })
    ok(r.status === 200 && r.json.id === r2.json.id, `actual: ${label} → ${r.status} (want 200)`)
  }

  // refused: what it is for is not the user's or not there; the key of its subject missing; the existing rules of an amount and a date
  for (const [label, body] of [
    [
      'a subscription that does not exist',
      { subject: 'sub', subId: 'no-such-sub', ym: YM, amount: 1 },
    ],
    [
      'a spending that does not exist',
      { subject: 'spend', spendingId: 'no-such-spending', amount: 1 },
    ],
    [
      'a round that is not there',
      { subject: 'round', spendingId: split.json.id, roundNo: 9, amount: 1 },
    ],
    ['no month for a subscription', { subject: 'sub', subId: sub.json.id, amount: 1 }],
    ['no round number', { subject: 'round', spendingId: split.json.id, amount: 1 }],
    ['an unknown subject', { subject: 'other', amount: 1 }],
    ['a negative amount', { subject: 'spend', spendingId: lump.json.id, amount: -1 }],
    ['a bad date', { subject: 'spend', spendingId: lump.json.id, amount: 1, date: '2090-02-30' }],
    [
      'an unknown source',
      { subject: 'spend', spendingId: lump.json.id, amount: 1, source: 'bank' },
    ],
  ]) {
    const r = await post(A, '/api/actuals', body)
    ok(r.status === 400, `actual: ${label} → ${r.status} (want 400)`)
  }

  // an update moved onto another row's key: that row takes the body, the one named goes
  const moved = await A('PUT', `/api/actuals/${r1.json.id}`, {
    subject: 'round',
    spendingId: split.json.id,
    roundNo: 2,
    amount: 30500,
    note: MARK,
  })
  ok(
    moved.status === 200 && moved.json.id === r2.json.id && moved.json.amount === 30500,
    `round 1's row moved onto round 2 → ${moved.status}, answered with round 2's row`,
  )
  const st2 = await state()
  ok(
    !st2.actuals.some((x) => x.id === r1.json.id) &&
      st2.actuals.filter((x) => x.spendingId === split.json.id).length === 1,
    "round 1's row is gone, round 2 has one row",
  )

  // delete = back to expected; the revert brings it back
  const del = await A('DELETE', `/api/actuals/${a2.json.id}`)
  ok(del.status === 204, `delete the lump sum's actual → ${del.status}`)
  const set1 = (await A('GET', '/api/changes?limit=1')).json[0]
  const rv1 = await A('POST', `/api/changes/${set1.id}/revert`)
  ok(rv1.status === 200, `revert the delete → ${rv1.status} ${JSON.stringify(rv1.json)}`)
  ok(
    (await state()).actuals.some(
      (x) => x.id === a2.json.id && x.amount === 50500 && x.source === 'receipt',
    ),
    'the revert brought the actual back as it was',
  )

  // a spending's delete takes its actual amounts (logged); its revert brings both back
  const delSp = await A('DELETE', `/api/spendings/${split.json.id}`)
  ok(delSp.status === 204, `delete the split spending → ${delSp.status}`)
  ok(
    !(await state()).actuals.some((x) => x.spendingId === split.json.id),
    "the spending's actual went with it",
  )
  const set2 = (await A('GET', '/api/changes?limit=1')).json[0]
  ok(
    set2.changes.some((c) => c.tableName === 'actual_amount' && c.op === 'delete'),
    "the change set logs the actual's delete",
  )
  const rv2 = await A('POST', `/api/changes/${set2.id}/revert`)
  ok(rv2.status === 200, `revert the spending's delete → ${rv2.status}`)
  const st3 = await state()
  ok(
    st3.spendings.some((x) => x.id === split.json.id) &&
      st3.actuals.some((x) => x.id === r2.json.id),
    'the revert brought the spending and its actual back',
  )

  // the receipts' source (D-2): left out = manual; sent = kept; an update that leaves it out keeps it
  const rc = await post(A, '/api/income-receipts', {
    itemId: null,
    ym: YM,
    amount: 3000000,
    note: MARK,
  })
  ok(
    rc.status === 201 && rc.json.source === 'manual',
    `receipt without a source → ${rc.status} ${rc.json?.source}`,
  )
  const rcR = await A('PUT', `/api/income-receipts/${rc.json.id}`, {
    itemId: null,
    ym: YM,
    amount: 3000000,
    note: MARK,
    source: 'receipt',
  })
  ok(
    rcR.status === 200 && rcR.json.source === 'receipt',
    `receipt with source receipt → ${rcR.status} ${rcR.json?.source}`,
  )
  const rcKeep = await A('PUT', `/api/income-receipts/${rc.json.id}`, {
    itemId: null,
    ym: YM,
    amount: 3100000,
    note: MARK,
  })
  ok(
    rcKeep.status === 200 && rcKeep.json.source === 'receipt' && rcKeep.json.amount === 3100000,
    `an update without the source keeps it → ${rcKeep.json?.source}`,
  )

  // isolation: B sees, changes and points at none of it
  const bState = (await B('GET', '/api/state')).json
  ok(
    Array.isArray(bState.actuals) &&
      ![a1.json.id, a2.json.id, r2.json.id].some((id) => JSON.stringify(bState).includes(id)),
    "B's state has none of A's actual amounts",
  )
  const bPut = await B('PUT', `/api/actuals/${a1.json.id}`, {
    subject: 'sub',
    subId: sub.json.id,
    ym: YM,
    amount: 1,
  })
  ok(
    bPut.status === 404 || bPut.status === 400,
    `B PUT /api/actuals/<A's id> → ${bPut.status} (want 404 or 400)`,
  )
  const bDel = await B('DELETE', `/api/actuals/${a1.json.id}`)
  ok(bDel.status === 404, `B DELETE /api/actuals/<A's id> → ${bDel.status} (want 404)`)
  for (const [label, body] of [
    ["A's subscription", { subject: 'sub', subId: sub.json.id, ym: YM, amount: 1 }],
    ["A's spending", { subject: 'spend', spendingId: lump.json.id, amount: 1 }],
    ["A's round", { subject: 'round', spendingId: split.json.id, roundNo: 2, amount: 1 }],
  ]) {
    const r = await post(B, '/api/actuals', body)
    ok(r.status === 400, `B's actual pointing at ${label} → ${r.status} (want 400)`)
  }
  ok(
    (await state()).actuals.find((x) => x.id === a1.json.id)?.amount === 17700,
    "A's actual is unchanged",
  )
} catch (e) {
  threw(e)
} finally {
  disarm()
  // the actual amounts and receipts first, then the spendings and the subscription (they take their actuals; a 404 is fine)
  const order = (p) => (p.includes('actuals') || p.includes('receipts') ? 0 : 1)
  for (const [c, path, id] of [...made].sort((x, y) => order(x[1]) - order(y[1]))) {
    await cleanupStep(`delete ${path}/${id}`, async () => {
      const r = await c('DELETE', `${path}/${id}`)
      ok(r.status === 204 || r.status === 404, `cleanup ${path} → ${r.status}`)
    })
  }
  settle()
  if (bId)
    await cleanupStep('delete B', async () => {
      const r = await A('DELETE', `/api/admin/users/${bId}`, { confirmEmail: bEmail })
      ok(r.status === 200 || r.status === 204, `delete B → ${r.status}`)
    })
  const left = await state()
  ok(
    !JSON.stringify([
      left.subscriptions,
      left.spendings,
      left.actuals,
      left.incomeReceipts,
    ]).includes(MARK),
    'no E2E-actuals rows left for A',
  )
}
console.log(failures() ? `FAILED: ${failures()} check(s)` : 'ALL PASS')
process.exit(failures() ? 1 : 0)
