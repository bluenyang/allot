// API check for spec 027 R-3 (0.2.1): the tag colour of a bank account and an outgo card — each of the eight names and
// none are stored and read back; anything else is refused (a new field: nothing taken before is refused); left out, an
// account keeps it and an outgo card clears it (as each one's icon); another user cannot see it.
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/tag-color.mjs
// A is the test account; B a second account A creates through the admin API and deletes at the end. Every row made is
// removed in `finally`. Run it on the throwaway test server only. Exit code 0 only when every check passed.
import { arm, cleanupStep, disarm, failures, ok, settle, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://localhost:15174'
const MARK = 'E2E-tag-color'
const NAMES = ['rose', 'plum', 'sky', 'lime', 'yellow', 'olive', 'brown', 'slate']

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
const sa = await A('POST', '/api/auth/sign-in/email', {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
})
const bEmail = `e2e-tag-${Date.now()}@example.com`
const bPw = `e2e-tag-${Math.random().toString(36).slice(2)}-Pw1`
const bMade = await A('POST', '/api/auth/admin/create-user', {
  email: bEmail,
  password: bPw,
  name: 'E2E tag B',
  role: 'user',
})
const bId = bMade.json?.user?.id
const sb = await B('POST', '/api/auth/sign-in/email', { email: bEmail, password: bPw })
ok(
  sa.status === 200 && bMade.status === 200 && sb.status === 200,
  `sign-in A ${sa.status}, create B ${bMade.status}, sign-in B ${sb.status}`,
)
if (failures()) {
  if (bId) await A('DELETE', `/api/admin/users/${bId}`, { confirmEmail: bEmail })
  process.exit(1)
}
const state = async (c = A) => (await c('GET', '/api/state')).json
const made = [] // [path, id]
arm()
try {
  const acc = await A('POST', '/api/accounts', {
    name: `${MARK}-acc`,
    role: '',
    inflow: '',
    outflow: '',
  })
  ok(acc.status === 201, `an account without a colour → ${acc.status}`)
  made.push(['/api/accounts', acc.json.id])
  const accRow = async () => (await state()).accounts.find((a) => a.id === acc.json.id)
  ok((await accRow()).color === null || (await accRow()).color === undefined, 'it has no colour')
  for (const color of NAMES) {
    const r = await A('PUT', `/api/accounts/${acc.json.id}`, { ...(await accRow()), color })
    ok(r.status === 200, `account colour ${color} → ${r.status}`)
    ok((await accRow()).color === color, `it reads back as ${color}`)
  }
  // left out: an account keeps the saved colour
  const { color: _c, id: _i, ...noColor } = await accRow()
  ok(
    (await A('PUT', `/api/accounts/${acc.json.id}`, noColor)).status === 200,
    'account saved without color',
  )
  ok((await accRow()).color === 'slate', 'an account keeps its colour when the body leaves it out')
  ok(
    (await A('PUT', `/api/accounts/${acc.json.id}`, { ...(await accRow()), color: null }))
      .status === 200 && (await accRow()).color === null,
    'null clears it',
  )
  for (const [label, color] of [
    ['a name not in the list', 'red'],
    ['upper case', 'Rose'],
    ['a hex colour', '#ff0000'],
    ['an empty string', ''],
    ['a number', 3],
  ]) {
    const r = await A('PUT', `/api/accounts/${acc.json.id}`, { ...(await accRow()), color })
    ok(r.status === 400, `account colour: ${label} → ${r.status} (want 400)`)
  }
  ok((await accRow()).color === null, 'a refused colour leaves the stored one')

  const oc = await A('POST', '/api/outgo-cards', {
    kind: 'general',
    name: `${MARK}-oc`,
    sourceAccountId: acc.json.id,
    items: [],
    color: 'plum',
  })
  ok(oc.status === 201 && oc.json.color === 'plum', `an outgo card with colour plum → ${oc.status}`)
  made.unshift(['/api/outgo-cards', oc.json.id])
  const ocRow = async () => (await state()).outgoCards.find((c) => c.id === oc.json.id)
  ok((await ocRow()).color === 'plum', 'it reads back as plum')
  const { color: _oc, id: _oi, ...ocNoColor } = await ocRow()
  ok(
    (await A('PUT', `/api/outgo-cards/${oc.json.id}`, { ...ocNoColor, items: [] })).status === 200,
    'outgo card saved without color',
  )
  ok(
    (await ocRow()).color === null,
    'an outgo card clears its colour when the body leaves it out (as its icon)',
  )
  const bad = await A('PUT', `/api/outgo-cards/${oc.json.id}`, {
    ...(await ocRow()),
    items: [],
    color: 'teal',
  })
  ok(bad.status === 400, `outgo card colour teal → ${bad.status} (want 400)`)

  // isolation: B never sees A's rows
  const sB = await state(B)
  ok(
    !JSON.stringify([sB.accounts, sB.outgoCards]).includes(MARK),
    "B's state holds none of A's coloured rows",
  )
} catch (e) {
  threw(e)
} finally {
  disarm()
  for (const [path, id] of made)
    await cleanupStep(`delete ${path}/${id}`, async () => {
      const r = await A('DELETE', `${path}/${id}`)
      ok(r.status === 204 || r.status === 404, `cleanup ${path} → ${r.status}`)
    })
  settle()
  if (bId)
    await cleanupStep('delete B', async () => {
      const r = await A('DELETE', `/api/admin/users/${bId}`, { confirmEmail: bEmail })
      ok(r.status === 200 || r.status === 204, `delete B → ${r.status}`)
    })
  const left = await state()
  ok(
    !JSON.stringify([left.accounts, left.outgoCards]).includes(MARK),
    'no E2E-tag-color rows left for A',
  )
}
console.log(failures() ? `FAILED: ${failures()} check(s)` : 'ALL PASS')
process.exit(failures() ? 1 : 0)
