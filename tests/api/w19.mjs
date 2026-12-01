// API check for spec 019 S-30 (0.1.10-rc.2, W-19, the user's rule "이거 같은 통장으로 입출금은 안되게 해봐."): no target
// sends to the account the salary comes into. Fake data only; U is made here and deleted at the end.
//   node tests/api/w19.mjs api         (any test server: :15174, or the disposable stack)
//   refuse     a target written with the pay account as its account is refused (400, nothing saved) on every write
//              path: POST and PUT /api/targets, POST /api/batch, and an MCP proposal (propose_changes, which applies
//              the changes in a transaction it rolls back); a target with another account, or none, is taken as before
//   settings   choosing as the pay account an account a target points to is taken (never refused) and unlinks that
//              target in the same change set; one revert brings both back; a save that keeps the pay account unlinks nothing
// Exit 0 only if every check passed.
import { arm, cleanupStep, disarm, failures, ok, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
const part = process.argv[2] ?? 'api'
if (!['api'].includes(part)) throw new Error('usage: w19.mjs api')

function client() {
  let cookie = ''
  const api = async (method, path, body, headers = {}) => {
    // a header given as '' is left out (an MCP call: no cookie, no Origin)
    const all = Object.fromEntries(Object.entries({ 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}), ...headers }).filter(([, v]) => v !== ''))
    const res = await fetch(BASE + path, {
      method, redirect: 'manual',
      headers: all,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const set = res.headers.getSetCookie?.() ?? []
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ')
    const text = await res.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { json = text }
    return { status: res.status, json, text }
  }
  api.signIn = (email, password) => api('POST', '/api/auth/sign-in/email', { email, password })
  return api
}
const PASS = 'w19-pass-12345'
const made = []
const A = client()
const U = client()
let mainErr = null
try {
  const sa = await A.signIn(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  ok(sa.status === 200, `admin sign-in ${sa.status}`)
  if (failures()) process.exit(1)
  arm()
  const email = `w19-u-${Date.now()}@example.com`
  const cu = await A('POST', '/api/auth/admin/create-user', { email, password: PASS, name: 'W19 u', role: 'user' })
  ok(cu.status === 200, `create u → ${cu.status}`)
  made.push({ id: cu.json.user.id, email })
  ok((await U.signIn(email, PASS)).status === 200, 'u signs in')
  const accOf = async (name) => (await U('POST', '/api/accounts', { name, role: '', inflow: '', outflow: '' })).json.id
  const salary = await accOf('W19 salary')
  const rent = await accOf('W19 rent')
  ok(!!salary && !!rent, 'two accounts')
  const st0 = (await U('GET', '/api/state')).json
  ok((await U('PUT', '/api/settings', { ...st0.settings, netPay: 3_000_000, payAccountId: salary })).status === 200, 'the salary comes into W19 salary')
  const targets = async () => (await U('GET', '/api/state')).json.targets

  // ── refuse ──
  const rest = await U('POST', '/api/targets', { name: 'W19 rest', kind: 'remainder' })
  const fixed = await U('POST', '/api/targets', { name: 'W19 rent', kind: 'fixed', accountId: rent, amountMode: 'amount' })
  ok(rest.status === 201 && fixed.status === 201, `a target with no account and one with another account are taken → ${rest.status} ${fixed.status}`)
  const before = JSON.stringify(await targets())
  const postPay = await U('POST', '/api/targets', { name: 'W19 kept', kind: 'fixed', accountId: salary, amountMode: 'amount' })
  ok(postPay.status === 400 && /월급 받는 통장|salary comes into/.test(postPay.json?.error ?? ''), `POST a target on the pay account → ${postPay.status} ${postPay.json?.error ?? ''}`)
  for (const [name, id, body] of [['the remainder target', rest.json.id, { name: 'W19 rest', kind: 'remainder', accountId: salary }], ['a fixed target', fixed.json.id, { name: 'W19 rent', kind: 'fixed', accountId: salary, amountMode: 'amount' }]]) {
    const r = await U('PUT', `/api/targets/${id}`, body)
    ok(r.status === 400, `PUT ${name} onto the pay account → ${r.status}`)
  }
  const batch = await U('POST', '/api/batch', { ops: [
    { resource: 'targets', action: 'create', data: { name: 'W19 batch', kind: 'fixed', accountId: rent, amountMode: 'amount' } },
    { resource: 'targets', action: 'update', id: fixed.json.id, data: { name: 'W19 rent', kind: 'fixed', accountId: salary, amountMode: 'amount' } },
  ] })
  ok(batch.status === 400, `POST /api/batch with a target onto the pay account → ${batch.status} ${JSON.stringify(batch.json)}`)
  ok(JSON.stringify(await targets()) === before, 'nothing of the refused writes was saved (the batch\'s first create neither)')
  // an MCP proposal: refused when it is made, and not stored
  const key = await U('POST', '/api/keys', { name: 'w19-chat', expiresInDays: 1, write: true, confirm: 'chat' })
  ok(key.status === 201 && !!key.json?.key, `a write key → ${key.status}`)
  const rpc = (name, args) => U('POST', '/api/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${key.json.key}`, cookie: '', origin: '' })
  const pr = await rpc('propose_changes', { changes: [{ resource: 'targets', action: 'update', id: fixed.json.id, data: { name: 'W19 rent', kind: 'fixed', accountId: salary, amountMode: 'amount' } }] })
  const refused = !!pr.json?.error || pr.json?.result?.isError === true
  ok(refused && /salary comes into|월급 받는 통장/.test(pr.text), `an MCP proposal putting a target on the pay account is refused (${pr.text.slice(0, 160)})`)
  const pending = (await U('GET', '/api/proposals?status=pending')).json ?? []
  ok(pending.length === 0, `no proposal is stored (${pending.length})`)
  const fine = await rpc('propose_changes', { changes: [{ resource: 'targets', action: 'update', id: fixed.json.id, data: { name: 'W19 rent 2', kind: 'fixed', accountId: rent, amountMode: 'amount' } }] })
  ok(!fine.json?.error && fine.json?.result?.isError !== true, 'an MCP proposal with another account is taken as before')
  ok(JSON.stringify(await targets()) === before, 'the targets are as they were')

  // ── settings ──
  const st1 = (await U('GET', '/api/state')).json
  const moved = await U('PUT', '/api/settings', { ...st1.settings, payAccountId: rent })
  ok(moved.status === 200 && moved.json?.payAccountId === rent, `choosing as the pay account an account a target points to is not refused → ${moved.status}`)
  const after = await targets()
  ok(after.find((x) => x.id === fixed.json.id)?.accountId === null && after.find((x) => x.id === rest.json.id)?.accountId === null, `that target is unlinked (${JSON.stringify(after.map((x) => [x.name, x.accountId]))})`)
  const set = (await U('GET', '/api/changes?limit=1')).json?.[0]
  const tables = (set?.changes ?? []).map((c) => c.tableName).sort()
  ok(JSON.stringify(tables) === JSON.stringify(['allocation_target', 'settings']), `one change set holds the settings and the unlinked target (${tables})`)
  const rv = await U('POST', `/api/changes/${set?.id}/revert`)
  const back = await targets()
  ok(rv.status === 200 && (await U('GET', '/api/state')).json.settings.payAccountId === salary && back.find((x) => x.id === fixed.json.id)?.accountId === rent, `one revert brings both back → ${rv.status}`)
  const keep = await U('PUT', '/api/settings', { ...st1.settings, netPay: 3_100_000 })
  ok(keep.status === 200 && (await targets()).find((x) => x.id === fixed.json.id)?.accountId === rent, 'a settings save that keeps the pay account unlinks nothing')
} catch (e) {
  mainErr = e
  threw(e)
} finally {
  disarm()
  for (const u of made) await cleanupStep(`delete ${u.email}`, async () => {
    const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
    ok(r.status === 204, `cleanup: delete ${u.email} → ${r.status}`)
  })
}
console.log(failures() ? `${failures()} FAILED` : 'all checks passed')
process.exit(failures() || mainErr ? 1 : 0)
