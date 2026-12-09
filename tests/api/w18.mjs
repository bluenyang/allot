import { randomUUID } from 'node:crypto'
// API check for spec 019 S-25, S-26, S-29 (0.1.10-rc.2, W-18): a target's kind is its label, its amount has one mode.
// Fake data only.
//   bash scripts/test-server/disposable.sh rc2-9-api-w18 node tests/api/w18.mjs   (it reads and migrates the database directly)
// A is ADMIN_EMAIL; U is made here and deleted at the end.
//   old input  a body without amountMode gets the mode its kind meant up to rc.2 (living, subscriptions 나가는 만큼;
//              fixed 고정; remainder 여유 전부; saving and invest 고정 = their items' sum) on a create, keeps the saved one
//              while the kind stays, and an old client that changes the kind gets that kind's meaning; the also-send keys
//              of S-23 (sendsCardBills, sendsTransfers) are still taken (200) and not answered; 'remainder' is the
//              remainder target (saved as kind remainder); a value outside the three is refused as before
//   amounts    a living or subscriptions target in 고정 keeps a phase amount and takes a month adjustment (refused up to
//              rc.2: the kind could not have one — taking more is no refusal); changing only its label keeps them
//   migration  0058 in one transaction that is rolled back: targets of three fake users written by kind ('amount' left by
//              0053 → the kind's mode) as each user under forced row-level security, a fixed 나가는 만큼 kept; their
//              logged rows read in today's shape (the mode set, the dropped also-send keys gone); a plain update without
//              an owner writes nothing
// Exit 0 only if every check passed.
import { readFileSync } from 'node:fs'

import postgres from 'postgres'

import { arm, cleanupStep, disarm, failures, ok, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
const url = new URL(process.env.DATABASE_URL ?? 'postgres://missing')
if (url.hostname !== '127.0.0.1' || url.port !== '15183') {
  console.log(
    'FAIL this check runs a migration inside its transaction: it runs only on the disposable database (127.0.0.1:15183)',
  )
  process.exit(2)
}
const MIGRATION = readFileSync(
  new URL('../../apps/api/drizzle/0058_target_mode_from_kind.sql', import.meta.url),
  'utf8',
)
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} })

function client() {
  let cookie = ''
  const api = async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method,
      redirect: 'manual',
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
  api.signIn = (email, password) => api('POST', '/api/auth/sign-in/email', { email, password })
  return api
}
const PASS = 'w18-pass-12345'
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const NOW = ym(new Date())
const made = []
const A = client()
const U = client()
let mainErr = null
class Rollback extends Error {}
try {
  const sa = await A.signIn(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  ok(sa.status === 200, `admin sign-in ${sa.status}`)
  if (failures()) process.exit(1)
  arm()
  const email = `w18-u-${Date.now()}@example.com`
  const cu = await A('POST', '/api/auth/admin/create-user', {
    email,
    password: PASS,
    name: 'W18 u',
    role: 'user',
  })
  ok(cu.status === 200, `create u → ${cu.status}`)
  made.push({ id: cu.json.user.id, email })
  ok((await U.signIn(email, PASS)).status === 200, 'u signs in')
  const acc = (
    await U('POST', '/api/accounts', { name: 'W18 subs', role: '', inflow: '', outflow: '' })
  ).json.id
  const acc2 = (
    await U('POST', '/api/accounts', { name: 'W18 live', role: '', inflow: '', outflow: '' })
  ).json.id
  ok(!!acc && !!acc2, 'two accounts')

  // ── old input ──
  const mk = async (body) => U('POST', '/api/targets', body)
  const subs = await mk({ name: 'W18 subs', kind: 'subscriptions', accountId: acc })
  const live = await mk({ name: 'W18 living', kind: 'living', accountId: acc2 })
  const fixed = await mk({ name: 'W18 fixed', kind: 'fixed', accountId: acc2 })
  // spec 019 S-34: since W-20 every target is linked to an account (the remainder and saving targets too)
  const rest = await mk({ name: 'W18 rest', kind: 'remainder', accountId: acc2 })
  const save = await mk({ name: 'W18 saving', kind: 'saving', accountId: acc2 })
  ok(
    [subs, live, fixed, rest, save].every((r) => r.status === 201),
    `five targets in the shape before W-18 → ${[subs, live, fixed, rest, save].map((r) => r.status)}`,
  )
  ok(
    subs.json.amountMode === 'outgo' &&
      live.json.amountMode === 'outgo' &&
      fixed.json.amountMode === 'amount' &&
      rest.json.amountMode === 'remainder' &&
      save.json.amountMode === 'amount',
    `each gets its kind's old meaning: ${[subs, live, fixed, rest, save].map((r) => `${r.json.kind}=${r.json.amountMode}`).join(' ')}`,
  )
  const oldKeys = await U('PUT', `/api/targets/${subs.json.id}`, {
    name: 'W18 subs',
    kind: 'subscriptions',
    accountId: acc,
    sendsCardBills: true,
    sendsTransfers: true,
  })
  ok(
    oldKeys.status === 200 &&
      !('sendsCardBills' in oldKeys.json) &&
      !('sendsTransfers' in oldKeys.json) &&
      oldKeys.json.amountMode === 'outgo',
    `the also-send keys are still taken, not kept → ${oldKeys.status} ${JSON.stringify(oldKeys.json)}`,
  )
  const chosen = await U('PUT', `/api/targets/${subs.json.id}`, {
    name: 'W18 subs',
    kind: 'subscriptions',
    accountId: acc,
    amountMode: 'amount',
  })
  ok(
    chosen.status === 200 && chosen.json.amountMode === 'amount',
    `고정 on the subscriptions label saved → ${JSON.stringify(chosen.json)}`,
  )
  const kept = await U('PUT', `/api/targets/${subs.json.id}`, {
    name: 'W18 subs renamed',
    kind: 'subscriptions',
    accountId: acc,
  })
  ok(
    kept.status === 200 && kept.json.amountMode === 'amount',
    `a body without amountMode keeps the saved mode while the kind stays → ${kept.json?.amountMode}`,
  )
  const toFixed = await U('PUT', `/api/targets/${live.json.id}`, {
    name: 'W18 living',
    kind: 'fixed',
    accountId: acc2,
  })
  ok(
    toFixed.status === 200 && toFixed.json.amountMode === 'amount',
    `an old client making a living target fixed gets 고정 (what fixed meant) → ${toFixed.json?.amountMode}`,
  )
  const back = await U('PUT', `/api/targets/${live.json.id}`, {
    name: 'W18 living',
    kind: 'living',
    accountId: acc2,
  })
  ok(
    back.status === 200 && back.json.amountMode === 'outgo',
    `… and back to living, 나가는 만큼 → ${back.json?.amountMode}`,
  )
  const fixedOut = await U('PUT', `/api/targets/${fixed.json.id}`, {
    name: 'W18 fixed',
    kind: 'fixed',
    accountId: acc2,
    amountMode: 'outgo',
  })
  const fixedKeep = await U('PUT', `/api/targets/${fixed.json.id}`, {
    name: 'W18 fixed',
    kind: 'fixed',
    accountId: acc2,
  })
  ok(
    fixedOut.json?.amountMode === 'outgo' && fixedKeep.json?.amountMode === 'outgo',
    'a fixed target in 나가는 만큼 keeps it when the body leaves it out',
  )
  ok(
    (
      await U('PUT', `/api/targets/${fixed.json.id}`, {
        name: 'W18 fixed',
        kind: 'fixed',
        amountMode: 'nope',
      })
    ).status === 400,
    'an amountMode outside the three refused (as before)',
  )
  // 여유 전부 is the remainder target: a second one is refused by the one-of-a-kind rule, as a second remainder always was
  const twoRest = await mk({
    name: 'W18 rest 2',
    kind: 'fixed',
    amountMode: 'remainder',
    accountId: acc2,
  })
  ok(
    twoRest.status === 400,
    `a second 여유 전부 is a second remainder target: refused as before → ${twoRest.status}`,
  )
  ok(
    (await U('DELETE', `/api/targets/${rest.json.id}`)).status === 204,
    'the remainder target goes',
  )
  const asRest = await mk({
    name: 'W18 rest 3',
    kind: 'fixed',
    amountMode: 'remainder',
    accountId: acc2,
  })
  ok(
    asRest.status === 201 &&
      asRest.json.kind === 'remainder' &&
      asRest.json.amountMode === 'remainder',
    `여유 전부 saved as the remainder target → ${JSON.stringify(asRest.json)}`,
  )
  // rc2-12: both ways. The new screen keeps the remainder target (kind and mode remainder) and moves a fixed target into 여유
  // 전부; an old client sends back what /api/state answered (amountMode 'remainder') with only its kind changed, and the
  // remainder target moves to that kind with the kind's old meaning, as before W-18.
  const restId = asRest.json.id
  const read = async (id) => {
    const { id: _i, ...b } = (await U('GET', '/api/state')).json.targets.find((x) => x.id === id)
    return b
  }
  const keep = await U('PUT', `/api/targets/${restId}`, {
    ...(await read(restId)),
    name: 'W18 rest 3b',
  })
  ok(
    keep.status === 200 && keep.json.kind === 'remainder' && keep.json.amountMode === 'remainder',
    `the new screen saving the remainder target keeps it → ${JSON.stringify(keep.json)}`,
  )
  const was = await read(restId)
  ok(
    was.kind === 'remainder' && was.amountMode === 'remainder',
    `/api/state answers the remainder target with amountMode 'remainder' (${JSON.stringify(was)})`,
  )
  const oldFixed = await U('PUT', `/api/targets/${restId}`, { ...was, kind: 'fixed' })
  ok(
    oldFixed.status === 200 &&
      oldFixed.json.kind === 'fixed' &&
      oldFixed.json.amountMode === 'amount',
    `an old client turning the remainder target fixed gets 고정 → ${oldFixed.status} ${JSON.stringify(oldFixed.json)}`,
  )
  const afterOld = (await U('GET', '/api/state')).json.targets
  ok(
    !afterOld.some((x) => x.kind === 'remainder') &&
      afterOld.find((x) => x.id === restId)?.amountMode === 'amount',
    '… and /api/state reads it fixed, no remainder target left',
  )
  const newRest = await U('PUT', `/api/targets/${restId}`, {
    ...(await read(restId)),
    amountMode: 'remainder',
  })
  ok(
    newRest.status === 200 &&
      newRest.json.kind === 'remainder' &&
      newRest.json.amountMode === 'remainder',
    `the new screen's mode change of a fixed target to 여유 전부 makes it the remainder target → ${JSON.stringify(newRest.json)}`,
  )
  const oldInvest = await U('PUT', `/api/targets/${restId}`, {
    ...(await read(restId)),
    kind: 'invest',
  })
  ok(
    oldInvest.status === 200 &&
      oldInvest.json.kind === 'invest' &&
      oldInvest.json.amountMode === 'amount',
    `an old client turning the remainder target into an invest target gets invest → ${JSON.stringify(oldInvest.json)}`,
  )
  const newOut = await U('PUT', `/api/targets/${restId}`, {
    ...(await read(restId)),
    kind: 'remainder',
    amountMode: 'remainder',
  })
  const newLeave = await U('PUT', `/api/targets/${restId}`, {
    ...(await read(restId)),
    kind: 'fixed',
    amountMode: 'outgo',
  })
  ok(
    newOut.json?.kind === 'remainder' &&
      newLeave.status === 200 &&
      newLeave.json.kind === 'fixed' &&
      newLeave.json.amountMode === 'outgo',
    `the new screen leaving 여유 전부 for 나가는 만큼 → ${JSON.stringify(newLeave.json)}`,
  )
  const restBack = await U('PUT', `/api/targets/${restId}`, {
    ...(await read(restId)),
    kind: 'remainder',
    amountMode: 'remainder',
  })
  ok(restBack.status === 200 && restBack.json.kind === 'remainder', 'the remainder target is back')

  // ── amounts ──
  const ph = await U('POST', '/api/phases', {
    label: '',
    name: 'W18 phase',
    from: NOW,
    to: null,
    amounts: { [subs.json.id]: 77_000 },
  })
  ok(
    ph.status === 201 && ph.json.amounts?.[subs.json.id] === 77_000,
    `a subscriptions target in 고정 keeps a phase amount → ${ph.status} ${JSON.stringify(ph.json?.amounts)}`,
  )
  const adj = await U('POST', '/api/month-adjusts', {
    ym: NOW,
    targetId: live.json.id,
    amount: 5_000,
    reason: 'w18',
  })
  ok(adj.status === 201, `a living target takes a month adjustment → ${adj.status}`)
  const relabel = await U('PUT', `/api/targets/${subs.json.id}`, {
    name: 'W18 subs renamed',
    kind: 'fixed',
    accountId: acc,
    amountMode: 'amount',
  })
  const st = (await U('GET', '/api/state')).json
  ok(
    relabel.status === 200 &&
      st.phases.find((p) => p.id === ph.json.id)?.amounts?.[subs.json.id] === 77_000,
    'changing only its label (구독 → 기타) keeps its phase amount',
  )
  const st2 = st.targets.find((x) => x.id === subs.json.id)
  ok(
    st2?.kind === 'fixed' && st2?.amountMode === 'amount',
    `/api/state reads it back (${JSON.stringify(st2)})`,
  )

  // ── migration 0058 ──
  try {
    await sql.begin(async (q) => {
      const as = (uid) => q`select set_config('app.user_id', ${uid}, true)`
      const [role] =
        await q`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`
      ok(
        role && !role.rolsuper && !role.rolbypassrls,
        `the role is no superuser and does not bypass row-level security (${JSON.stringify(role)})`,
      )
      const forced =
        await q`select relname from pg_class where relname in ('allocation_target', 'change_log') and relrowsecurity and relforcerowsecurity order by relname`
      ok(
        forced.length === 2,
        `row-level security is on and forced on allocation_target and change_log (${forced.map((r) => r.relname)})`,
      )
      const users = [randomUUID(), randomUUID(), randomUUID()]
      for (const [i, uid] of users.entries()) {
        await q`insert into "user" (id, name, email, email_verified, status, admission) values (${uid}, 'Migration check', ${`mig-w18-${uid}@example.com`}, true, 'active', 'admin')`
        await as(uid)
        // as 0053 left them: 'amount' on every kind; one fixed target the user made 나가는 만큼 (rc.2)
        for (const [kind, mode] of [
          ['living', 'amount'],
          ['subscriptions', 'amount'],
          ['fixed', 'amount'],
          ['fixed', 'outgo'],
          ['remainder', 'amount'],
          ['saving', 'amount'],
          ['invest', 'outgo'],
        ]) {
          await q`insert into allocation_target (user_id, id, name, kind, amount_mode) values (${uid}, ${`${kind}-${mode}-${i}`}, ${`${kind} ${mode}`}, ${kind}, ${mode})`
        }
        await q`insert into change_set (user_id, id, actor_kind, actor_id, method, path) values (${uid}, ${`set-${i}`}, 'user', ${uid}, 'PUT', '/api/targets/x')`
        const before = {
          id: `subscriptions-amount-${i}`,
          name: 'old',
          kind: 'subscriptions',
          amountMode: 'amount',
          sendsCardBills: true,
          sendsTransfers: false,
          accountId: null,
        }
        const after = { ...before, name: 'subscriptions amount' }
        await q`insert into change_log (user_id, set_id, table_name, row_key, op, before, after) values (${uid}, ${`set-${i}`}, 'allocation_target', ${q.json({ id: before.id })}, 'update', ${q.json(before)}, ${q.json(after)})`
        // a row logged before 0053: no mode at all
        const older = { id: `fixed-amount-${i}`, name: 'older', kind: 'fixed', accountId: null }
        await q`insert into change_log (user_id, set_id, table_name, row_key, op, before, after) values (${uid}, ${`set-${i}`}, 'allocation_target', ${q.json({ id: older.id })}, 'insert', null, ${q.json(older)})`
      }
      await as('')
      const blind =
        await q`update allocation_target set amount_mode = 'outgo' where kind = 'living'`
      ok(
        blind.count === 0,
        `a plain update without an owner writes ${blind.count} rows (row-level security hides them)`,
      )
      await q.unsafe(MIGRATION)
      for (const [i, uid] of users.entries()) {
        await as(uid)
        const rows = Object.fromEntries(
          (await q`select id, amount_mode from allocation_target where user_id = ${uid}`).map(
            (r) => [r.id, r.amount_mode],
          ),
        )
        ok(
          rows[`living-amount-${i}`] === 'outgo' &&
            rows[`subscriptions-amount-${i}`] === 'outgo' &&
            rows[`fixed-amount-${i}`] === 'amount' &&
            rows[`fixed-outgo-${i}`] === 'outgo' &&
            rows[`remainder-amount-${i}`] === 'remainder' &&
            rows[`saving-amount-${i}`] === 'amount' &&
            rows[`invest-outgo-${i}`] === 'amount',
          `user ${i + 1}: every target by its kind, a fixed 나가는 만큼 kept (${JSON.stringify(rows)})`,
        )
        const logs =
          await q`select before, after from change_log where user_id = ${uid} and table_name = 'allocation_target' order by id`
        const [l1, l2] = logs
        ok(
          l1.before.amountMode === 'outgo' &&
            l1.after.amountMode === 'outgo' &&
            !('sendsCardBills' in l1.before) &&
            !('sendsTransfers' in l1.after) &&
            l1.after.name === 'subscriptions amount',
          `user ${i + 1}: a logged row reads in today's shape (${JSON.stringify(l1.after)})`,
        )
        ok(
          l2.before === null && l2.after.amountMode === 'amount' && l2.after.name === 'older',
          `user ${i + 1}: a row logged before 0053 gets its kind's mode (${JSON.stringify(l2.after)})`,
        )
      }
      throw new Rollback()
    })
  } catch (e) {
    if (!(e instanceof Rollback)) throw e
    console.log('rolled back: nothing of the migration check stays')
  }
} catch (e) {
  mainErr = e
  threw(e)
} finally {
  disarm()
  for (const u of made) {
    await cleanupStep(`delete ${u.email.split('@')[0]}`, async () => {
      const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
      return r.status === 200 || r.status === 204 ? undefined : r.status
    })
  }
  await sql.end()
}
console.log(failures() ? `FAILED ${failures()} check(s)` : 'ALL PASSED')
process.exit(failures() || mainErr ? 1 : 0)
