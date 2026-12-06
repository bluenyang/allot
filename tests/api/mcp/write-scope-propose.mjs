import postgres from 'postgres'

import { ok } from '../lib/check.mjs'
import { client, mcp, A, made, createUser, TOOLS, tool, failedCall } from './context.mjs'

export async function writeScopePropose(S) {
  const PASS = 'v4-pass-12345'
  const wId = await createUser('w')
  // W's rows are under row-level security: this connection acts as W (a non-superuser role, as on the test server, sees nothing otherwise)
  const sqlW = postgres(process.env.DATABASE_URL, { max: 1, connection: { 'app.user_id': wId } })
  const xId = await createUser('x')
  const W = client()
  const X = client()
  const wEmail = made.find((u) => u.id === wId).email
  const xEmail = made.find((u) => u.id === xId).email
  ok(
    (await W.signIn(wEmail, PASS)).status === 200 && (await X.signIn(xEmail, PASS)).status === 200,
    'W and X sign in',
  )
  const mk = async (U, body) => {
    const r = await U('POST', '/api/keys', { expiresInDays: 30, ...body })
    if (r.status !== 201)
      throw new Error(`create key ${JSON.stringify(body)} → ${r.status} ${r.text}`)
    return { key: r.json.key, id: r.json.item.id }
  }
  const kRead = await mk(W, { name: 'w-read' })
  const kUi = await mk(W, { name: 'w-ui', write: true })
  const kChat = await mk(W, { name: 'w-chat', write: true, confirm: 'chat' })
  const kX = await mk(X, { name: 'x-chat', write: true, confirm: 'chat' })
  const WRITE_TOOLS = ['propose_changes', 'propose_revert', 'get_proposal', 'apply_proposal']
  const names = async (k) => ((await mcp(A, k)).json?.result?.tools ?? []).map((t) => t.name)

  // ── V-3: scope ──
  const rn = await names(kRead.key)
  ok(
    rn.length === TOOLS.length &&
      [
        'list_spendings',
        'get_budget',
        'list_accounts',
        'search',
        'list_notifications',
        'get_income',
      ].every((n) => rn.includes(n)) &&
      WRITE_TOOLS.every((n) => !rn.includes(n)),
    'a read key: tools/list has the twelve read tools (list_spendings, get_budget, list_accounts, search, list_notifications and get_income among them) and no write tool',
  )
  for (const [name, args] of [
    ['propose_changes', { changes: [] }],
    ['apply_proposal', { proposalId: 'x' }],
    ['get_proposal', { proposalId: 'x' }],
    ['propose_revert', { changeSetId: 'x' }],
  ]) {
    ok(failedCall(await tool(kRead.key, name, args)), `a read key calling ${name} is an MCP error`)
  }
  const un = await mcp(A, kUi.key)
  const utools = un.json?.result?.tools ?? []
  ok(
    utools.length === 16 && WRITE_TOOLS.every((n) => utools.some((t) => t.name === n)),
    `a write key: sixteen tools (twelve read with get_income, spec 014 S-10, and four write) (${utools.length})`,
  )
  ok(
    utools.find((t) => t.name === 'apply_proposal')?.annotations?.destructiveHint === true &&
      utools.find((t) => t.name === 'get_proposal')?.annotations?.readOnlyHint === true &&
      utools.find((t) => t.name === 'propose_changes')?.annotations?.readOnlyHint === false,
    'annotations: apply is destructive, get is read-only, propose is not read-only',
  )
  ok(
    utools.every((t) => typeof t.description === 'string' && /^[\x20-\x7e]+$/.test(t.description)),
    'write tool descriptions are English text',
  )
  const pc = utools.find((t) => t.name === 'propose_changes')
  ok(
    JSON.stringify(pc?.inputSchema ?? {}).includes('subscriptions') &&
      JSON.stringify(pc?.inputSchema ?? {}).includes('remainder-split') &&
      JSON.stringify(pc?.inputSchema ?? {}).includes('spendings') &&
      /spendings/.test(pc?.description ?? ''),
    'propose_changes advertises the resource shapes (spendings too)',
  )
  ok(
    ['living-items', 'accounts', 'balances', 'cards'].every((r) =>
      JSON.stringify(pc?.inputSchema ?? {}).includes(`"${r}"`),
    ) &&
      /buffer/.test(pc?.description ?? '') &&
      /maturity/.test(pc?.description ?? '') &&
      /mini PC/.test(pc?.description ?? ''),
    'propose_changes advertises living items, accounts, balances and cards, the buffer use and the two examples (spec 013 S-10)',
  )
  ok(
    JSON.stringify(pc?.inputSchema ?? {}).includes('"month-adjusts"') &&
      /month adjustments/.test(pc?.description ?? '') &&
      /afterMaturity/.test(pc?.description ?? ''),
    'propose_changes advertises the month adjustments and afterMaturity (spec 013 S-14, S-15)',
  )
  console.log(
    `INFO propose_changes input schema: ${JSON.stringify(pc?.inputSchema ?? {}).length} bytes`,
  )

  // without the badge's number, which a proposal changes by existing
  const wState = async () => {
    const { pendingProposals: _p, ...rest } = (await W('GET', '/api/state')).json
    return rest
  }
  const wSets = async () => (await W('GET', '/api/changes?limit=200')).json
  const proposalCount = async (uid) =>
    Number((await sqlW`select count(*)::int as n from mcp_proposal where user_id = ${uid}`)[0].n)
  const SUB = (name, over = {}) => ({
    name,
    category: 'tool',
    plan: 'p',
    amount: 12000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    nextDate: '2031-01-15',
    path: 'direct',
    verified: false,
    ...over,
  })
  const LIV = (food) => ({ food, transit: 20000, allowance: 30000 })

  // ── V-4: propose changes nothing ──
  const s0 = JSON.stringify(await wState())
  const n0 = (await wSets()).length
  const pr1 = await tool(kChat.key, 'propose_changes', {
    note: 'v4',
    changes: [
      { resource: 'subscriptions', action: 'create', data: SUB('mcp-sub') },
      { resource: 'living', action: 'update', data: LIV(111000) },
    ],
  })
  ok(
    !failedCall(pr1) &&
      typeof pr1.data?.proposalId === 'string' &&
      pr1.data.confirm === 'chat' &&
      pr1.data.status === 'pending',
    `propose_changes → proposal ${pr1.data?.status} (${pr1.data?.confirm})`,
  )
  // a fresh user has no living items yet: the old living resource makes the three coded ones (spec 013 S-2)
  const pr1Rows = pr1.data?.preview?.rows ?? []
  ok(
    pr1Rows.length === 4 &&
      pr1Rows.filter((r) => r.table === 'living_item' && r.op === 'insert').length === 3 &&
      pr1Rows.some((r) => r.table === 'subscription') &&
      pr1.data.preview.months?.length === 2 &&
      pr1.data.preview.months[0].transferKrw.after !== undefined,
    `the preview has rows (${pr1Rows.map((r) => r.table)}) and two months of transfer and distribution`,
  )
  ok(
    /user agrees/.test(pr1.data?.next ?? ''),
    'a chat proposal tells the AI to show the preview and wait for the user',
  )
  ok(
    JSON.stringify(await wState()) === s0 && (await wSets()).length === n0,
    'the data and the history are unchanged after proposing',
  )
  const cnt1 = await proposalCount(wId)
  const overlap = await tool(kChat.key, 'propose_changes', {
    changes: [
      {
        resource: 'phases',
        action: 'create',
        data: { label: 'P', name: 'a', from: '2031-01', to: '2031-06', amounts: {} },
      },
      {
        resource: 'phases',
        action: 'create',
        data: { label: 'P', name: 'b', from: '2031-03', to: null, amounts: {} },
      },
    ],
  })
  ok(
    failedCall(overlap) && /Change 2/.test(overlap.text) && /verlap/.test(overlap.text),
    `an overlapping phase: no proposal, the reason is returned (${overlap.text.slice(0, 120)})`,
  )
  ok((await proposalCount(wId)) === cnt1, 'a refused proposal is not stored')
  const many = await tool(kChat.key, 'propose_changes', {
    changes: Array.from({ length: 21 }, (_, i) => ({
      resource: 'checks',
      action: 'create',
      data: { text: `c${i}`, done: false },
    })),
  })
  ok(failedCall(many) && (await proposalCount(wId)) === cnt1, '21 changes are refused')
  const badDate = await tool(kChat.key, 'propose_changes', {
    changes: [
      { resource: 'subscriptions', action: 'create', data: SUB('x', { nextDate: '2031-02-30' }) },
    ],
  })
  ok(
    failedCall(badDate) &&
      /[Nn]o such date|dateInvalid|date/.test(badDate.text) &&
      !/dateInvalid|serviceNameReq/.test(badDate.text),
    `a rule message reaches the AI in English (${(badDate.error?.message ?? badDate.text).slice(0, 140)})`,
  )
  // envelopes are strict (review 6): nothing unknown is dropped silently
  const cnt6 = await proposalCount(wId)
  const withExtra = await tool(kChat.key, 'propose_changes', {
    changes: [{ resource: 'checks', action: 'create', data: { text: 'x', done: false }, extra: 1 }],
  })
  ok(
    failedCall(withExtra) && /nrecognized/.test(withExtra.error?.message ?? withExtra.text),
    `an extra field on a change is refused (${(withExtra.error?.message ?? withExtra.text).slice(0, 100)})`,
  )
  const idOnSingle = await tool(kChat.key, 'propose_changes', {
    changes: [{ resource: 'living', action: 'update', id: 'x', data: LIV(1) }],
  })
  ok(failedCall(idOnSingle), 'an id on a single-row resource (living) is refused, not dropped')
  ok(
    failedCall(
      await tool(kChat.key, 'propose_changes', {
        changes: [{ resource: 'checks', action: 'create', data: { text: 'x', done: false } }],
        force: true,
      }),
    ),
    'an extra top-level field is refused',
  )
  ok(
    failedCall(await tool(kChat.key, 'get_proposal', { proposalId: 'x', extra: 1 })) &&
      failedCall(await tool(kChat.key, 'apply_proposal', { proposalId: 'x', extra: 1 })) &&
      failedCall(await tool(kChat.key, 'propose_revert', { changeSetId: 'x', extra: 1 })),
    'extra fields are refused by the other three tools',
  )
  ok((await proposalCount(wId)) === cnt6, 'and no proposal was stored')
  // accounts are an AI resource since spec 013 S-10; debts are not
  const debt = await tool(kChat.key, 'propose_changes', {
    changes: [
      {
        resource: 'debts',
        action: 'create',
        data: { name: 'x', principal: 1, rate: '', method: '', plan: '' },
      },
    ],
  })
  ok(failedCall(debt) && (await proposalCount(wId)) === cnt6, 'debts cannot be proposed')
  Object.assign(S, {
    wId,
    sqlW,
    xId,
    W,
    X,
    mk,
    kRead,
    kUi,
    kChat,
    kX,
    wState,
    wSets,
    proposalCount,
    SUB,
    LIV,
    n0,
    pr1,
  })
}
