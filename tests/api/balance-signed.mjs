// API check for spec 026 R-1 (0.2.1): a balance record takes a balance below zero (an overdraft) and keeps every value it
// took before; what it refused before it still refuses (a deposit below zero, a fraction, past the integer column).
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/balance-signed.mjs
// The records are written on one of the test account's accounts with a date far ahead (2090), read back, changed and
// deleted; every record made is removed in `finally`. Run it on the throwaway test server only. Exit 0 only when every
// check passed.
import { arm, cleanupStep, disarm, failures, ok, settle, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://localhost:15174'
const NOTE = 'E2E-balance-signed'
const INT_MAX = 2_147_483_647

let cookie = ''
async function api(method, path, body) {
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
const sa = await api('POST', '/api/auth/sign-in/email', {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
})
ok(sa.status === 200, `sign-in → ${sa.status}`)
const state = async () => (await api('GET', '/api/state')).json
const acc = (await state())?.accounts?.[0]
ok(!!acc, 'the test account has an account to write on')
if (failures()) process.exit(1)

const made = []
const body = (over) => ({
  accountId: acc.id,
  date: '2090-01-10',
  amount: 0,
  deposit: null,
  note: NOTE,
  ...over,
})
const post = async (over) => {
  const r = await api('POST', '/api/balances', body(over))
  if (r.status === 201 && r.json?.id) made.push(r.json.id)
  return r
}
const stored = async (id) => (await state()).balances.find((b) => b.id === id)

arm()
try {
  // below zero: taken, stored and read back as sent
  const neg = await post({ amount: -150000 })
  ok(neg.status === 201, `a balance of −150,000 → ${neg.status} (want 201)`)
  ok((await stored(neg.json.id))?.amount === -150000, 'it reads back as −150,000')
  const put = await api('PUT', `/api/balances/${neg.json.id}`, {
    ...body({ amount: -1 }),
    id: neg.json.id,
  })
  ok(put.status === 200, `changed to −1 → ${put.status} (want 200)`)
  ok((await stored(neg.json.id))?.amount === -1, 'it reads back as −1')
  // the ends of the integer column, both ways, and what was taken before
  for (const amount of [-INT_MAX, 0, 1, 2_500_000, INT_MAX]) {
    const r = await post({ amount })
    ok(r.status === 201, `a balance of ${amount} → ${r.status} (want 201)`)
    ok((await stored(r.json.id))?.amount === amount, `${amount} reads back as sent`)
  }
  const dep = await post({ amount: -5000, deposit: 30000 })
  ok(dep.status === 201, `below zero with money put in → ${dep.status} (want 201)`)
  ok((await stored(dep.json.id))?.deposit === 30000, 'its deposit reads back')
  // still refused, as before
  for (const [label, over] of [
    ['past the column below', { amount: -INT_MAX - 1 }],
    ['past the column above', { amount: INT_MAX + 1 }],
    ['a fraction', { amount: -1.5 }],
    ['not a number', { amount: '-100' }],
    ['a deposit below zero', { amount: 1000, deposit: -1 }],
  ]) {
    const r = await post(over)
    ok(r.status === 400, `${label} → ${r.status} (want 400)`)
  }
} catch (e) {
  threw(e)
} finally {
  disarm()
  for (const id of made)
    await cleanupStep(`delete balance ${id}`, async () => {
      const r = await api('DELETE', `/api/balances/${id}`)
      ok(r.status === 204 || r.status === 404, `cleanup balance → ${r.status}`)
    })
  settle()
  const left = (await state()).balances.filter((b) => b.note === NOTE)
  ok(left.length === 0, 'no E2E-balance-signed records left')
}
console.log(failures() ? `FAILED: ${failures()} check(s)` : 'ALL PASS')
process.exit(failures() ? 1 : 0)
