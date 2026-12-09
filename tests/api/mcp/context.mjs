import { createHash, randomBytes } from 'node:crypto'

import postgres from 'postgres'

import { cleanupStep, ok, failures } from '../lib/check.mjs'

export const mode = process.argv[2]
if (!['auth', 'isolation', 'tools', 'write'].includes(mode))
  throw new Error('usage: mcp.mjs auth|isolation|tools|write')
export const cleanups = [] // run in the final `finally` (rows made by id, deleted by id even if a check threw)
// The first failed check stops the run (tests/api/lib/check.mjs; audit 0.1.7 rc.3 F-3): inside the main try it
// throws once, no further write happens, and the finally block below still cleans up. Later failures are only reported.
/** One cleanup DELETE that never throws: a throw is counted and logged, a status other than 204 is logged (A-47). */
export const drop = (api, path) =>
  cleanupStep(`DELETE ${path.replace(/\/[^/]+$/, '/<id>')}`, async () => {
    const r = await api('DELETE', path)
    return r.status === 204 ? undefined : r.status
  })
export const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
/** spec 015 V-5: the same checks on the root /mcp (MCP_PATH=/mcp, external app connections off) and on /api/mcp (the default). */
export const MCP_PATH = process.env.MCP_PATH ?? '/api/mcp'
if (!['/api/mcp', '/mcp'].includes(MCP_PATH)) throw new Error('MCP_PATH is /api/mcp or /mcp')
export const sql = postgres(process.env.DATABASE_URL, { max: 1 })
export const sha = (k) => createHash('sha256').update(k).digest('base64url')
export const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const newKey = () => 'allot_' + Array.from(randomBytes(64), (b) => LETTERS[b % 52]).join('')

export function client() {
  let cookie = ''
  const api = async (method, path, body, headers = {}, useCookie = true) => {
    const all = {
      'content-type': 'application/json',
      origin: BASE,
      ...(cookie && useCookie ? { cookie } : {}),
      ...headers,
    }
    for (const k of Object.keys(all)) if (all[k] === undefined) delete all[k]
    const res = await fetch(BASE + path, {
      method,
      headers: all,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      redirect: 'manual',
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
    return { status: res.status, json, text, headers: res.headers }
  }
  api.signIn = (email, password) => api('POST', '/api/auth/sign-in/email', { email, password })
  return api
}

export const RPC = { jsonrpc: '2.0', id: 1, method: 'tools/list' }
export const ACCEPT = 'application/json, text/event-stream'
export const bearer = (k) => `Bearer ${k}`
/** One MCP request: `auth` is the whole Authorization value (null: none), no cookie, no Origin unless given. */
export const mcpAuth = (A, auth, body = RPC, extra = {}) =>
  A(
    'POST',
    MCP_PATH,
    body,
    {
      accept: ACCEPT,
      ...(auth === null ? {} : { authorization: auth }),
      origin: undefined,
      ...extra,
    },
    false,
  )
export const mcp = (A, key, body = RPC, extra = {}) => mcpAuth(A, bearer(key), body, extra)

/** Insert a key the way the plugin stores it. */
export async function insertKey(userId, over = {}) {
  const key = newKey()
  await sql`insert into apikey (id, config_id, name, start, reference_id, prefix, key, enabled, rate_limit_enabled, rate_limit_time_window, rate_limit_max, request_count, permissions, metadata, expires_at, created_at, updated_at)
    values (${randomBytes(12).toString('hex')}, 'default', ${over.name ?? 'v4'}, ${key.slice(0, 6)}, ${userId}, 'allot_', ${sha(key)}, ${over.enabled ?? true}, true, 60000, 120, 0,
      ${over.permissions ?? '{"mcp":["read"]}'}, ${over.metadata ?? null}, ${over.expiresAt ?? new Date(Date.now() + 30 * 86_400_000)}, now(), now())`
  return key
}

export const A = client()
export const sa = await A.signIn(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
ok(sa.status === 200, `A sign-in ${sa.status}`)
if (failures()) process.exit(1)
export const aId = sa.json.user.id
export const made = []
export const skip = (msg) => console.log(`SKIP ${msg}`)
export const createUser = async (tag) => {
  const email = `v4-${tag}-${Date.now()}@example.com`
  const r = await A('POST', '/api/auth/admin/create-user', {
    email,
    password: 'v4-pass-12345',
    name: `V4 ${tag}`,
    role: 'user',
  })
  if (r.status !== 200) throw new Error(`create-user ${tag} → ${r.status}`)
  made.push({ id: r.json.user.id, email })
  return r.json.user.id
}

export const TOOLS = [
  'get_overview',
  'list_subscriptions',
  'list_plan_changes',
  'get_allocation',
  'get_schedule',
  'list_changes',
  'list_spendings',
  'get_budget',
  'list_accounts',
  'search',
  'list_notifications',
  'get_income',
]
export let rpcId = 100
/** tools/call → { status, result (the tool's result), error (JSON-RPC error), data (structuredContent) } */
export async function tool(key, name, args = {}) {
  const r = await mcp(A, key, {
    jsonrpc: '2.0',
    id: ++rpcId,
    method: 'tools/call',
    params: { name, arguments: args },
  })
  return {
    status: r.status,
    result: r.json?.result,
    error: r.json?.error,
    data: r.json?.result?.structuredContent,
    text: r.text,
  }
}
export const failedCall = (t) => !!t.error || t.result?.isError === true || t.status >= 400
