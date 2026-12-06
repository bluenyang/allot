import { readFileSync } from 'node:fs'

import { ok, failures, cleanupStep } from '../lib/check.mjs'

export const MARK = 'RC1-up '
export const KEY_NAME = 'E2E-rc1-upgrade' // a prefix scripts/test-server/cleanup.mjs removes, should a run stop half way
export const ALLOWED = ['http://127.0.0.1:15174', 'http://127.0.0.1:15184']
export const [mode, ...args] = process.argv.slice(2)
export const USAGE =
  'usage: rc1-upgrade.mjs prepare | dump <file.json> | compare <before.json> <after.json> | cleanup'

// ── compare needs no server ──
export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
export const show = (v) => (v === undefined ? '(none)' : JSON.stringify(v))
/**
 * What a list's items are matched by, so a row that moved or a new row does not shift the ones after it: the first of
 * these that every item of both lists has, with no two items of a list alike. Without one, the position.
 */
export const LIST_KEYS = [
  ['id'],
  ['spendingId', 'round'],
  ['subscriptionId', 'date'],
  ['subscriptionId'],
  ['targetId'],
  ['incomeId', 'name'],
  ['month'],
  ['ym'],
  ['code'],
  ['no'],
  ['round'],
  ['date', 'name'],
]
export const plain = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v)
export function listKey(...lists) {
  if (!lists.some((l) => l.length)) return null
  for (const keys of LIST_KEYS) {
    const id = (x) => keys.map((k) => String(x[k])).join(' ')
    if (
      lists.every(
        (list) =>
          list.every((x) => isObj(x) && keys.every((k) => k in x && plain(x[k]))) &&
          new Set(list.map(id)).size === list.length,
      )
    )
      return { name: keys.join('+'), of: id }
  }
  return null
}
export function diff(a, b, path, out) {
  if (isObj(a) && isObj(b)) {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      const p = path ? `${path}.${k}` : k
      if (!(k in a)) out.added.push([p, b[k]])
      else if (!(k in b)) out.gone.push([p, a[k]])
      else diff(a[k], b[k], p, out)
    }
    return
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const key = listKey(a, b)
    if (key) {
      const [ma, mb] = [a, b].map((list) => new Map(list.map((x) => [key.of(x), x])))
      for (const id of new Set([...ma.keys(), ...mb.keys()])) {
        const p = `${path}[${key.name}=${id}]`
        if (!ma.has(id)) out.added.push([p, mb.get(id)])
        else if (!mb.has(id)) out.gone.push([p, ma.get(id)])
        else diff(ma.get(id), mb.get(id), p, out)
      }
      const [oa, ob] = [a, b].map((list) =>
        list
          .map(key.of)
          .filter((id) => ma.has(id) && mb.has(id))
          .join(', '),
      )
      if (oa !== ob) out.changed.push([`${path} (the order of the items both have)`, oa, ob])
      return
    }
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const p = `${path}[${i}]`
      if (i >= a.length) out.added.push([p, b[i]])
      else if (i >= b.length) out.gone.push([p, a[i]])
      else diff(a[i], b[i], p, out)
    }
    return
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.changed.push([path, a, b])
}
if (mode === 'compare') {
  const [fa, fb] = args
  if (!fa || !fb) {
    console.log(USAGE)
    process.exit(0)
  }
  const [A, B] = [fa, fb].map((f) => JSON.parse(readFileSync(f, 'utf8')))
  console.log(`before: ${fa} (${JSON.stringify(A.meta)})`)
  console.log(`after:  ${fb} (${JSON.stringify(B.meta)})`)
  const out = { added: [], gone: [], changed: [] }
  for (const part of ['state', 'mcp']) diff(A[part] ?? {}, B[part] ?? {}, part, out)
  console.log(`\n(a) keys that only exist after: ${out.added.length}`)
  for (const [p, v] of out.added) console.log(`  + ${p}\n      after:  ${show(v)}`)
  console.log(`\n(b) keys gone: ${out.gone.length}`)
  for (const [p, v] of out.gone) console.log(`  - ${p}\n      before: ${show(v)}`)
  console.log(`\n(c) values changed: ${out.changed.length}`)
  for (const [p, x, y] of out.changed)
    console.log(`  ~ ${p}\n      before: ${show(x)}\n      after:  ${show(y)}`)
  console.log(`\n${out.added.length} new, ${out.gone.length} gone, ${out.changed.length} changed`)
  process.exit(0)
}
if (!['prepare', 'dump', 'cleanup'].includes(mode) || (mode === 'dump' && !args[0])) {
  console.log(USAGE)
  process.exit(2)
}

// ── the API client ──
export const BASE = process.env.BASE
if (!ALLOWED.includes(BASE)) {
  console.log(`refuse: BASE is not a throwaway server (${ALLOWED.join(' or ')})`)
  process.exit(1)
}
export let cookie = ''
export async function api(method, path, body, headers = {}, withCookie = true) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      origin: BASE,
      ...(withCookie && cookie ? { cookie } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const set = res.headers.getSetCookie?.() ?? []
  if (withCookie && set.length) cookie = set.map((c) => c.split(';')[0]).join('; ')
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: res.status, json }
}
export const state = async () => (await api('GET', '/api/state')).json
export const named = (row) => String(row.name ?? row.text ?? row.title ?? row.note ?? '')
export const mine = (row) => named(row).startsWith(MARK)

// ── dates: "today" in the account's time zone; a date on a weekend moves to the Friday before (the rule 'before';
// holidays are not looked up here — the dates are only what a spending's rounds are saved with) ──
export const pad = (n) => String(n).padStart(2, '0')
export const todayIn = (tz) =>
  new Date().toLocaleString('sv', { timeZone: tz || 'Asia/Seoul' }).slice(0, 10)
export const ymAdd = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}
export const lastDay = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}
/** Day `day` of the month (its last day when the month is shorter). */
export const dayOf = (ym, day) => `${ym}-${pad(Math.min(day, lastDay(ym)))}`
export const offWeekend = (date) => {
  const d = new Date(`${date}T00:00:00Z`)
  const back = d.getUTCDay() === 6 ? 1 : d.getUTCDay() === 0 ? 2 : 0
  d.setUTCDate(d.getUTCDate() - back)
  return d.toISOString().slice(0, 10)
}

export const si = await api('POST', '/api/auth/sign-in/email', {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
})
ok(si.status === 200, `sign-in → ${si.status}`)
if (failures()) process.exit(1)

/** Runs `fn(tool)` with a read key of the MCP server made for it; the key is removed at the end, also on a failure. */
export async function withKey(fn) {
  let keyId = null
  try {
    const k = await api('POST', '/api/keys', { name: KEY_NAME, expiresInDays: 1 })
    ok(k.status === 201 && typeof k.json?.key === 'string', `read key → ${k.status}`)
    keyId = k.json.item.id
    return await fn(async (name, toolArgs = {}) => {
      const r = await api(
        'POST',
        '/api/mcp',
        { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: toolArgs } },
        { authorization: `Bearer ${k.json.key}`, accept: 'application/json, text/event-stream' },
        false,
      )
      const res = r.json?.result
      ok(
        r.status === 200 && res && res.isError !== true,
        `${name} ${JSON.stringify(toolArgs)} → ${r.status}${res?.isError ? ` ${JSON.stringify(res.content)}` : ''}`,
      )
      return res?.structuredContent ?? JSON.parse(res?.content?.[0]?.text ?? 'null')
    })
  } finally {
    if (keyId)
      await cleanupStep(
        'remove the read key',
        async () => (await api('DELETE', `/api/keys/${keyId}`)).status,
      )
  }
}
