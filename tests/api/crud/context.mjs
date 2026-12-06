import { ok, cleanupStep } from '../lib/check.mjs'

export const BASE = process.env.BASE ?? 'http://localhost:15173'
export const STATE = new URL('../.state.json', import.meta.url)
export const phase = process.argv[2] ?? 'create'
// The first failed check stops the run (tests/api/lib/check.mjs): it throws once (once armed), no further write
// happens, and what this run made is removed by `rollback` below. Later failures are only reported.
// Every row this run created (POST → 201, by path/id) and every change to existing data that must be put back.
export const made = []
export const restores = []

export let cookie = ''
export async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}) },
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
  if (method === 'POST' && res.status === 201 && json?.id) made.push(`${path}/${json.id}`)
  if (method === 'DELETE' && res.status === 204) {
    const i = made.indexOf(path)
    if (i >= 0) made.splice(i, 1)
  }
  return { status: res.status, json }
}

export async function signIn() {
  const r = await api('POST', '/api/auth/sign-in/email', {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  })
  ok(r.status === 200, `sign-in → ${r.status}`)
  if (r.status !== 200) process.exit(1)
}

// After a failed create phase: delete what was made (newest first), then put back what was changed. Reports each
// step, never throws, never hides the first failure.
export async function rollback() {
  console.log(
    `ROLLBACK: removing ${made.length} row(s) this run made, then ${restores.length} restore(s)`,
  )
  for (const path of [...made].reverse()) {
    await cleanupStep(`DELETE ${path}`, async () => {
      const d = await api('DELETE', path)
      console.log(
        `${d.status === 204 ? 'CLEANUP' : 'CLEANUP-FAIL'} DELETE ${path.split('/').slice(0, 3).join('/')}/<id> → ${d.status}`,
      )
    })
  }
  for (const [name, fn] of [...restores].reverse()) {
    await cleanupStep(`restore ${name}`, async () => {
      const r = await fn()
      console.log(`${r.status === 200 ? 'CLEANUP' : 'CLEANUP-FAIL'} restore ${name} → ${r.status}`)
    })
  }
}

export const MARK = 'V8-marker'
// A card installment over 3 months with a fee; rounds as the screen would write them (spec 011 S-2).
export const spend = {
  name: MARK,
  note: 'n',
  category: '가전',
  bought: '2090-01-10',
  amount: 300_000,
  currency: 'KRW',
  fxRate: null,
  fxBuffer: null,
  how: 'installment',
  payBy: 'card',
  count: 3,
  fee: 3_000,
  interval: null,
  cancelled: false,
  rounds: [
    { no: 1, date: '2090-02-16', amount: 101_000, state: 'left', edited: false },
    { no: 2, date: '2090-03-16', amount: 101_000, state: 'left', edited: false },
    { no: 3, date: '2090-04-16', amount: 101_000, state: 'left', edited: false },
  ],
}
export const sub = {
  name: MARK,
  category: 'tool',
  plan: 'p',
  amount: 1.5,
  currency: 'USD',
  vat: 10,
  cycle: 'monthly',
  status: 'active',
  nextDate: '2031-01-15',
  path: 'direct',
  verified: false,
  note: 'n',
}
