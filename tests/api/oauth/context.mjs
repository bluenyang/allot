import { randomBytes, createHash } from 'node:crypto'

import { ok } from '../lib/check.mjs'

export const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
export const ACCEPT = 'application/json, text/event-stream'
export const REDIRECT = 'http://127.0.0.1:7777/callback'
export const RESOURCE = `${BASE}/mcp`
export const b64url = (b) => Buffer.from(b).toString('base64url')

export function client() {
  let cookie = ''
  const api = async (method, path, body, headers = {}, useCookie = true) => {
    const form = body instanceof URLSearchParams
    const all = {
      ...(form
        ? { 'content-type': 'application/x-www-form-urlencoded' }
        : { 'content-type': 'application/json' }),
      origin: BASE,
      ...(cookie && useCookie ? { cookie } : {}),
      ...headers,
    }
    for (const k of Object.keys(all)) if (all[k] === undefined) delete all[k]
    const res = await fetch(BASE + path, {
      method,
      headers: all,
      redirect: 'manual',
      body:
        body === undefined
          ? undefined
          : form
            ? body.toString()
            : typeof body === 'string'
              ? body
              : JSON.stringify(body),
    })
    const set = res.headers.getSetCookie?.() ?? []
    if (set.length && useCookie) cookie = set.map((c) => c.split(';')[0]).join('; ')
    const text = await res.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = text
    }
    return { status: res.status, json, text, headers: res.headers }
  }
  api.signIn = (email, password) => api('POST', '/api/auth/sign-in/email', { email, password })
  return api
}

export const A = client()
export const anon = client()
export let rpcId = 0
/** One MCP call to `path` with an Authorization value (null: none). */
export const mcp = (
  auth,
  body = { jsonrpc: '2.0', id: ++rpcId, method: 'tools/list' },
  path = '/mcp',
) =>
  anon(
    'POST',
    path,
    body,
    { accept: ACCEPT, origin: undefined, ...(auth ? { authorization: auth } : {}) },
    false,
  )
export const tool = async (token, name, args = {}) => {
  const r = await mcp(`Bearer ${token}`, {
    jsonrpc: '2.0',
    id: ++rpcId,
    method: 'tools/call',
    params: { name, arguments: args },
  })
  return {
    status: r.status,
    data: r.json?.result?.structuredContent,
    failed: !!r.json?.error || r.json?.result?.isError === true || r.status >= 400,
    text: r.text,
  }
}

/** Where an answer sends the browser: a 302's Location, or the { redirect, url } Better Auth gives a fetch request. */
export const dest = (r) =>
  r.headers.get('location') ??
  (r.json?.redirect && typeof r.json.url === 'string' ? r.json.url : '')
export const sent = (r) => r.status === 302 || (r.status === 200 && r.json?.redirect === true)

export const pkce = () => {
  const verifier = b64url(randomBytes(32))
  return { verifier, challenge: b64url(createHash('sha256').update(verifier).digest()) }
}
export const authorizeUrl = (clientId, scope, p, over = {}) => {
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT,
    scope,
    state: 's-' + randomBytes(4).toString('hex'),
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
    resource: RESOURCE,
    ...over,
  })
  for (const [k, v] of Object.entries(over)) if (v === null) q.delete(k)
  return `/api/auth/oauth2/authorize?${q}`
}
/** authorize (signed in) → consent with one permission → code → tokens. */
export async function connect(
  who,
  clientId,
  permission,
  requested = 'openid offline_access allot:read allot:propose allot:apply',
) {
  const p = pkce()
  const az = await who('GET', authorizeUrl(clientId, requested, p))
  const to = dest(az)
  ok(
    sent(az) && to.startsWith('/oauth/consent?') && /[?&]sig=/.test(to),
    `authorize while signed in → the consent screen (${az.status} ${to.slice(0, 40)})`,
  )
  const query = to.slice(to.indexOf('?') + 1)
  const info = await who('GET', `/api/oauth-apps/request?q=${encodeURIComponent(query)}`)
  ok(
    info.status === 200 &&
      info.json?.name === 'V4 Test App' &&
      info.json.redirectHost === '127.0.0.1:7777' &&
      info.json.localhostOnly === true,
    `the consent screen names the app, its callback host and the localhost warning (${info.status} ${info.json?.name})`,
  )
  const cs = await who('POST', '/api/auth/oauth2/consent', {
    accept: true,
    scope: `${permission} openid offline_access`,
    oauth_query: query,
  })
  const back = new URL(cs.json?.url ?? 'http://x/', BASE)
  ok(
    cs.status === 200 &&
      back.origin + back.pathname === REDIRECT &&
      back.searchParams.get('code') &&
      back.searchParams.get('iss') === BASE,
    `consent → back to the client with a code and iss (${cs.status} ${back.origin}${back.pathname} iss=${back.searchParams.get('iss')})`,
  )
  const tk = await anon(
    'POST',
    '/api/auth/oauth2/token',
    new URLSearchParams({
      grant_type: 'authorization_code',
      code: back.searchParams.get('code') ?? '',
      redirect_uri: REDIRECT,
      client_id: clientId,
      code_verifier: p.verifier,
      resource: RESOURCE,
    }),
    {},
    false,
  )
  ok(
    tk.status === 200 &&
      tk.json?.access_token?.split('.').length === 3 &&
      tk.json.refresh_token &&
      tk.json.expires_in <= 3600,
    `token (PKCE) → a JWT access token and a refresh token (${tk.status}, expires_in ${tk.json?.expires_in})`,
  )
  return tk.json ?? {}
}
