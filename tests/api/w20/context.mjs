export const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
export const part = process.argv[2] ?? 'api'
if (!['api', 'cards', 'targets', 'migration'].includes(part))
  throw new Error('usage: w20.mjs api|cards|targets|migration')
export let sql = null
if (part === 'migration') {
  const url = new URL(process.env.DATABASE_URL ?? 'postgres://missing')
  if (url.hostname !== '127.0.0.1' || url.port !== '15183') {
    console.log(
      'FAIL the migration part writes the database directly: it runs only on the disposable database (127.0.0.1:15183)',
    )
    process.exit(2)
  }
  sql = (await import('postgres')).default(process.env.DATABASE_URL, {
    max: 1,
    onnotice: () => {},
  })
}

export function client() {
  let cookie = ''
  const api = async (method, path, body, headers = {}) => {
    const all = Object.fromEntries(
      Object.entries({
        'content-type': 'application/json',
        origin: BASE,
        ...(cookie ? { cookie } : {}),
        ...headers,
      }).filter(([, v]) => v !== ''),
    )
    const res = await fetch(BASE + path, {
      method,
      redirect: 'manual',
      headers: all,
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
export const PASS = 'w20-pass-12345'
export const made = []
export const A = client()
export const U = client()

export async function state() {
  return (await U('GET', '/api/state')).json
}
export async function lastSet() {
  return (await U('GET', '/api/changes?limit=1')).json?.[0]
}
export function accBody(name) {
  return { name, role: '', inflow: '', outflow: '' }
}
