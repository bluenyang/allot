import { ok } from '../lib/check.mjs'
import { mcp, A, tool, failedCall } from './context.mjs'

export async function writeApplyConfirm(S) {
  const { kChat, pr1, wState, wSets, n0, kUi, LIV, W, X, sqlW, mk, wId, SUB } = S

  // ── V-5: apply gives the preview's after ──
  const ap = await tool(kChat.key, 'apply_proposal', { proposalId: pr1.data.proposalId })
  ok(
    !failedCall(ap) && ap.data?.status === 'applied' && typeof ap.data?.changeSetId === 'string',
    'apply_proposal (chat key) applies',
  )
  const s1 = await wState()
  ok(
    s1.subscriptions.some((x) => x.name === 'mcp-sub') && s1.living.food === 111000,
    'the data now holds both changes',
  )
  const ov = await tool(kChat.key, 'get_overview', {})
  ok(
    ov.data?.subscriptionTransfer?.transferKrw === pr1.data.preview.months[0].transferKrw.after,
    `this month's transfer = the preview's after (${ov.data?.subscriptionTransfer?.transferKrw})`,
  )
  const sets = await wSets()
  ok(
    sets.length === n0 + 1 &&
      sets[0].id === ap.data.changeSetId &&
      sets[0].actorKind === 'api_key' &&
      sets[0].actorId === kChat.id &&
      sets[0].actorLabel === 'w-chat' &&
      sets[0].proposalId === pr1.data.proposalId,
    'one new change set: api_key, key id, key name, proposal id',
  )
  const again = await tool(kChat.key, 'apply_proposal', { proposalId: pr1.data.proposalId })
  ok(failedCall(again) && /not_pending/.test(again.text), 'applying again is refused (not_pending)')
  ok((await wSets()).length === n0 + 1, 'and wrote nothing')

  // ── V-6 (tools): a screen-confirm key cannot apply ──
  const pr2 = await tool(kUi.key, 'propose_changes', {
    changes: [{ resource: 'living', action: 'update', data: LIV(222000) }],
  })
  ok(
    !failedCall(pr2) && pr2.data.confirm === 'ui' && /Pending changes/.test(pr2.data.next),
    'a screen-confirm proposal says the user confirms it in Allot',
  )
  const refuse = await tool(kUi.key, 'apply_proposal', { proposalId: pr2.data.proposalId })
  ok(
    failedCall(refuse) && /wrong_confirm/.test(refuse.text),
    'apply_proposal is refused for a screen-confirm key',
  )
  const gp = await tool(kUi.key, 'get_proposal', { proposalId: pr2.data.proposalId })
  ok(
    !failedCall(gp) && gp.data.status === 'pending' && gp.data.preview?.rows?.length === 1,
    'get_proposal returns the state and preview',
  )
  ok((await wState()).living.food === 111000, 'nothing was applied')
  const cross = await tool(kChat.key, 'get_proposal', { proposalId: pr2.data.proposalId })
  ok(failedCall(cross) && /not_found/.test(cross.text), "a key cannot read another key's proposal")
  const crossApply = await tool(kChat.key, 'apply_proposal', { proposalId: pr2.data.proposalId })
  ok(failedCall(crossApply), "a key cannot apply another key's proposal")

  // ── V-6 (screen API): the user confirms or rejects ──
  const listed = await W('GET', '/api/proposals?status=pending')
  const mine = (listed.json ?? []).find((x) => x.id === pr2.data.proposalId)
  ok(
    listed.status === 200 &&
      !!mine &&
      mine.keyName === 'w-ui' &&
      mine.confirm === 'ui' &&
      mine.keyUsable === true &&
      mine.preview?.rows?.length === 1 &&
      mine.baseHash === undefined &&
      mine.userId === undefined,
    'GET /api/proposals lists it with its key, method and preview (no fingerprint, no owner)',
  )
  ok(
    (await W('GET', '/api/state')).json.pendingProposals === (listed.json ?? []).length,
    'the state carries the pending count for the badge',
  )
  ok(
    (await W('GET', '/api/proposals?status=nope')).status === 400,
    'an unknown status filter is 400',
  )
  const h1 = await W('GET', '/api/proposals?status=handled&limit=1')
  ok(
    h1.status === 200 && h1.json.length === 1 && h1.json[0].status !== 'pending',
    'status=handled lists handled proposals, a page at a time',
  )
  const h2 = await W(
    'GET',
    `/api/proposals?status=handled&limit=1&before=${encodeURIComponent(h1.json[0]?.createdAt)}&beforeId=${encodeURIComponent(h1.json[0]?.id)}`,
  )
  ok(
    h2.status === 200 && (h2.json.length === 0 || h2.json[0].id !== h1.json[0].id),
    'the next page starts after the last one shown',
  )
  ok(
    (await W('GET', '/api/proposals?status=handled&before=2026-01-01')).status === 400,
    'before without beforeId is 400',
  )
  ok(
    (await W('GET', `/api/proposals/${pr2.data.proposalId}`)).json?.id === pr2.data.proposalId,
    'GET /api/proposals/:id',
  )
  for (const [m, path] of [
    ['GET', ''],
    ['POST', '/apply'],
    ['POST', '/reject'],
  ]) {
    const r = await X(m, `/api/proposals/${pr2.data.proposalId}${path}`)
    ok(r.status === 404, `X: ${m} W's proposal${path} → ${r.status} (want 404)`)
  }
  ok((await X('GET', '/api/proposals')).json.length === 0, "X's list holds none of W's")
  const anon = await mcp(A, kUi.key, { jsonrpc: '2.0', id: 9, method: 'tools/list' })
  ok(anon.status === 200, 'the key still works at the MCP endpoint')
  const viaKey = await W('GET', '/api/proposals', undefined, {
    authorization: `Bearer ${kUi.key}`,
    cookie: '',
  })
  ok(
    viaKey.status === 401,
    `a key is no session: GET /api/proposals with a key → ${viaKey.status} (want 401)`,
  )
  const en = await W('POST', `/api/proposals/${pr1.data.proposalId}/apply`, undefined, {
    'accept-language': 'en',
  })
  const ko = await W('POST', `/api/proposals/${pr1.data.proposalId}/apply`, undefined, {
    'accept-language': 'ko',
  })
  ok(
    en.status === 409 &&
      /already been handled/.test(en.json?.error) &&
      ko.status === 409 &&
      /이미 처리/.test(ko.json?.error) &&
      en.json?.code === 'not_pending',
    'a handled proposal: 409 in the request language, with a code',
  )
  const okApply = await W('POST', `/api/proposals/${pr2.data.proposalId}/apply`)
  ok(
    okApply.status === 200 && typeof okApply.json?.changeSet === 'string',
    `POST /api/proposals/:id/apply → ${okApply.status}`,
  )
  ok((await wState()).living.food === 222000, 'the screen confirmation applied it')
  const afterSets = await wSets()
  ok(
    afterSets[0].id === okApply.json.changeSet &&
      afterSets[0].actorKind === 'api_key' &&
      afterSets[0].actorId === kUi.id &&
      afterSets[0].actorLabel === 'w-ui' &&
      afterSets[0].proposalId === pr2.data.proposalId,
    'confirming on the screen: the actor is still the proposing key and the set names the proposal',
  )
  const dec =
    await sqlW`select decided_by, status, change_set_id from mcp_proposal where id = ${pr2.data.proposalId}`
  ok(
    dec[0].decided_by === 'user' &&
      dec[0].status === 'applied' &&
      dec[0].change_set_id === okApply.json.changeSet,
    'the proposal records that the user decided',
  )
  const prRej = await tool(kUi.key, 'propose_changes', {
    changes: [{ resource: 'living', action: 'update', data: LIV(555000) }],
  })
  const rj = await W('POST', `/api/proposals/${prRej.data.proposalId}/reject`)
  ok(
    rj.status === 204 &&
      (await tool(kUi.key, 'get_proposal', { proposalId: prRej.data.proposalId })).data?.status ===
        'rejected',
    'reject → 204 and get_proposal says rejected',
  )
  ok(
    (await W('POST', `/api/proposals/${prRej.data.proposalId}/apply`)).status === 409,
    'a rejected proposal cannot be applied (409)',
  )
  ok(
    (await W('POST', `/api/proposals/${prRej.data.proposalId}/reject`)).status === 409,
    'nor rejected again (409)',
  )
  ok((await wState()).living.food === 222000, 'and nothing changed')
  ok((await W('POST', '/api/proposals/nope/apply')).status === 404, 'an unknown id is 404')
  // a revoked key: its pending proposal can no longer be confirmed, on the screen either
  const kGone = await mk(W, { name: 'w-gone', write: true })
  const prGone = await tool(kGone.key, 'propose_changes', {
    changes: [{ resource: 'living', action: 'update', data: LIV(666000) }],
  })
  ok((await W('DELETE', `/api/keys/${kGone.id}`)).status === 204, 'the key is revoked')
  const ga = await W('POST', `/api/proposals/${prGone.data.proposalId}/apply`)
  ok(
    ga.status === 409 &&
      ga.json?.code === 'key_unusable' &&
      (await wState()).living.food === 222000,
    `the revoked key's proposal cannot be applied on the screen → ${ga.status} ${ga.json?.code}`,
  )
  const gl = (await W('GET', '/api/proposals?status=pending')).json.find(
    (x) => x.id === prGone.data.proposalId,
  )
  ok(gl?.keyUsable === false, 'the list says its key is no longer usable')
  ok(
    (await W('POST', `/api/proposals/${prGone.data.proposalId}/reject`)).status === 204,
    'the user can still reject it',
  )

  // ── V-7: stale, expired, the pending cap ──
  const pr3 = await tool(kChat.key, 'propose_changes', {
    changes: [{ resource: 'living', action: 'update', data: LIV(333000) }],
  })
  ok(
    (await W('PUT', '/api/living', LIV(120000))).status === 200,
    'the data is changed on the screen after proposing',
  )
  const st = await tool(kChat.key, 'apply_proposal', { proposalId: pr3.data.proposalId })
  ok(failedCall(st) && /stale/.test(st.text), 'apply → stale (propose again)')
  ok(
    (await tool(kChat.key, 'get_proposal', { proposalId: pr3.data.proposalId })).data?.status ===
      'stale' && (await wState()).living.food === 120000,
    'the proposal is stale and the screen change stays',
  )
  const pr4 = await tool(kChat.key, 'propose_changes', {
    changes: [{ resource: 'living', action: 'update', data: LIV(444000) }],
  })
  await sqlW`update mcp_proposal set expires_at = now() - interval '1 second' where id = ${pr4.data.proposalId}`
  const ex = await tool(kChat.key, 'apply_proposal', { proposalId: pr4.data.proposalId })
  ok(
    failedCall(ex) &&
      /expired/.test(ex.text) &&
      (await tool(kChat.key, 'get_proposal', { proposalId: pr4.data.proposalId })).data?.status ===
        'expired',
    'an expired proposal is refused and marked expired',
  )
  const ttl =
    await sqlW`select extract(epoch from (expires_at - created_at))::int as s, confirm from mcp_proposal where id = ${pr2.data.proposalId}`
  ok(ttl[0].s === 24 * 3600 && ttl[0].confirm === 'ui', 'a screen proposal expires after 24 hours')
  const ttl2 =
    await sqlW`select extract(epoch from (expires_at - created_at))::int as s from mcp_proposal where id = ${pr3.data.proposalId}`
  ok(ttl2[0].s === 15 * 60, 'a chat proposal expires after 15 minutes')
  await sqlW`update mcp_proposal set status = 'rejected' where user_id = ${wId} and status = 'pending'`
  let last
  for (let i = 0; i <= 20; i++) {
    last = await tool(kUi.key, 'propose_changes', {
      changes: [{ resource: 'checks', action: 'create', data: { text: `cap${i}`, done: false } }],
    })
    if (i < 20 && failedCall(last)) {
      ok(false, `pending proposal ${i + 1} refused early: ${last.text.slice(0, 100)}`)
      break
    }
  }
  ok(failedCall(last) && /too_many/.test(last.text), 'the 21st pending proposal is refused')
  await sqlW`update mcp_proposal set status = 'rejected' where user_id = ${wId} and status = 'pending'`

  // ── V-8: the AI reverts what it applied ──
  const before8 = JSON.stringify(await wState())
  const pr5 = await tool(kChat.key, 'propose_changes', {
    changes: [
      { resource: 'subscriptions', action: 'create', data: SUB('mcp-sub-2') },
      {
        resource: 'events',
        action: 'create',
        data: { when: '2031-01', kind: 'k', title: 'mcp-event', state: 'todo' },
      },
    ],
  })
  const ap5 = await tool(kChat.key, 'apply_proposal', { proposalId: pr5.data.proposalId })
  ok(!failedCall(ap5) && JSON.stringify(await wState()) !== before8, 'a second change is applied')
  const rv = await tool(kChat.key, 'propose_revert', {
    changeSetId: ap5.data.changeSetId,
    note: 'undo',
  })
  ok(
    !failedCall(rv) &&
      rv.data.revertOf === ap5.data.changeSetId &&
      rv.data.preview.rows.length === 2,
    'propose_revert has the rows it would undo',
  )
  ok(JSON.stringify(await wState()) !== before8, 'proposing the revert changes nothing yet')
  const rap = await tool(kChat.key, 'apply_proposal', { proposalId: rv.data.proposalId })
  ok(
    !failedCall(rap) && JSON.stringify(await wState()) === before8,
    'after applying the revert the data is as before',
  )
  const sets8 = await wSets()
  ok(
    sets8[0].id === rap.data.changeSetId &&
      sets8[0].revertOf === ap5.data.changeSetId &&
      sets8[0].actorKind === 'api_key',
    'the new set has revert_of and the key as actor',
  )
  ok(
    sets8.find((x) => x.id === ap5.data.changeSetId)?.revertedBy === rap.data.changeSetId,
    'the original set is marked as reverted',
  )
  ok(
    failedCall(await tool(kChat.key, 'propose_revert', { changeSetId: ap5.data.changeSetId })),
    'reverting it a second time is refused',
  )
  // the screen's own revert button works on an AI set (spec 009 V-8)
  const pr6 = await tool(kChat.key, 'propose_changes', {
    changes: [
      {
        resource: 'events',
        action: 'create',
        data: { when: '2031-02', kind: 'k', title: 'mcp-event-2', state: 'todo' },
      },
    ],
  })
  const ap6 = await tool(kChat.key, 'apply_proposal', { proposalId: pr6.data.proposalId })
  const before6 = JSON.stringify((await wState()).events.filter((e) => e.title === 'mcp-event-2'))
  const ui = await W('POST', `/api/changes/${ap6.data.changeSetId}/revert`)
  ok(
    ui.status === 200 &&
      before6 !== '[]' &&
      (await wState()).events.every((e) => e.title !== 'mcp-event-2'),
    `the screen's revert works on an AI change set → ${ui.status}`,
  )
  Object.assign(S, { ap, s1, pr2 })
}
