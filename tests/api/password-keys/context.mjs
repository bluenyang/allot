import postgres from 'postgres'

// The first failed check stops the run (tests/api/lib/check.mjs; audit 0.1.7 rc.3 F-3): inside the main try it
// throws once, no further write happens, and the finally block below still cleans up. Later failures are only reported.
export const BASE = process.env.BASE ?? 'http://allot-rc:3000'
if (!/^http:\/\/(allot-rc:3000|127\.0\.0\.1:15174)$/.test(BASE)) {
  console.log(`refuse: BASE ${BASE} is not the test server`)
  process.exit(1)
}
if (!(process.env.DATABASE_URL ?? '').endsWith('/allot_rc')) {
  console.log('refuse: DATABASE_URL is not the test server database')
  process.exit(1)
}
export const sql = postgres(process.env.DATABASE_URL, { max: 1 })
export const DAY = 86_400_000
export const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export function client(lang) {
  let cookie = ''
  const api = async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        'content-type': 'application/json',
        origin: BASE,
        ...(lang ? { 'accept-language': lang } : {}),
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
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
    return { status: res.status, json, text }
  }
  api.noCookie = (method, path, body, headers) => {
    const saved = cookie
    cookie = ''
    return api(method, path, body, headers).finally(() => {
      cookie = saved
    })
  }
  return api
}
export let lastSignIn = Date.now()
export let batch = 4
/**
 * A sign-in kept under the per-address limit (5 a minute; Better Auth counts until a quiet minute has passed since the
 * last try): at most 4 tries, then more than a minute without one. `api` keeps the session when it succeeds.
 */
export async function signIn(api, email, password) {
  const gap = batch >= 4 ? 62_000 - (Date.now() - lastSignIn) : 4_000 - (Date.now() - lastSignIn)
  if (batch >= 4) batch = 0
  if (gap > 0) await wait(gap)
  batch++
  lastSignIn = Date.now()
  return api('POST', '/api/auth/sign-in/email', { email, password })
}
export let lastChange = 0
/** change-password: Better Auth allows 3 in 10 seconds per address, counted until 10 quiet seconds: one every 11 seconds. */
export async function changePw(api, body, headers) {
  const gap = 11_000 - (Date.now() - lastChange)
  if (gap > 0) await wait(gap)
  lastChange = Date.now()
  return api('POST', '/api/auth/change-password', body, headers)
}
export const tryIn = (email, password, lang) => signIn(client(lang), email, password)
export const within = (iso, ms, tol = 120_000) =>
  !!iso && Math.abs(new Date(iso).getTime() - (Date.now() + ms)) <= tol
export const mcp = (A, key, body = { jsonrpc: '2.0', id: 1, method: 'tools/list' }) =>
  A.noCookie('POST', '/api/mcp', body, {
    authorization: `Bearer ${key}`,
    accept: 'application/json, text/event-stream',
  })
export const isW = (k) => (k?.permissions?.mcp ?? []).includes('write')
export const resetPolicy = () => sql`delete from app_setting where id = 'password'`
