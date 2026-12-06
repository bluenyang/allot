import { ok } from '../lib/check.mjs'
import { cleanups, drop, tool, failedCall } from './context.mjs'

export async function writeSpendingsRls(S) {
  const {
    wState,
    sqlW,
    wId,
    kUi,
    kRead,
    W,
    kChat,
    X,
    wSets,
    kX,
    proposalCount,
    ap,
    pr2,
    s1,
    SUB,
    xId,
  } = S

  // ── spec 011 V-9: one-off spendings through the tools ──
  const ymNow = (() => {
    const n = new Date()
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`
  })()
  const SP = (name, payBy, amount, over = {}) => ({
    name,
    note: '',
    category: 'etc',
    bought: `${ymNow}-02`,
    amount,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'lump',
    payBy,
    count: 1,
    fee: 0,
    interval: null,
    cancelled: false,
    rounds: [{ no: 1, date: `${ymNow}-15`, amount, state: 'left', edited: false }],
    ...over,
  })
  const spendIds = []
  const mjs = await import('@allot/core/calc')
  const sp0 = JSON.stringify(await wState())
  const spCount = async () =>
    Number((await sqlW`select count(*)::int as n from spending where user_id = ${wId}`)[0].n)
  const roundCount = async () =>
    Number((await sqlW`select count(*)::int as n from spending_round where user_id = ${wId}`)[0].n)
  const overviewNow = async (k) => (await tool(k, 'get_overview', { month: ymNow })).data
  const o0 = await overviewNow(kUi.key)
  ok(
    (await tool(kRead.key, 'list_spendings', {})).data?.spendings?.length === 0,
    'list_spendings (a read key): none yet',
  )

  // a salary-paid spending: the preview shows the month's remainder before and after, nothing is written
  const ps = await tool(kUi.key, 'propose_changes', {
    note: 'v9',
    changes: [
      { resource: 'spendings', action: 'create', data: SP('mcp-spend', 'salary', 120_000) },
    ],
  })
  ok(
    !failedCall(ps) &&
      ps.data?.confirm === 'ui' &&
      ps.data.preview?.rows?.some((r) => r.table === 'spending' && r.op === 'insert') &&
      ps.data.preview.rows.some((r) => r.table === 'spending_round'),
    `propose_changes (spending): the preview has the spending and its round (${ps.data?.preview?.rows?.map((r) => r.table)})`,
  )
  const m0 = ps.data?.preview?.months?.[0]
  ok(
    m0?.month === ymNow &&
      m0.remainderKrw.before - m0.remainderKrw.after === 120_000 &&
      m0.transferKrw.before === m0.transferKrw.after,
    `the preview's remainder is 120,000 lower and the transfer the same (${m0?.remainderKrw?.before} → ${m0?.remainderKrw?.after})`,
  )
  ok(
    m0?.remainderKrw?.before === o0.distribution.remainderKrw,
    "the preview's before is this month's remainder",
  )
  ok(
    JSON.stringify(await wState()) === sp0 && (await spCount()) === 0 && (await roundCount()) === 0,
    'proposing wrote no spending and no round',
  )
  // a spending from the subscription account: the preview shows the transfer
  const pt = await tool(kUi.key, 'propose_changes', {
    changes: [
      { resource: 'spendings', action: 'create', data: SP('mcp-spend-subs', 'subs', 40_000) },
    ],
  })
  const t0 = pt.data?.preview?.months?.[0]
  ok(
    !failedCall(pt) &&
      t0.neededKrw.after - t0.neededKrw.before >= 40_000 &&
      t0.neededKrw.after - t0.neededKrw.before < 41_000 &&
      t0.transferKrw.after >= t0.transferKrw.before &&
      t0.remainderKrw.after <= t0.remainderKrw.before,
    `the preview's needed amount is 40,000 higher (rounded up to 1,000) (${t0?.neededKrw?.before} → ${t0?.neededKrw?.after}), the transfer ${t0?.transferKrw?.before} → ${t0?.transferKrw?.after}`,
  )
  ok(
    (await W('POST', `/api/proposals/${pt.data.proposalId}/reject`)).status === 204,
    'rejected: the subscription-account proposal',
  )
  // rules of the screen apply: a round count that does not fit, a USD amount with a rate past 6 decimals (A-43)
  const bad1 = await tool(kUi.key, 'propose_changes', {
    changes: [
      { resource: 'spendings', action: 'create', data: SP('x', 'salary', 1000, { count: 2 }) },
    ],
  })
  const bad2 = await tool(kUi.key, 'propose_changes', {
    changes: [
      {
        resource: 'spendings',
        action: 'create',
        data: SP('x', 'salary', 10, { currency: 'USD', fxRate: 1300.1234567, fxBuffer: 2 }),
      },
    ],
  })
  ok(
    failedCall(bad1) &&
      failedCall(bad2) &&
      !/spendFx|spendHow|spendRounds/.test(bad1.text + bad2.text),
    `spending rules reach the AI in English (${(bad1.error?.message ?? bad1.text).slice(0, 80)} | ${(bad2.error?.message ?? bad2.text).slice(0, 80)})`,
  )
  // the user confirms on the screen
  const apS = await W('POST', `/api/proposals/${ps.data.proposalId}/apply`)
  ok(
    apS.status === 200 && (await spCount()) === 1 && (await roundCount()) === 1,
    `the screen's confirmation applied it → ${apS.status}`,
  )
  const st9 = await wState()
  const made9 = st9.spendings.find((x) => x.name === 'mcp-spend')
  ok(
    !!made9 && made9.rounds.length === 1 && made9.rounds[0].amount === 120_000,
    'the spending and its round are in the data',
  )
  if (made9) spendIds.push(made9.id)
  const lsw = await tool(kRead.key, 'list_spendings', {})
  const lm = lsw.data?.spendings?.[0]
  ok(
    lsw.data?.spendings?.length === 1 &&
      lm.id === made9?.id &&
      lm.rounds.length === 1 &&
      lm.progress.left === 1 &&
      lm.progress.next?.amountKrw === 120_000 &&
      ['planned', 'billing'].includes(lm.state),
    `list_spendings (read key): the spending with its round (${lm?.state})`,
  )
  const lmonth = await tool(kRead.key, 'list_spendings', { month: ymNow, status: 'active' })
  ok(
    lmonth.data?.spendings?.length === 1 &&
      lmonth.data.monthTotals.remainderKrw === 120_000 &&
      lmonth.data.monthTotals.subscriptionAccountKrw === 0,
    'list_spendings month and status filters',
  )
  const o1 = await overviewNow(kRead.key)
  ok(
    o1.distribution.remainderKrw === m0.remainderKrw.after &&
      o1.distribution.spendingKrw === 120_000,
    "get_overview: the remainder is the preview's after, and the spending is named",
  )
  ok(
    o1.spendingRounds?.length === 1 &&
      o1.spendingRounds[0].name === 'mcp-spend' &&
      o1.spendingRounds[0].amountKrw === 120_000 &&
      JSON.stringify(o1.payments) === JSON.stringify(o0.payments),
    'get_overview: the round is its own item, the subscription charges are unchanged',
  )
  const sc9 = (await tool(kRead.key, 'get_schedule', { from: ymNow, months: 1 })).data
  ok(
    sc9?.months?.[0]?.spendingRounds?.some(
      (r) => r.name === 'mcp-spend' && r.round === 1 && r.of === 1,
    ),
    'get_schedule: the round is in its month',
  )
  const stNow = await wState()
  const mm = mjs.monthMoney(stNow, ymNow)
  ok(mm.dist.remainder === o1.distribution.remainderKrw, "the tool's remainder is monthMoney's")
  // reverting the creation in the change history: no spending, no round, the data as before
  ok(
    apS.json?.changeSet &&
      (await W('POST', `/api/changes/${apS.json.changeSet}/revert`)).status === 200 &&
      (await spCount()) === 0 &&
      (await roundCount()) === 0 &&
      JSON.stringify(await wState()) === sp0,
    'reverting the creation in the change history: no spending, no round, the data as before',
  )
  ok(
    (await tool(kRead.key, 'list_spendings', {})).data?.spendings?.length === 0 &&
      (await overviewNow(kRead.key)).distribution.remainderKrw === o0.distribution.remainderKrw,
    'list_spendings is empty again and the remainder is back',
  )
  // a chat key: create, update (cancelled), delete, revert the delete; each is one change set
  const crt = await tool(kChat.key, 'propose_changes', {
    changes: [
      { resource: 'spendings', action: 'create', data: SP('mcp-spend-2', 'salary', 90_000) },
    ],
  })
  const apC = await tool(kChat.key, 'apply_proposal', { proposalId: crt.data?.proposalId })
  const made2 = (await wState()).spendings.find((x) => x.name === 'mcp-spend-2')
  ok(!failedCall(apC) && !!made2, 'a chat key creates a spending')
  if (made2) spendIds.push(made2.id)
  const upd = await tool(kChat.key, 'propose_changes', {
    changes: [
      {
        resource: 'spendings',
        action: 'update',
        id: made2?.id,
        data: { ...SP('mcp-spend-2', 'salary', 90_000), cancelled: true },
      },
    ],
  })
  ok(
    !failedCall(upd) &&
      upd.data.preview.months[0].remainderKrw.after -
        upd.data.preview.months[0].remainderKrw.before ===
        90_000,
    'an update to cancelled: the preview gives the 90,000 back',
  )
  const apU = await tool(kChat.key, 'apply_proposal', { proposalId: upd.data.proposalId })
  ok(
    !failedCall(apU) &&
      (await tool(kRead.key, 'list_spendings', { status: 'cancelled' })).data.spendings.length ===
        1 &&
      (await overviewNow(kRead.key)).distribution.remainderKrw === o0.distribution.remainderKrw,
    'applied: cancelled in list_spendings and the remainder is back',
  )
  const del = await tool(kChat.key, 'propose_changes', {
    changes: [{ resource: 'spendings', action: 'delete', id: made2?.id }],
  })
  ok(
    !failedCall(del) &&
      del.data.preview.rows.some((r) => r.table === 'spending_round' && r.op === 'delete'),
    'deleting: the preview shows the round going too',
  )
  const apD = await tool(kChat.key, 'apply_proposal', { proposalId: del.data?.proposalId })
  ok(
    !failedCall(apD) && (await spCount()) === 0 && (await roundCount()) === 0,
    'deleted with its rounds',
  )
  const rvD = await tool(kChat.key, 'propose_revert', { changeSetId: apD.data?.changeSetId })
  const apRv = failedCall(rvD)
    ? rvD
    : await tool(kChat.key, 'apply_proposal', { proposalId: rvD.data.proposalId })
  ok(
    !failedCall(apRv) && (await spCount()) === 1 && (await roundCount()) === 1,
    `propose_revert of the delete brings the spending and its round back (${rvD.text?.slice(0, 80)})`,
  )
  // clean up by id (W is deleted at the end too)
  for (const id of spendIds) await W('DELETE', `/api/spendings/${id}`)
  cleanups.push(async () => {
    for (const id of spendIds) await drop(W, `/api/spendings/${id}`)
  })

  // ── spending isolation: both W and X own a spending with rounds while the cross-user checks run ──
  const iso = async (U, name) => {
    const r = await U(
      'POST',
      '/api/spendings',
      SP(name, 'salary', 80_000, {
        how: 'installment',
        count: 2,
        rounds: [
          { no: 1, date: `${ymNow}-15`, amount: 40_000, state: 'left', edited: false },
          {
            no: 2,
            date: `${mjs.addYm(ymNow, 1)}-15`,
            amount: 40_000,
            state: 'left',
            edited: false,
          },
        ],
      }),
    )
    if (r.status !== 201) throw new Error(`seed spending ${name} → ${r.status} ${r.text}`)
    return r.json.id
  }
  const wSpend = await iso(W, 'iso-w-spend')
  const xSpend = await iso(X, 'iso-x-spend')
  cleanups.push(async () => {
    await drop(W, `/api/spendings/${wSpend}`)
    await drop(X, `/api/spendings/${xSpend}`)
  })
  const wSpendSet = (await wSets())[0]
  ok(
    (await spCount()) === 1 && (await roundCount()) === 2 && !!wSpendSet?.id,
    "W's spending has two rounds and a change set",
  )
  const text9 = async (k, name, args) => (await tool(k, name, args)).text
  for (const [who, key, own, foreign] of [
    ['W', kChat.key, 'iso-w-spend', 'iso-x-spend'],
    ['X', kX.key, 'iso-x-spend', 'iso-w-spend'],
  ]) {
    const lT = await tool(key, 'list_spendings', {})
    const [l, o, sc] = [
      lT.text,
      await text9(key, 'get_overview', { month: ymNow }),
      await text9(key, 'get_schedule', { from: ymNow, months: 2 }),
    ]
    ok(
      l.includes(own) && o.includes(own) && sc.includes(own),
      `${who}'s key sees its own spending in list_spendings, get_overview and get_schedule`,
    )
    ok(
      !l.includes(foreign) && !o.includes(foreign) && !sc.includes(foreign),
      `${who}'s key sees none of ${foreign === 'iso-x-spend' ? "X's" : "W's"} spending or rounds`,
    )
    ok(
      lT.data?.spendings?.length === 1 && lT.data.spendings[0].rounds.length === 2,
      `${who}'s key: exactly one spending with its two rounds`,
    )
  }
  const xProp0 = (await X('GET', '/api/proposals')).json.length
  const wProp0 = await proposalCount(wId)
  const xUpd = await tool(kX.key, 'propose_changes', {
    changes: [
      { resource: 'spendings', action: 'update', id: wSpend, data: SP('hijacked', 'salary', 1000) },
    ],
  })
  const xDel = await tool(kX.key, 'propose_changes', {
    changes: [{ resource: 'spendings', action: 'delete', id: wSpend }],
  })
  ok(
    failedCall(xUpd) &&
      failedCall(xDel) &&
      /not found|itemNotFound|Item not found/i.test(xUpd.text + xDel.text),
    `X cannot update or delete W's spending by id (${(xUpd.text ?? '').slice(0, 70)})`,
  )
  const wUpd = await tool(kChat.key, 'propose_changes', {
    changes: [{ resource: 'spendings', action: 'delete', id: xSpend }],
  })
  ok(failedCall(wUpd), "W cannot delete X's spending by id")
  const xRev = await tool(kX.key, 'propose_revert', { changeSetId: wSpendSet.id })
  ok(
    failedCall(xRev) && /not_found/.test(xRev.text),
    "X cannot propose reverting W's spending change set (not_found)",
  )
  ok(
    (await X('GET', '/api/proposals')).json.length === xProp0 &&
      (await proposalCount(wId)) === wProp0,
    'none of these made a proposal',
  )
  ok(
    (await spCount()) === 1 &&
      (await roundCount()) === 2 &&
      (await X('GET', '/api/state')).json.spendings.length === 1,
    'both spendings are unchanged',
  )
  // ── V-9: another user ──
  const wSet = ap.data.changeSetId
  const xs0 = JSON.stringify((await X('GET', '/api/state')).json)
  const wDataNow = JSON.stringify(await wState())
  ok(
    failedCall(await tool(kX.key, 'get_proposal', { proposalId: pr2.data.proposalId })),
    "X cannot read W's proposal",
  )
  ok(
    failedCall(await tool(kX.key, 'apply_proposal', { proposalId: pr2.data.proposalId })),
    "X cannot apply W's proposal",
  )
  const xr = await tool(kX.key, 'propose_revert', { changeSetId: wSet })
  ok(failedCall(xr) && /not_found/.test(xr.text), "X cannot propose reverting W's change set")
  const xu = await tool(kX.key, 'propose_changes', {
    changes: [
      {
        resource: 'subscriptions',
        action: 'update',
        id: s1.subscriptions.find((x) => x.name === 'mcp-sub').id,
        data: SUB('hijacked'),
      },
    ],
  })
  ok(
    failedCall(xu) && /not found|itemNotFound|Item not found/i.test(xu.text),
    "X cannot update W's row by id",
  )
  ok(
    JSON.stringify(await wState()) === wDataNow &&
      JSON.stringify((await X('GET', '/api/state')).json) === xs0,
    "neither user's data changed",
  )
  // row-level security of W's rows, read and written as another user: the same assertions run as the connected role
  // when it is not a superuser (a superuser bypasses RLS, so it first switches to a plain role, which needs privileges)
  const probe = async (tx) => {
    await tx`select set_config('app.user_id', ${xId}, true)`
    const seen = {}
    for (const t of ['mcp_proposal', 'spending', 'spending_round']) {
      seen[t] = (
        await tx.unsafe(`select count(*)::int as n from ${t} where user_id = $1`, [wId])
      )[0].n
      seen[`${t}.notX`] = (
        await tx.unsafe(`select count(*)::int as n from ${t} where user_id <> $1`, [xId])
      )[0].n // every row X can see is X's own
    }
    const updInner = {
      mcp_proposal: (await tx`update mcp_proposal set status = status where user_id = ${wId}`)
        .count,
      spending: (await tx`update spending set name = name where user_id = ${wId}`).count,
      spending_round: (await tx`update spending_round set amount = amount where user_id = ${wId}`)
        .count,
    }
    const delInner = {
      mcp_proposal: (await tx`delete from mcp_proposal where user_id = ${wId}`).count,
      spending: (await tx`delete from spending where user_id = ${wId}`).count,
      spending_round: (await tx`delete from spending_round where user_id = ${wId}`).count,
    }
    await tx`select set_config('app.user_id', ${wId}, true)`
    const mineInner = {}
    for (const t of ['mcp_proposal', 'spending', 'spending_round'])
      mineInner[t] = (await tx.unsafe(`select count(*)::int as n from ${t}`))[0].n
    return { seen, upd: updInner, del: delInner, mine: mineInner }
  }
  const judge = (r, who) => {
    ok(
      Object.values(r.seen).every((n) => n === 0),
      `RLS (${who}): X sees none of W's mcp_proposal, spending and spending_round rows (${JSON.stringify(r.seen)})`,
    )
    ok(
      Object.values(r.upd).every((n) => n === 0) && Object.values(r.del).every((n) => n === 0),
      `RLS (${who}): X can neither update nor delete them (${JSON.stringify([r.upd, r.del])})`,
    )
    ok(
      r.mine.mcp_proposal > 0 && r.mine.spending >= 1 && r.mine.spending_round >= 2,
      `RLS (${who}): W sees them (${JSON.stringify(r.mine)})`,
    )
  }
  const isSuper = (await sqlW`select rolsuper from pg_roles where rolname = current_user`)[0]
    .rolsuper
  if (!isSuper) judge(await sqlW.begin(probe), 'the connected non-superuser role')
  else {
    await sqlW`do $$ begin if not exists (select 1 from pg_roles where rolname = 'allot_rls_probe') then create role allot_rls_probe nosuperuser nobypassrls; end if; end $$`
    await sqlW`grant select, update, delete on mcp_proposal, spending, spending_round to allot_rls_probe`
    judge(
      await sqlW.begin(async (tx) => {
        await tx`set local role allot_rls_probe`
        return probe(tx)
      }),
      'a plain role made for the probe',
    )
  }
  // clean up by id, and the rows must be gone
  await W('DELETE', `/api/spendings/${wSpend}`)
  await X('DELETE', `/api/spendings/${xSpend}`)
  ok(
    (await spCount()) === 0 &&
      (await roundCount()) === 0 &&
      (await X('GET', '/api/state')).json.spendings.length === 0,
    'both seeded spendings and their rounds are gone',
  )
  Object.assign(S, { ymNow, mjs })
}
