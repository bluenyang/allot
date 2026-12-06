import { ok, failures, arm } from '../lib/check.mjs'
import { sql, tool, PASS, BODY, ACC, NOW, LATER, made, A, U, V } from './context.mjs'

export async function crudMcp(S) {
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
  Object.assign(S, { state, a1, a2, a3, vAcc, T })
}
