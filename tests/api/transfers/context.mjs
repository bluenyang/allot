import postgres from 'postgres'

export const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
export const sql = postgres(process.env.DATABASE_URL, { max: 1 })
export const ACCEPT = 'application/json, text/event-stream'

export function client() {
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
export let rpcId = 0
export async function tool(key, name, args = {}) {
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

export const PASS = 'rc2-pass-12345'
export const BODY = {
  netPay: 3_000_000,
  fxRate: 1400,
  fxBuffer: 0,
  payDay: 25,
  transferDay: 26,
  billingDay: 14,
  subRound: 10_000,
}
export const ACC = (name) => ({ name, role: '', inflow: '', outflow: '' })
export const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
export const now = new Date()
export const NOW = ym(now)
export const LATER = ym(new Date(now.getFullYear(), now.getMonth() + 3, 1))
export const made = []

export const A = client()
export const U = client()
export const V = client()
