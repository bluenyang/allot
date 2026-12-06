// API check for spec 019 (0.1.10-rc.2, V-4): W-7 regular transfers between two accounts, W-8 the account the salary
// comes into. Fake data only.
//   bash scripts/test-server/disposable.sh rc2-w7-api node tests/api/transfers.mjs   (it reads the database directly)
// A is ADMIN_EMAIL. U and V are made here and deleted at the end; every row below is U's unless it says V.
//   table     account_transfer has row-level security on and forced
//   crud      a transfer is created, read back in /api/state, updated (shift left out keeps the saved rule) and deleted;
//             a body without the stopYm key: no end on a create, the saved stop month kept on an update (review rc2-r2
//             F-4, rc2-f1 N-1); null clears it
//   refused   S-9's limits, each 400 and nothing saved: amount 0 and 1.5, day 0 and 32, the same account twice, another
//             user's account, an account that does not exist, a stop month on or before the start month, no start month,
//             an empty name and one of 61 characters, a memo of 501; the limits themselves pass (1 won, day 1 and 31,
//             a 60-character name, a 500-character memo)
//   delete    deleting an account deletes the transfers that leave or reach it and puts the salary's account back to
//             none, in the same change set; reverting that set brings all of them back; reverting an account's insert
//             after a transfer and the salary's account named it is not refused: both go with it (A-2, A-3); reverting an
//             account's delete after the other account of one of its transfers is gone is not refused: the account comes
//             back without that transfer, logged in the revert's set (review rc2-r2 F-2)
//   settings  payAccountId: none for a new account; one of U's accounts is saved and read back; a body without the key
//             (the shape before rc.2) keeps it; another user's account and an id that does not exist are refused (400);
//             null clears it
//   W-11/13   an account's and a target's icon (kept when left out, a name outside the kit kept, '' and 41 characters
//             refused, null clears), a target's amountMode (amount for a new one, kept when left out, other values
//             refused), POST /api/batch: a new target with its phase amount in one set, a target that becomes a regular
//             transfer in one set that one revert takes back (with its phase amount), all or none, and what it refuses
//   W-17      a regular transfer's icon (S-24): none for a new one, saved, kept when left out, a name outside the kit
//             kept, '' and 41 characters refused, null clears (a target's also-send choices of S-23: tests/api/w18.mjs)
//   mcp       list_accounts lists each account's transfers and its projection moves them; get_schedule dates them;
//             get_allocation names the pay account; propose_changes creates a transfer (applied) and refuses the same
//             account twice
// Exit 0 only if every check passed.
import postgres from 'postgres'

import { arm, cleanupStep, disarm, failures, ok, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
const sql = postgres(process.env.DATABASE_URL, { max: 1 })
const ACCEPT = 'application/json, text/event-stream'

function client() {
  let cookie = ''
  const api = async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: {
        'content-type': 'application/json',
        origin: BASE,
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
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
let rpcId = 0
async function tool(key, name, args = {}) {
  const r = await fetch(BASE + '/api/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: ACCEPT, authorization: `Bearer ${key}` },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: ++rpcId,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  })
  const text = await r.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    /* not JSON */
  }
  return {
    status: r.status,
    failed: r.status >= 400 || !!json?.error || json?.result?.isError === true,
    data: json?.result?.structuredContent,
    text,
  }
}

const PASS = 'rc2-pass-12345'
const BODY = {
  netPay: 3_000_000,
  fxRate: 1400,
  fxBuffer: 0,
  payDay: 25,
  transferDay: 26,
  billingDay: 14,
  subRound: 10_000,
}
const ACC = (name) => ({ name, role: '', inflow: '', outflow: '' })
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const now = new Date()
const NOW = ym(now)
const LATER = ym(new Date(now.getFullYear(), now.getMonth() + 3, 1))
const made = []

const A = client()
const U = client()
const V = client()
let mainErr = null
try {
  const sa = await A.signIn(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  ok(sa.status === 200, `admin sign-in ${sa.status}`)
  if (failures()) process.exit(1)
  arm()
  const mkUser = async (who, c) => {
    const email = `rc2-${who}-${Date.now()}@example.com`
    const cu = await A('POST', '/api/auth/admin/create-user', {
      email,
      password: PASS,
      name: `RC2 ${who}`,
      role: 'user',
    })
    ok(cu.status === 200, `create ${who} → ${cu.status}`)
    made.push({ id: cu.json.user.id, email })
    ok((await c.signIn(email, PASS)).status === 200, `${who} signs in`)
  }
  await mkUser('u', U)
  await mkUser('v', V)
  const state = async () => (await U('GET', '/api/state')).json

  // ── table ──
  const [rls] =
    await sql`select relrowsecurity as on, relforcerowsecurity as forced from pg_class where relname = 'account_transfer'`
  ok(
    rls?.on === true && rls?.forced === true,
    `account_transfer: row-level security on and forced (${JSON.stringify(rls)})`,
  )

  // ── crud ──
  const a1 = (await U('POST', '/api/accounts', ACC('RC2 pay'))).json.id
  const a2 = (await U('POST', '/api/accounts', ACC('RC2 box'))).json.id
  const a3 = (await U('POST', '/api/accounts', ACC('RC2 spare'))).json.id
  const vAcc = (await V('POST', '/api/accounts', ACC('RC2 V account'))).json.id
  ok(!!a1 && !!a2 && !!a3 && !!vAcc, 'U has three accounts, V one')
  const T = {
    name: 'RC2 move',
    fromAccountId: a1,
    toAccountId: a2,
    amount: 100_000,
    day: 10,
    fromYm: NOW,
    stopYm: null,
  }
  const c1 = await U('POST', '/api/transfers', { ...T, shift: 'before', note: 'n' })
  ok(
    c1.status === 201 &&
      c1.json.shift === 'before' &&
      c1.json.note === 'n' &&
      c1.json.amount === 100_000 &&
      !('userId' in c1.json) &&
      !('seq' in c1.json),
    `create → ${c1.status} ${JSON.stringify(c1.json)}`,
  )
  const tid = c1.json.id
  ok(
    (await state()).transfers.some(
      (x) => x.id === tid && x.fromAccountId === a1 && x.toAccountId === a2,
    ),
    '/api/state lists it',
  )
  const up = await U('PUT', `/api/transfers/${tid}`, { ...T, amount: 120_000, stopYm: LATER })
  ok(
    up.status === 200 &&
      up.json.amount === 120_000 &&
      up.json.stopYm === LATER &&
      up.json.shift === 'before' &&
      !('note' in up.json),
    `an update without shift keeps the rule, without a note clears it → ${up.status} ${JSON.stringify(up.json)}`,
  )
  const d0 = await U('POST', '/api/transfers', { ...T, name: 'RC2 gone' })
  ok(
    d0.status === 201 && d0.json.shift === 'none',
    `a new one without shift is 'none' (${d0.json?.shift})`,
  )
  ok(
    (await U('DELETE', `/api/transfers/${d0.json.id}`)).status === 204 &&
      !(await state()).transfers.some((x) => x.id === d0.json.id),
    'delete → 204, gone',
  )
  // a body without the stopYm key: no end (review rc2-r2 F-4), on a create and on an update
  const { stopYm: _noStop, ...T0 } = T
  const ns = await U('POST', '/api/transfers', {
    ...T0,
    name: 'RC2 no stop key',
    stopYm: undefined,
  })
  ok(
    ns.status === 201 && ns.json.stopYm === null,
    `a create without stopYm → ${ns.status} stopYm ${JSON.stringify(ns.json?.stopYm)}`,
  )
  ok(
    (
      await U('PUT', `/api/transfers/${ns.json.id}`, {
        ...T0,
        name: 'RC2 no stop key',
        stopYm: LATER,
      })
    ).json?.stopYm === LATER,
    'a stop month set',
  )
  const ns2 = await U('PUT', `/api/transfers/${ns.json.id}`, {
    ...T0,
    name: 'RC2 no stop key',
    amount: 7_000,
  })
  ok(
    ns2.status === 200 && ns2.json.stopYm === LATER && ns2.json.amount === 7_000,
    `an update without stopYm keeps the saved stop month → ${ns2.status} stopYm ${JSON.stringify(ns2.json?.stopYm)} (rc2-f1 N-1)`,
  )
  ok(
    (await state()).transfers.find((x) => x.id === ns.json.id)?.stopYm === LATER,
    '/api/state still has the stop month',
  )
  const ns3 = await U('PUT', `/api/transfers/${ns.json.id}`, {
    ...T0,
    name: 'RC2 no stop key',
    stopYm: null,
  })
  ok(
    ns3.status === 200 && ns3.json.stopYm === null,
    `an update with stopYm null clears it → ${ns3.status} ${JSON.stringify(ns3.json?.stopYm)}`,
  )
  ok((await U('DELETE', `/api/transfers/${ns.json.id}`)).status === 204, 'and deleted')

  // ── refused ──
  const before = (await state()).transfers.length
  for (const [what, b] of [
    ['amount 0', { amount: 0 }],
    ['amount 1.5', { amount: 1.5 }],
    ['day 0', { day: 0 }],
    ['day 32', { day: 32 }],
    ['the same account', { toAccountId: a1 }],
    ["another user's account", { toAccountId: vAcc }],
    ['an account that does not exist', { fromAccountId: 'nope' }],
    ['stop = start', { stopYm: NOW }],
    ['stop before start', { fromYm: LATER, stopYm: NOW }],
    ['no start month', { fromYm: undefined }],
    ['an empty name', { name: '' }],
    ['a 61-character name', { name: 'x'.repeat(61) }],
    ['a 501-character memo', { note: 'x'.repeat(501) }],
  ]) {
    const r = await U('POST', '/api/transfers', { ...T, ...b })
    ok(
      r.status === 400 && typeof r.json?.error === 'string',
      `refused: ${what} → ${r.status} "${r.json?.error}"`,
    )
  }
  const upBad = await U('PUT', `/api/transfers/${tid}`, { ...T, toAccountId: vAcc })
  ok(upBad.status === 400, `an update to another user's account → ${upBad.status}`)
  ok(
    (await state()).transfers.length === before &&
      (await state()).transfers.find((x) => x.id === tid)?.toAccountId === a2,
    'nothing refused was saved',
  )
  const edge = await U('POST', '/api/transfers', {
    ...T,
    name: 'y'.repeat(60),
    amount: 1,
    day: 31,
    note: 'z'.repeat(500),
  })
  const edge2 = await U('POST', '/api/transfers', { ...T, name: 'RC2 day 1', day: 1 })
  ok(
    edge.status === 201 && edge2.status === 201,
    `the limits themselves pass (1 won, day 31 and 1, 60 characters, 500-character memo) → ${edge.status}, ${edge2.status}`,
  )
  for (const r of [edge, edge2]) await U('DELETE', `/api/transfers/${r.json.id}`)

  // ── settings ──
  const s0 = (await state()).settings
  ok(s0.payAccountId === null, `a new account names no pay account (${s0.payAccountId})`)
  const set1 = await U('PUT', '/api/settings', { ...BODY, payAccountId: a1 })
  ok(
    set1.status === 200 &&
      set1.json.payAccountId === a1 &&
      (await state()).settings.payAccountId === a1,
    `the pay account is saved and read back → ${set1.status}`,
  )
  const oldShape = await U('PUT', '/api/settings', { ...BODY, netPay: 3_100_000 })
  ok(
    oldShape.status === 200 &&
      oldShape.json.payAccountId === a1 &&
      oldShape.json.netPay === 3_100_000,
    `a body without payAccountId keeps it → ${oldShape.status} (${oldShape.json?.payAccountId})`,
  )
  const setV = await U('PUT', '/api/settings', { ...BODY, payAccountId: vAcc })
  const setNo = await U('PUT', '/api/settings', { ...BODY, payAccountId: 'nope' })
  ok(
    setV.status === 400 && setNo.status === 400 && (await state()).settings.payAccountId === a1,
    `another user's account → ${setV.status}, one that does not exist → ${setNo.status}; the saved one stays`,
  )
  const setNull = await U('PUT', '/api/settings', { ...BODY, payAccountId: null })
  ok(
    setNull.status === 200 && setNull.json.payAccountId === null,
    `null clears it → ${setNull.status}`,
  )

  // ── mcp ──
  ok(
    (await U('PUT', '/api/settings', { ...BODY, payAccountId: a1 })).status === 200,
    'the pay account is a1 again',
  )
  ok(
    (await U('POST', '/api/balances', { accountId: a2, date: `${NOW}-01`, amount: 0 })).status ===
      201,
    'a2 has a balance record of 0 on the 1st',
  )
  const mk = async (body) => {
    const r = await U('POST', '/api/keys', { expiresInDays: 30, ...body })
    if (r.status !== 201) throw new Error(`create key → ${r.status} ${r.text}`)
    return r.json.key
  }
  const kRead = await mk({ name: 'rc2-read' })
  const kChat = await mk({ name: 'rc2-chat', write: true, confirm: 'chat' })
  const la = await tool(kRead, 'list_accounts', { months: 2 })
  const la1 = la.data?.accounts?.find((x) => x.id === a1)
  const la2 = la.data?.accounts?.find((x) => x.id === a2)
  ok(
    !la.failed &&
      la1?.transfers?.[0]?.direction === 'out' &&
      la2?.transfers?.[0]?.direction === 'in' &&
      la2.transfers[0].fromAccount === 'RC2 pay' &&
      la.data.transfers.length === 1,
    `list_accounts: a1 sends, a2 gets (${la1?.transfers?.[0]?.direction}/${la2?.transfers?.[0]?.direction})`,
  )
  // a2 gets 120,000 on the 10th of this month (when the 10th is after the record of the 1st; a rule 'before' may move it a day or two) and next month
  const ends = la2?.projection?.map((r) => r.endKrw) ?? []
  ok(
    ends.length === 2 && ends[1] - ends[0] === 120_000 && (ends[0] === 120_000 || ends[0] === 0),
    `list_accounts: the projection of a2 moves the transfer (${ends})`,
  )
  const sch = await tool(kRead, 'get_schedule', { months: 2 })
  const dates = (sch.data?.months ?? []).map((m) => (m.transfers ?? []).map((x) => x.date))
  ok(
    !sch.failed && dates.length === 2 && dates.every((d) => d.length === 1),
    `get_schedule: one transfer each month (${JSON.stringify(dates)})`,
  )
  const al = await tool(kRead, 'get_allocation', {})
  ok(
    !al.failed && al.data?.payAccount?.id === a1 && al.data.payAccount.name === 'RC2 pay',
    `get_allocation: payAccount ${JSON.stringify(al.data?.payAccount)}`,
  )
  const pr = await tool(kChat, 'propose_changes', {
    note: 'rc2',
    changes: [
      {
        resource: 'transfers',
        action: 'create',
        data: { ...T, name: 'RC2 proposed', fromAccountId: a2, toAccountId: a3 },
      },
    ],
  })
  const ap = pr.failed
    ? pr
    : await tool(kChat, 'apply_proposal', { proposalId: pr.data.proposalId })
  const proposed = (await state()).transfers.find((x) => x.name === 'RC2 proposed')
  ok(
    !ap.failed && proposed?.fromAccountId === a2 && proposed.toAccountId === a3,
    `propose_changes creates a transfer, applied (${proposed?.id})`,
  )
  const prBad = await tool(kChat, 'propose_changes', {
    changes: [{ resource: 'transfers', action: 'create', data: { ...T, toAccountId: a1 } }],
  })
  ok(prBad.failed, 'propose_changes refuses the same account twice')

  // ── delete ──
  // a2 has two transfers (in from a1, out to a3); a1 is the pay account
  const delA2 = await U('DELETE', `/api/accounts/${a2}`)
  const st1 = await state()
  ok(
    delA2.status === 204 &&
      !st1.transfers.some((x) => x.fromAccountId === a2 || x.toAccountId === a2) &&
      st1.transfers.length === 0,
    `deleting a2 deletes both its transfers → ${delA2.status} (${st1.transfers.length} left)`,
  )
  const delA1 = await U('DELETE', `/api/accounts/${a1}`)
  const st2 = await state()
  ok(
    delA1.status === 204 && st2.settings.payAccountId === null,
    `deleting the pay account puts it back to none → ${delA1.status} (${st2.settings.payAccountId})`,
  )
  const sets = (await U('GET', '/api/changes?limit=5')).json
  const list = Array.isArray(sets) ? sets : (sets?.sets ?? sets?.items ?? [])
  const setA1 = list.find((s) =>
    s.changes?.some(
      (c) => c.tableName === 'bank_account' && c.op === 'delete' && c.rowKey.id === a1,
    ),
  )
  const setA2 = list.find((s) =>
    s.changes?.some(
      (c) => c.tableName === 'bank_account' && c.op === 'delete' && c.rowKey.id === a2,
    ),
  )
  ok(
    !!setA1 &&
      setA1.changes.some((c) => c.tableName === 'settings') &&
      !!setA2 &&
      setA2.changes.filter((c) => c.tableName === 'account_transfer' && c.op === 'delete')
        .length === 2,
    "the settings change and the two transfers are in their account delete's change set",
  )
  // the daily rate refresh may write the settings row in between: change another column, then revert the pay account's delete
  ok(
    (await U('PUT', '/api/settings', { ...BODY, fxRate: 1500 })).status === 200,
    'another settings column changes after the delete',
  )
  const rv1 = await U('POST', `/api/changes/${setA1.id}/revert`)
  const st3 = await state()
  ok(
    rv1.status === 200 &&
      st3.accounts.some((a) => a.id === a1) &&
      st3.settings.payAccountId === a1 &&
      st3.settings.fxRate === 1500,
    `reverting the pay account's delete brings it back as the pay account → ${rv1.status} (${st3.settings.payAccountId}, rate ${st3.settings.fxRate})`,
  )
  const rv2 = await U('POST', `/api/changes/${setA2.id}/revert`)
  const st4 = await state()
  ok(
    rv2.status === 200 && st4.accounts.some((a) => a.id === a2) && st4.transfers.length === 2,
    `reverting a2's delete brings back its two transfers → ${rv2.status} (${st4.transfers.length})`,
  )

  // reverting an account's delete after the other account of one of its transfers was deleted too (review rc2-r2 F-2):
  // not refused; the account comes back, that transfer does not, and the revert's set logs it as not brought back
  const g1 = (await U('POST', '/api/accounts', ACC('RC2 from'))).json.id
  const g2 = (await U('POST', '/api/accounts', ACC('RC2 to'))).json.id
  const gt = await U('POST', '/api/transfers', {
    ...T,
    name: 'RC2 orphan',
    fromAccountId: g1,
    toAccountId: g2,
  })
  ok(gt.status === 201, `a transfer g1 → g2 → ${gt.status}`)
  ok((await U('DELETE', `/api/accounts/${g1}`)).status === 204, 'g1 deleted (its transfer with it)')
  const lastSet = async () => {
    const j = (await U('GET', '/api/changes?limit=1')).json
    return (Array.isArray(j) ? j : (j?.sets ?? j?.items ?? []))[0]
  }
  const setG1 = await lastSet()
  ok(
    setG1?.changes?.some(
      (c) => c.tableName === 'account_transfer' && c.op === 'delete' && c.rowKey.id === gt.json.id,
    ),
    "the transfer is in g1's delete set",
  )
  ok((await U('DELETE', `/api/accounts/${g2}`)).status === 204, 'then g2 deleted')
  const rvG1 = await U('POST', `/api/changes/${setG1.id}/revert`)
  const st6 = await state()
  const rvSet = await lastSet()
  ok(
    rvG1.status === 200 &&
      st6.accounts.some((a) => a.id === g1) &&
      !st6.accounts.some((a) => a.id === g2) &&
      !st6.transfers.some((x) => x.id === gt.json.id),
    `reverting g1's delete is not refused: g1 is back, the transfer to the gone g2 is not → ${rvG1.status} ${rvG1.json?.error ?? ''}`,
  )
  ok(
    rvSet?.changes?.some(
      (c) => c.tableName === 'bank_account' && c.op === 'insert' && c.rowKey.id === g1,
    ) &&
      rvSet.changes.some(
        (c) =>
          c.tableName === 'account_transfer' &&
          c.op === 'delete' &&
          c.rowKey.id === gt.json.id &&
          c.after === null,
      ),
    `the revert's set logs g1 back and the transfer as not brought back (${JSON.stringify(rvSet?.changes?.map((c) => [c.tableName, c.op]))})`,
  )
  ok((await U('DELETE', `/api/accounts/${g1}`)).status === 204, 'g1 deleted again (clean up)')

  // reverting an account's insert after a transfer and the pay account named it (A-2, A-3)
  const n1 = await U('POST', '/api/accounts', ACC('RC2 new'))
  const setNew = (await U('GET', '/api/changes?limit=1')).json
  const newSet = (Array.isArray(setNew) ? setNew : (setNew?.sets ?? setNew?.items ?? []))[0]
  ok(
    n1.status === 201 &&
      newSet?.changes?.some(
        (c) => c.tableName === 'bank_account' && c.op === 'insert' && c.rowKey.id === n1.json.id,
      ),
    'a new account and its change set',
  )
  ok(
    (
      await U('POST', '/api/transfers', {
        ...T,
        name: 'RC2 to new',
        fromAccountId: a3,
        toAccountId: n1.json.id,
      })
    ).status === 201,
    'a transfer to it',
  )
  ok(
    (await U('PUT', '/api/settings', { ...BODY, payAccountId: n1.json.id })).status === 200,
    'it becomes the pay account',
  )
  const rvNew = await U('POST', `/api/changes/${newSet.id}/revert`)
  const st5 = await state()
  ok(
    rvNew.status === 200 &&
      !st5.accounts.some((a) => a.id === n1.json.id) &&
      !st5.transfers.some((x) => x.toAccountId === n1.json.id) &&
      st5.settings.payAccountId === null,
    `reverting its insert is not refused: the transfer goes and the pay account is none → ${rvNew.status} ${rvNew.json?.error ?? ''}`,
  )

  // ── W-11, W-13 (spec 019 S-15, S-16, S-19, S-22): icons, the amount mode, a list of changes as one set ──
  const ic = await U('POST', '/api/accounts', { ...ACC('RC2 icon'), icon: 'piggy' })
  ok(
    ic.status === 201 && ic.json.icon === 'piggy',
    `an account with an icon → ${ic.status} ${ic.json?.icon}`,
  )
  const icOld = await U('PUT', `/api/accounts/${ic.json.id}`, ACC('RC2 icon'))
  ok(
    icOld.status === 200 && icOld.json.icon === 'piggy',
    `a body without icon (the shape before rc.2) keeps it → ${icOld.json?.icon}`,
  )
  ok(
    (await U('PUT', `/api/accounts/${ic.json.id}`, { ...ACC('RC2 icon'), icon: 'not-a-kit-icon' }))
      .json?.icon === 'not-a-kit-icon',
    'a name outside the kit is kept (S-22)',
  )
  for (const [what, icon] of [
    ['empty', ''],
    ['41 characters', 'x'.repeat(41)],
  ]) {
    const r = await U('PUT', `/api/accounts/${ic.json.id}`, { ...ACC('RC2 icon'), icon })
    ok(r.status === 400, `icon ${what} refused (S-22) → ${r.status}`)
  }
  ok(
    (await U('PUT', `/api/accounts/${ic.json.id}`, { ...ACC('RC2 icon'), icon: null })).json
      ?.icon === null,
    'icon null clears it',
  )
  const tg = await U('POST', '/api/targets', {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
  })
  ok(
    tg.status === 201 && tg.json.amountMode === 'amount' && tg.json.icon === null,
    `a new target: amountMode amount, no icon (${JSON.stringify(tg.json)})`,
  )
  const tgM = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    amountMode: 'outgo',
    icon: 'k-home',
  })
  ok(
    tgM.status === 200 && tgM.json.amountMode === 'outgo' && tgM.json.icon === 'k-home',
    `amountMode outgo and an icon saved → ${JSON.stringify(tgM.json)}`,
  )
  const tgOld = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    note: '',
  })
  ok(
    tgOld.status === 200 && tgOld.json.amountMode === 'outgo' && tgOld.json.icon === 'k-home',
    `a body without them keeps both → ${JSON.stringify(tgOld.json)}`,
  )
  ok(
    (
      await U('PUT', `/api/targets/${tg.json.id}`, {
        name: 'RC2 hub target',
        kind: 'fixed',
        amountMode: 'nope',
      })
    ).status === 400,
    'an amountMode outside the two refused',
  )
  // rc2-7b (S-16): a fixed target's months — saved, kept when left out, null clears; a stop on or before the start is taken
  const rg = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    fromYm: NOW,
    stopYm: LATER,
  })
  ok(
    rg.status === 200 && rg.json.fromYm === NOW && rg.json.stopYm === LATER,
    `fromYm and stopYm saved → ${JSON.stringify(rg.json)}`,
  )
  const rgOld = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
  })
  ok(rgOld.json?.fromYm === NOW && rgOld.json?.stopYm === LATER, 'a body without them keeps both')
  ok(
    (
      await U('PUT', `/api/targets/${tg.json.id}`, {
        name: 'RC2 hub target',
        kind: 'fixed',
        accountId: a2,
        fromYm: LATER,
        stopYm: NOW,
      })
    ).status === 200,
    'a stop before the start is not refused',
  )
  const rgNull = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    fromYm: null,
    stopYm: null,
  })
  ok(rgNull.json?.fromYm === null && rgNull.json?.stopYm === null, 'null clears both')
  ok(
    (
      await U('PUT', `/api/targets/${tg.json.id}`, {
        name: 'RC2 hub target',
        kind: 'fixed',
        fromYm: '2026-13',
      })
    ).status === 400,
    'a month that is not YYYY-MM refused',
  )

  // a phase covering this month, to carry a new target's amount
  const ph = await U('POST', '/api/phases', {
    label: '',
    name: 'RC2 phase',
    from: NOW,
    to: null,
    amounts: {},
  })
  ok(ph.status === 201, `a phase → ${ph.status} ${ph.json?.error ?? ''}`)
  const PH = { label: '', name: 'RC2 phase', from: NOW, to: null, note: '' }
  // S-15: a new target with its phase amount, one set; `$new:0` names the target
  const b1 = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'targets',
        action: 'create',
        data: { name: 'RC2 send', kind: 'fixed', accountId: a3 },
      },
      {
        resource: 'phases',
        action: 'update',
        id: ph.json.id,
        data: { ...PH, amounts: { '$new:0': 250_000 } },
      },
    ],
  })
  const bs6 = await state()
  const sent = bs6.targets.find((x) => x.name === 'RC2 send')
  ok(
    b1.status === 200 &&
      !!sent &&
      bs6.phases.find((p) => p.id === ph.json.id)?.amounts?.[sent.id] === 250_000,
    `batch: a target and its phase amount → ${b1.status} ${b1.json?.error ?? ''}`,
  )
  const bset6 = (await U('GET', '/api/changes?limit=1')).json
  const bss6 = (Array.isArray(bset6) ? bset6 : (bset6?.sets ?? bset6?.items ?? []))[0]
  ok(
    bss6?.changes?.some((c) => c.tableName === 'allocation_target' && c.op === 'insert') &&
      bss6?.changes?.some((c) => c.tableName === 'phase_amount'),
    'both are in one change set',
  )
  // S-16: that target becomes a regular transfer from a2 (delete + create in one set), and one revert brings it back
  const b2 = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'transfers',
        action: 'create',
        data: {
          name: 'RC2 send',
          fromAccountId: a2,
          toAccountId: a3,
          amount: 250_000,
          day: 26,
          fromYm: NOW,
          stopYm: null,
        },
      },
      { resource: 'targets', action: 'delete', id: sent.id },
    ],
  })
  const bs7 = await state()
  ok(
    b2.status === 200 &&
      !bs7.targets.some((x) => x.id === sent.id) &&
      bs7.transfers.some((x) => x.name === 'RC2 send' && x.fromAccountId === a2),
    `batch: the target is gone, the transfer is there → ${b2.status} ${b2.json?.error ?? ''}`,
  )
  const bset7 = (await U('GET', '/api/changes?limit=1')).json
  const bss7 = (Array.isArray(bset7) ? bset7 : (bset7?.sets ?? bset7?.items ?? []))[0]
  const brv7 = await U('POST', `/api/changes/${bss7.id}/revert`)
  const bs8 = await state()
  ok(
    brv7.status === 200 &&
      bs8.targets.some((x) => x.id === sent.id) &&
      !bs8.transfers.some((x) => x.name === 'RC2 send') &&
      bs8.phases.find((p) => p.id === ph.json.id)?.amounts?.[sent.id] === 250_000,
    `one revert: the target and its phase amount are back, the transfer gone → ${brv7.status} ${brv7.json?.error ?? ''}`,
  )
  // all or none: a list whose second change is refused changes nothing
  const bn8 = bs8.transfers.length
  const b3 = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'transfers',
        action: 'create',
        data: {
          name: 'RC2 half',
          fromAccountId: a2,
          toAccountId: a3,
          amount: 1,
          day: 1,
          fromYm: NOW,
        },
      },
      {
        resource: 'transfers',
        action: 'create',
        data: {
          name: 'RC2 half 2',
          fromAccountId: a2,
          toAccountId: a2,
          amount: 1,
          day: 1,
          fromYm: NOW,
        },
      },
    ],
  })
  ok(
    b3.status === 400 && b3.json?.index === 1 && (await state()).transfers.length === bn8,
    `a refused second change rolls the first back → ${b3.status} ${JSON.stringify(b3.json)}`,
  )
  for (const [what, ops] of [
    [
      'a reference to a later change',
      [
        { resource: 'targets', action: 'update', id: '$new:1', data: { name: 'x', kind: 'fixed' } },
        { resource: 'targets', action: 'create', data: { name: 'x', kind: 'fixed' } },
      ],
    ],
    [
      'a resource it does not take',
      [{ resource: 'accounts', action: 'create', data: ACC('RC2 no') }],
    ],
    [
      "another user's account",
      [
        {
          resource: 'transfers',
          action: 'create',
          data: {
            name: 'RC2 v',
            fromAccountId: a2,
            toAccountId: vAcc,
            amount: 1,
            day: 1,
            fromYm: NOW,
          },
        },
      ],
    ],
    ['no change', []],
  ]) {
    const r = await U('POST', '/api/batch', { ops })
    ok(r.status === 400, `batch refuses ${what} → ${r.status} ${r.json?.error ?? ''}`)
  }

  // ── W-17 (spec 019 S-24): a regular transfer's icon, by S-19's rule ──
  const xi = await U('POST', '/api/transfers', { ...T, name: 'RC2 icon move' })
  ok(
    xi.status === 201 && xi.json.icon === null,
    `a new transfer has no icon → ${xi.status} ${JSON.stringify(xi.json?.icon)}`,
  )
  const xiS = await U('PUT', `/api/transfers/${xi.json.id}`, {
    ...T,
    name: 'RC2 icon move',
    icon: 'plane',
  })
  ok(
    xiS.status === 200 && xiS.json.icon === 'plane',
    `an icon saved → ${xiS.status} ${JSON.stringify(xiS.json?.icon)}`,
  )
  ok(
    (await state()).transfers.find((x) => x.id === xi.json.id)?.icon === 'plane',
    '/api/state has it',
  )
  const xiOld = await U('PUT', `/api/transfers/${xi.json.id}`, {
    ...T,
    name: 'RC2 icon move',
    amount: 9_000,
  })
  ok(
    xiOld.status === 200 && xiOld.json.icon === 'plane' && xiOld.json.amount === 9_000,
    `a body without icon (the shape before rc.2) keeps it → ${JSON.stringify(xiOld.json?.icon)}`,
  )
  ok(
    (
      await U('PUT', `/api/transfers/${xi.json.id}`, {
        ...T,
        name: 'RC2 icon move',
        icon: 'not-a-kit-icon',
      })
    ).json?.icon === 'not-a-kit-icon',
    'a name outside the kit is kept (S-22)',
  )
  for (const [what, icon] of [
    ['empty', ''],
    ['41 characters', 'x'.repeat(41)],
  ]) {
    const r = await U('PUT', `/api/transfers/${xi.json.id}`, { ...T, name: 'RC2 icon move', icon })
    ok(r.status === 400, `a transfer icon ${what} refused (S-22's one limit) → ${r.status}`)
  }
  ok(
    (await U('PUT', `/api/transfers/${xi.json.id}`, { ...T, name: 'RC2 icon move', icon: null }))
      .json?.icon === null,
    'icon null clears it',
  )
  // W-17's also-send choices (spec 019 S-23) went with W-18 (S-26): tests/api/w18.mjs checks that the keys are still taken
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
