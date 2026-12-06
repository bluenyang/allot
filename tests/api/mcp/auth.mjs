import { ok } from '../lib/check.mjs'
import {
  BASE,
  MCP_PATH,
  sql,
  sha,
  newKey,
  RPC,
  ACCEPT,
  bearer,
  mcpAuth,
  mcp,
  insertKey,
  A,
  aId,
  createUser,
} from './context.mjs'

export async function authMode() {
  // ── the good key works ──
  const good = await insertKey(aId)
  const g = await mcp(A, good)
  ok(
    g.status === 200 && g.json?.jsonrpc === '2.0' && g.json?.id === 1,
    `a valid key: tools/list → ${g.status}`,
  )
  ok(!g.headers.get('mcp-session-id'), 'stateless: no session id is handed out')
  const init = await mcp(A, good, {
    jsonrpc: '2.0',
    id: 2,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'v4', version: '1' },
    },
  })
  ok(
    init.status === 200 && init.json?.result?.serverInfo?.name === 'allot',
    `initialize → ${init.status}, server ${init.json?.result?.serverInfo?.name}`,
  )

  // ── every refusal looks the same ──
  const revoked = await insertKey(aId)
  await sql`delete from apikey where key = ${sha(revoked)}`
  const expired = await insertKey(aId, { expiresAt: new Date(Date.now() - 60_000) })
  const disabled = await insertKey(aId, { enabled: false })
  const noScope = await insertKey(aId, { permissions: '{"other":["read"]}' })
  const bannedId = await createUser('banned')
  const bannedKey = await insertKey(bannedId)
  const banned = await A('POST', `/api/admin/users/${bannedId}/ban`, { reason: 'v4' })
  ok(banned.status === 200, `ban the user of a key → ${banned.status}`)
  const pendingId = await createUser('pending')
  const pendingKey = await insertKey(pendingId)
  await sql`update "user" set status = 'pending' where id = ${pendingId}`
  const goodStill = await mcp(A, good)
  ok(goodStill.status === 200, `the good key still works → ${goodStill.status}`)

  const cases = [
    ['no Authorization header', null],
    ['an unknown key', bearer(newKey())],
    ['a revoked key', bearer(revoked)],
    ['an expired key', bearer(expired)],
    ['a disabled key', bearer(disabled)],
    ['a key without the mcp scope', bearer(noScope)],
    ["a banned account's key", bearer(bannedKey)],
    ["a pending account's key", bearer(pendingKey)],
    ['the Basic scheme', `Basic ${Buffer.from('a:b').toString('base64')}`],
    ['an empty token', 'Bearer '],
    ['a short token', 'Bearer x'],
    ['the right key with a different scheme', `Token ${good}`],
  ]
  const seen = []
  for (const [what, auth] of cases) {
    const r = await mcpAuth(A, auth)
    seen.push({ what, status: r.status, text: r.text, www: r.headers.get('www-authenticate') })
  }
  const same = seen.every(
    (s) => s.status === 401 && s.text === '{"error":"unauthorized"}' && s.www === 'Bearer',
  )
  for (const s of seen)
    ok(
      s.status === 401 && s.text === '{"error":"unauthorized"}' && s.www === 'Bearer',
      `${s.what} → ${s.status} ${s.text} (WWW-Authenticate ${s.www})`,
    )
  ok(
    same && new Set(seen.map((s) => `${s.status}|${s.text}|${s.www}`)).size === 1,
    'all refusals are byte-identical',
  )

  // ── other ways in and out ──
  const cookieOnly = await A('POST', MCP_PATH, RPC, { accept: ACCEPT })
  ok(
    cookieOnly.status === 401,
    `a session cookie alone on ${MCP_PATH} → ${cookieOnly.status} (want 401)`,
  )
  for (const [m, p] of [
    ['GET', '/api/state'],
    ['GET', '/api/me'],
    ['GET', '/api/keys'],
  ]) {
    const r = await A(m, p, undefined, { authorization: `Bearer ${good}` }, false)
    ok(r.status === 401, `the key on ${m} ${p} → ${r.status} (want 401)`)
  }
  for (const m of ['GET', 'DELETE', 'PUT']) {
    const r = await A(
      m,
      MCP_PATH,
      undefined,
      { accept: ACCEPT, authorization: `Bearer ${good}` },
      false,
    )
    ok(
      r.status === 405 && r.headers.get('allow') === 'POST',
      `${m} ${MCP_PATH} → ${r.status} (want 405, Allow POST)`,
    )
  }
  const big = await mcp(
    A,
    good,
    JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/list',
      params: { pad: 'x'.repeat(65 * 1024) },
    }),
  )
  ok(big.status === 413, `a 65 KB body → ${big.status} (want 413)`)
  const small = await mcp(
    A,
    good,
    JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/list',
      params: { pad: 'x'.repeat(60 * 1024) },
    }),
  )
  ok(small.status === 200, `a 60 KB body → ${small.status} (want 200)`)
  const foreign = await mcp(A, good, RPC, { origin: 'https://evil.example' })
  ok(foreign.status === 403, `an untrusted Origin → ${foreign.status} (want 403)`)
  const own = await mcp(A, good, RPC, { origin: BASE })
  ok(own.status === 200, `the server's own Origin → ${own.status} (want 200)`)
  const notJson = await mcp(A, good, '{not json')
  ok(
    notJson.status === 400 && notJson.json?.error?.code === -32700,
    `invalid JSON → ${notJson.status} ${notJson.json?.error?.code} (want 400, -32700)`,
  )

  // ── the limit per key: 120 a minute ──
  const busy = await insertKey(aId)
  let firstLimited = 0
  for (let i = 1; i <= 125; i++) {
    const r = await mcp(A, busy)
    if (r.status === 429) {
      firstLimited = i
      break
    }
    if (r.status !== 200) {
      firstLimited = -i
      break
    }
  }
  ok(
    firstLimited === 121,
    `per-key limit: the 121st request in a minute is the first 429 (got ${firstLimited})`,
  )
  const [{ n: rows }] = await sql`select count(*)::int as n from apikey where key = ${sha(busy)}`
  ok(rows === 1, 'a limited key is not deleted')

  // ── an account that may not use the app gets the plain 401 even over the key's limit (review finding 3) ──
  const limitedBannedId = await createUser('limited-banned')
  const limitedPendingId = await createUser('limited-pending')
  let overLimit = 0
  for (const [what, uid, block] of [
    [
      'banned',
      limitedBannedId,
      () => A('POST', `/api/admin/users/${limitedBannedId}/ban`, { reason: 'v4' }),
    ],
    [
      'pending',
      limitedPendingId,
      () => sql`update "user" set status = 'pending' where id = ${limitedPendingId}`,
    ],
  ]) {
    const k = await insertKey(uid)
    let n = 0
    for (; n < 125; n++) if ((await mcp(A, k)).status === 429) break
    ok(
      n === 120,
      `${what}-to-be account: its active key reaches the limit after 120 requests (${n})`,
    )
    await block()
    const r = await mcp(A, k)
    ok(
      r.status === 401 &&
        r.text === seen[0].text &&
        r.headers.get('www-authenticate') === seen[0].www,
      `a ${what} account's key over its limit: the common 401, not 429 (${r.status})`,
    )
    overLimit++
  }

  // ── the limit per address: 20 failures in 10 minutes, the 21st is 429 ──
  // This process has made `cases.length` failures above, and the cookie-only call has none of the
  // Authorization header, which counts as one more. Calls refused before the check (405, 413, 403)
  // and the key on other paths do not count.
  let counted = cases.length + 1 + overLimit
  let last
  for (let i = 0; i < 40; i++) {
    last = await mcp(A, newKey())
    if (last.status === 429) break
    counted++
  }
  ok(counted === 20, `the 20th failure is the last that gets a 401 (counted ${counted})`)
  ok(
    last?.status === 429 &&
      !!last.headers.get('retry-after') &&
      last.json?.error === 'too_many_requests',
    `the 21st failure → ${last?.status}, Retry-After ${last?.headers.get('retry-after')} (want 429)`,
  )
  const blockedGood = await mcp(A, good)
  ok(
    blockedGood.status === 429,
    `from a blocked address even a valid key waits → ${blockedGood.status} (want 429)`,
  )
}
