// API check for spec 019 S-30 (0.1.10-rc.2, W-19, the user's rule "이거 같은 통장으로 입출금은 안되게 해봐."): no target
// sends to the account the salary comes into. Fake data only; U is made here and deleted at the end.
//   node tests/api/w19.mjs api         (any test server: :15174, or the disposable stack)
//   bash scripts/test-server/disposable.sh <log> node tests/api/w19.mjs migration   (writes the database directly)
//   refuse     a target written with the pay account as its account is refused (400, nothing saved) on every write
//              path: POST and PUT /api/targets, POST /api/batch, and an MCP proposal (propose_changes, which applies
//              the changes in a transaction it rolls back); a target with another account is taken as before (none: refused since W-20, S-34)
//   settings   choosing as the pay account an account a target points to is taken (never refused) and unlinks that
//              target in the same change set; one revert brings both back; a save that keeps the pay account unlinks nothing
//   revert     (review rc2-r8 F-1) a revert that would leave a target on the pay account — (a) the revert of a target's
//              unlink after its account became the pay account, (b) the revert of a pay account move after a target was
//              linked to the old one — is taken, and the target is unlinked in the revert's set
//   migration  0059 on data as it was before W-19 (a fixed target and the remainder target linked to the pay account,
//              written as the user under forced row-level security, their logged rows naming it): the numbers the
//              screens read (the split, the left over, three months, and every account's projected balance, worked out
//              from /api/state with src/lib/calc.ts) are the same after; the targets and their logged rows name no
//              account; a change set logged before the upgrade still reverts; a plain update without an owner writes
//              nothing
// Exit 0 only if every check passed.
import { readFileSync } from 'node:fs'

import { arm, cleanupStep, disarm, failures, ok, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
const part = process.argv[2] ?? 'api'
if (!['api', 'migration'].includes(part)) throw new Error('usage: w19.mjs api|migration')
let sql = null
if (part === 'migration') {
  const url = new URL(process.env.DATABASE_URL ?? 'postgres://missing')
  if (url.hostname !== '127.0.0.1' || url.port !== '15183') {
    console.log(
      'FAIL the migration part writes the database directly: it runs only on the disposable database (127.0.0.1:15183)',
    )
    process.exit(2)
  }
  sql = (await import('postgres')).default(process.env.DATABASE_URL, {
    max: 1,
    onnotice: () => {},
  })
}
const MIGRATION = readFileSync(
  new URL('../../apps/api/drizzle/0059_target_off_pay_account.sql', import.meta.url),
  'utf8',
)

function client() {
  let cookie = ''
  const api = async (method, path, body, headers = {}) => {
    // a header given as '' is left out (an MCP call: no cookie, no Origin)
    const all = Object.fromEntries(
      Object.entries({
        'content-type': 'application/json',
        origin: BASE,
        ...(cookie ? { cookie } : {}),
        ...headers,
      }).filter(([, v]) => v !== ''),
    )
    const res = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: all,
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
  const cu = await A('POST', '/api/auth/admin/create-user', {
    email,
    password: PASS,
    name: 'W19 u',
    role: 'user',
  })
  ok(cu.status === 200, `create u → ${cu.status}`)
  made.push({ id: cu.json.user.id, email })
  ok((await U.signIn(email, PASS)).status === 200, 'u signs in')
  const accOf = async (name) =>
    (await U('POST', '/api/accounts', { name, role: '', inflow: '', outflow: '' })).json.id
  const salary = await accOf('W19 salary')
  const rent = await accOf('W19 rent')
  ok(!!salary && !!rent, 'two accounts')
  const st0 = (await U('GET', '/api/state')).json
  ok(
    (await U('PUT', '/api/settings', { ...st0.settings, netPay: 3_000_000, payAccountId: salary }))
      .status === 200,
    'the salary comes into W19 salary',
  )
  const targets = async () => (await U('GET', '/api/state')).json.targets
  if (part === 'migration') await migration(salary, rent)
  else await apiPart(salary, rent, targets)
} catch (e) {
  mainErr = e
  threw(e)
} finally {
  disarm()
  for (const u of made)
    await cleanupStep(`delete ${u.email}`, async () => {
      const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
      ok(r.status === 204, `cleanup: delete ${u.email} → ${r.status}`)
    })
  await sql?.end()
}
console.log(failures() ? `${failures()} FAILED` : 'all checks passed')
process.exit(failures() || mainErr ? 1 : 0)

async function apiPart(salary, rent, targets) {
  // ── refuse ──
  const restAcc = (
    await U('POST', '/api/accounts', { name: 'W19 rest acc', role: '', inflow: '', outflow: '' })
  ).json.id
  const rest = await U('POST', '/api/targets', {
    name: 'W19 rest',
    kind: 'remainder',
    accountId: restAcc,
  })
  const fixed = await U('POST', '/api/targets', {
    name: 'W19 rent',
    kind: 'fixed',
    accountId: rent,
    amountMode: 'amount',
  })
  ok(
    rest.status === 201 && fixed.status === 201,
    `the remainder target and a fixed target on another account are taken (spec 019 S-34: no target without an account since W-20) → ${rest.status} ${fixed.status}`,
  )
  const before = JSON.stringify(await targets())
  const postPay = await U('POST', '/api/targets', {
    name: 'W19 kept',
    kind: 'fixed',
    accountId: salary,
    amountMode: 'amount',
  })
  ok(
    postPay.status === 400 && /월급 받는 통장|salary comes into/.test(postPay.json?.error ?? ''),
    `POST a target on the pay account → ${postPay.status} ${postPay.json?.error ?? ''}`,
  )
  for (const [name, id, body] of [
    [
      'the remainder target',
      rest.json.id,
      { name: 'W19 rest', kind: 'remainder', accountId: salary },
    ],
    [
      'a fixed target',
      fixed.json.id,
      { name: 'W19 rent', kind: 'fixed', accountId: salary, amountMode: 'amount' },
    ],
  ]) {
    const r = await U('PUT', `/api/targets/${id}`, body)
    ok(r.status === 400, `PUT ${name} onto the pay account → ${r.status}`)
  }
  const batch = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'targets',
        action: 'create',
        data: { name: 'W19 batch', kind: 'fixed', accountId: rent, amountMode: 'amount' },
      },
      {
        resource: 'targets',
        action: 'update',
        id: fixed.json.id,
        data: { name: 'W19 rent', kind: 'fixed', accountId: salary, amountMode: 'amount' },
      },
    ],
  })
  ok(
    batch.status === 400,
    `POST /api/batch with a target onto the pay account → ${batch.status} ${JSON.stringify(batch.json)}`,
  )
  ok(
    JSON.stringify(await targets()) === before,
    "nothing of the refused writes was saved (the batch's first create neither)",
  )
  // an MCP proposal: refused when it is made, and not stored
  const key = await U('POST', '/api/keys', {
    name: 'w19-chat',
    expiresInDays: 1,
    write: true,
    confirm: 'chat',
  })
  ok(key.status === 201 && !!key.json?.key, `a write key → ${key.status}`)
  const rpc = (name, args) =>
    U(
      'POST',
      '/api/mcp',
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
      {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${key.json.key}`,
        cookie: '',
        origin: '',
      },
    )
  const pr = await rpc('propose_changes', {
    changes: [
      {
        resource: 'targets',
        action: 'update',
        id: fixed.json.id,
        data: { name: 'W19 rent', kind: 'fixed', accountId: salary, amountMode: 'amount' },
      },
    ],
  })
  const refused = !!pr.json?.error || pr.json?.result?.isError === true
  ok(
    refused && /salary comes into|월급 받는 통장/.test(pr.text),
    `an MCP proposal putting a target on the pay account is refused (${pr.text.slice(0, 160)})`,
  )
  const pending = (await U('GET', '/api/proposals?status=pending')).json ?? []
  ok(pending.length === 0, `no proposal is stored (${pending.length})`)
  const fine = await rpc('propose_changes', {
    changes: [
      {
        resource: 'targets',
        action: 'update',
        id: fixed.json.id,
        data: { name: 'W19 rent 2', kind: 'fixed', accountId: rent, amountMode: 'amount' },
      },
    ],
  })
  ok(
    !fine.json?.error && fine.json?.result?.isError !== true,
    'an MCP proposal with another account is taken as before',
  )
  ok(JSON.stringify(await targets()) === before, 'the targets are as they were')

  // ── settings ──
  const st1 = (await U('GET', '/api/state')).json
  const moved = await U('PUT', '/api/settings', { ...st1.settings, payAccountId: rent })
  ok(
    moved.status === 200 && moved.json?.payAccountId === rent,
    `choosing as the pay account an account a target points to is not refused → ${moved.status}`,
  )
  const after = await targets()
  ok(
    after.find((x) => x.id === fixed.json.id)?.accountId === null &&
      after.find((x) => x.id === rest.json.id)?.accountId === restAcc,
    `that target is unlinked, the other keeps its own account (${JSON.stringify(after.map((x) => [x.name, x.accountId]))})`,
  )
  const set = (await U('GET', '/api/changes?limit=1')).json?.[0]
  const tables = (set?.changes ?? []).map((c) => c.tableName).sort()
  ok(
    JSON.stringify(tables) === JSON.stringify(['allocation_target', 'settings']),
    `one change set holds the settings and the unlinked target (${tables})`,
  )
  const rv = await U('POST', `/api/changes/${set?.id}/revert`)
  const back = await targets()
  ok(
    rv.status === 200 &&
      (await U('GET', '/api/state')).json.settings.payAccountId === salary &&
      back.find((x) => x.id === fixed.json.id)?.accountId === rent,
    `one revert brings both back → ${rv.status}`,
  )
  const keep = await U('PUT', '/api/settings', { ...st1.settings, netPay: 3_100_000 })
  ok(
    keep.status === 200 &&
      (await targets()).find((x) => x.id === fixed.json.id)?.accountId === rent,
    'a settings save that keeps the pay account unlinks nothing',
  )

  // ── revert (review rc2-r8 F-1): a revert never leaves a target on the pay account; it is not refused for it ──
  const lastSet = async () => (await U('GET', '/api/changes?limit=1')).json?.[0]
  const tgBody = (accountId) => ({
    name: 'W19 rent',
    kind: 'fixed',
    accountId,
    amountMode: 'amount',
  })
  const settingsNow = async () => (await U('GET', '/api/state')).json.settings
  // (a) the target leaves the account X, X becomes the pay account, then the move is reverted (since W-20 the target
  // moves to another account: none is refused, spec 019 S-34)
  ok(
    (await U('PUT', `/api/targets/${fixed.json.id}`, tgBody(restAcc))).status === 200,
    '(a) the target leaves rent (for another account)',
  )
  const sA = await lastSet()
  ok(
    (await U('PUT', '/api/settings', { ...(await settingsNow()), payAccountId: rent })).status ===
      200,
    '(a) rent becomes the pay account (no target on it)',
  )
  const rvA = await U('POST', `/api/changes/${sA?.id}/revert`)
  const afterA = (await targets()).find((x) => x.id === fixed.json.id)
  const setA = await lastSet()
  ok(
    rvA.status === 200 && afterA?.accountId === null,
    `(a) the revert is taken and leaves the target off the pay account → ${rvA.status} ${JSON.stringify(afterA?.accountId)}`,
  )
  ok(
    (setA?.changes ?? [])
      .filter((c) => c.tableName === 'allocation_target')
      .map((c) => c.after?.accountId)
      .join(',') === `${rent},`,
    `(a) the revert's set logs the link written back and the unlink (${JSON.stringify((setA?.changes ?? []).map((c) => [c.tableName, c.after?.accountId]))})`,
  )
  // (b) the pay account moves A → B, a target is linked to A, then the move is reverted
  ok(
    (await U('PUT', '/api/settings', { ...(await settingsNow()), payAccountId: salary })).status ===
      200,
    '(b) the pay account is W19 salary',
  )
  ok(
    (await U('PUT', '/api/settings', { ...(await settingsNow()), payAccountId: rent })).status ===
      200,
    '(b) … then rent',
  )
  const sB = await lastSet()
  ok(
    (await U('PUT', `/api/targets/${fixed.json.id}`, tgBody(salary))).status === 200,
    '(b) the target is linked to W19 salary (not the pay account now)',
  )
  const rvB = await U('POST', `/api/changes/${sB?.id}/revert`)
  const afterB = (await targets()).find((x) => x.id === fixed.json.id)
  ok(
    rvB.status === 200 &&
      (await settingsNow()).payAccountId === salary &&
      afterB?.accountId === null,
    `(b) the revert brings the pay account back and unlinks the target → ${rvB.status} ${JSON.stringify(afterB?.accountId)}`,
  )
}

async function migration(salary, rent) {
  const calc = await import('@allot/core/calc.ts')
  const uid = made[0].id
  const save = (
    await U('POST', '/api/accounts', {
      name: 'W19 save',
      role: '',
      inflow: '',
      outflow: '',
      group: 'saving',
      amount: 300_000,
    })
  ).json.id
  const now = new Date()
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const keep = (
    await U('POST', '/api/targets', {
      name: 'W19 keep',
      kind: 'fixed',
      accountId: rent,
      amountMode: 'amount',
    })
  ).json.id
  const rentT = (
    await U('POST', '/api/targets', {
      name: 'W19 rent',
      kind: 'fixed',
      accountId: rent,
      amountMode: 'amount',
    })
  ).json.id
  const rest = (
    await U('POST', '/api/targets', { name: 'W19 rest', kind: 'remainder', accountId: rent })
  ).json.id
  const ph = await U('POST', '/api/phases', {
    label: '',
    name: 'W19 phase',
    from: '2020-01',
    to: null,
    amounts: { [keep]: 200_000, [rentT]: 700_000 },
  })
  const xf = await U('POST', '/api/transfers', {
    name: 'W19 to save',
    fromAccountId: salary,
    toAccountId: save,
    amount: 100_000,
    day: 27,
    fromYm: ym,
    stopYm: null,
  })
  const bal = await Promise.all(
    [salary, rent, save].map((a) =>
      U('POST', '/api/balances', { accountId: a, date: `${ym}-01`, amount: 1_000_000, note: '' }),
    ),
  )
  ok(
    !!keep &&
      !!rentT &&
      !!rest &&
      ph.status === 201 &&
      xf.status === 201 &&
      bal.every((r) => r.status === 201),
    'the data: three targets, a phase, a transfer out of the pay account, three balances',
  )
  // as before W-19: the kept target and the remainder target linked to the pay account, and their logged rows naming it
  // (written as the user: row-level security is forced, so a write without the owner touches nothing)
  const [role] = await sql`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`
  ok(
    role && !role.rolsuper && !role.rolbypassrls,
    `the role is no superuser and does not bypass row-level security (${JSON.stringify(role)})`,
  )
  const blind =
    await sql`update allocation_target set account_id = ${salary} where id in (${keep}, ${rest})`
  ok(
    blind.count === 0,
    `a plain update without an owner writes ${blind.count} rows (row-level security hides them)`,
  )
  await sql.begin(async (q) => {
    await q`select set_config('app.user_id', ${uid}, true)`
    const w =
      await q`update allocation_target set account_id = ${salary} where user_id = ${uid} and id in (${keep}, ${rest})`
    const l =
      await q`update change_log set after = jsonb_set(after, '{accountId}', to_jsonb(${salary}::text)) where user_id = ${uid} and table_name = 'allocation_target' and after->>'id' in (${keep}, ${rest})`
    ok(
      w.count === 2 && l.count === 2,
      `two targets and their logged rows linked to the pay account (${w.count}, ${l.count})`,
    )
  })
  const months = [0, 1, 2].map((k) => calc.addYm(ym, k))
  const numbers = (st) => ({
    months: months.map((m) => {
      const x = calc.monthMoney(st, m)
      return [m, x.dist.rows.map((r) => [r.key, r.amount]), x.dist.remainder]
    }),
    balances: st.accounts.map((a) => [
      a.name,
      (calc.projectAccount(a, st, new Set(), ym, 3) ?? []).map((p) => [
        p.ym,
        p.inflow,
        p.outflow,
        p.end,
      ]),
    ]),
  })
  const before = (await U('GET', '/api/state')).json
  ok(
    before.targets.filter((x) => x.accountId === salary).length === 2,
    'before: two targets on the pay account',
  )
  const nBefore = numbers(before)
  await sql.unsafe(MIGRATION)
  const after = (await U('GET', '/api/state')).json
  ok(
    after.targets.find((x) => x.id === keep)?.accountId === null &&
      after.targets.find((x) => x.id === rest)?.accountId === null &&
      after.targets.find((x) => x.id === rentT)?.accountId === rent,
    `after: the two are unlinked, the other target keeps its account (${JSON.stringify(after.targets.map((x) => [x.name, x.accountId]))})`,
  )
  const nAfter = numbers(after)
  ok(
    JSON.stringify(nAfter) === JSON.stringify(nBefore),
    `the split, the left over and every projected balance are the same for three months (${JSON.stringify(nAfter.months.map((m) => [m[0], m[2]]))})`,
  )
  const logs = await sql.begin(async (q) => {
    await q`select set_config('app.user_id', ${uid}, true)`
    return q`select after from change_log where user_id = ${uid} and table_name = 'allocation_target' and after->>'id' in (${keep}, ${rest})`
  })
  ok(
    logs.length === 2 && logs.every((r) => r.after.accountId === null),
    `their logged rows name no account (${JSON.stringify(logs.map((r) => r.after.accountId))})`,
  )
  // a change set logged before the upgrade still reverts: the remainder target's create (it has nothing hanging off it)
  const sets = (await U('GET', '/api/changes?limit=50')).json ?? []
  const made_ = sets.find((x) =>
    x.changes.some(
      (c) => c.op === 'insert' && c.tableName === 'allocation_target' && c.after?.id === rest,
    ),
  )
  const rv = await U('POST', `/api/changes/${made_?.id}/revert`)
  ok(
    rv.status === 200 && !(await U('GET', '/api/state')).json.targets.some((x) => x.id === rest),
    `the remainder target's create, logged before the upgrade, reverts → ${rv.status}`,
  )
  const once = JSON.stringify((await U('GET', '/api/state')).json.targets)
  await sql.unsafe(MIGRATION)
  ok(
    JSON.stringify((await U('GET', '/api/state')).json.targets) === once,
    'the migration runs again and changes nothing more',
  )
}
