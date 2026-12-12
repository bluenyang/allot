// API check for spec 027 R-1, R-2 (0.2.1) through MCP: list_spendings gives a buffer use its card payment (cardPayment,
// cardId, refillFrom), and list_notifications has billShort for an account that will hold less than its cards' next bill.
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/buffer-mcp.mjs
// A read key is made for the test account and deleted at the end, with every row made here. The card is billed on the
// 1st, so the buffer use's bill is the card's next bill (on the 1st itself the notice check is skipped and said so).
// Run it on the throwaway test server only. Exit code 0 only when every check passed.
import { arm, cleanupStep, disarm, failures, ok, settle, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://localhost:15174'
const MARK = 'E2E-buffer-mcp'

let cookie = ''
async function api(method, path, body) {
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
  return { status: res.status, json }
}
let rpc = 0
async function tool(key, name, args = {}) {
  const r = await fetch(BASE + '/api/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: ++rpc,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  })
  const json = await r.json().catch(() => null)
  return { status: r.status, data: json?.result?.structuredContent }
}
const kst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 10)
const ymAdd = (ym, n) => {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

const sa = await api('POST', '/api/auth/sign-in/email', {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
})
ok(sa.status === 200, `sign-in → ${sa.status}`)
if (failures()) process.exit(1)

const made = [] // [path, id], deleted in this order
let keyId = null
arm()
try {
  const k = await api('POST', '/api/keys', { name: MARK })
  ok(k.status === 201 && typeof k.json?.key === 'string', `a read key → ${k.status}`)
  keyId = k.json.item.id
  const key = k.json.key
  const acc = await api('POST', '/api/accounts', {
    name: `${MARK}-acc`,
    role: '',
    inflow: '',
    outflow: '',
    buffer: 1_000_000,
  })
  ok(acc.status === 201, `an account with a buffer → ${acc.status}`)
  made.unshift(['/api/accounts', acc.json.id])
  // a balance record before the bill: the notice is only for an account with one (the user, 2026-12-13)
  const rec = await api('POST', '/api/balances', {
    accountId: acc.json.id,
    date: kst(),
    amount: 100_000,
    deposit: null,
    note: '',
  })
  ok(rec.status === 201, `a balance record of 100,000 today → ${rec.status}`)
  const card = await api('POST', '/api/cards', {
    name: `${MARK}-card`,
    last4: '',
    accountId: acc.json.id,
    billingDay: 1,
    note: '',
  })
  ok(card.status === 201, `a card it pays, billed on the 1st → ${card.status}`)
  made.unshift(['/api/cards', card.json.id])
  const today = kst()
  const next = ymAdd(today.slice(0, 7), 1)
  const sp = await api('POST', '/api/spendings', {
    name: MARK,
    note: '',
    category: '가전',
    bought: today,
    amount: 600_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'buffer',
    payBy: 'card',
    count: 2,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: card.json.id,
    refillFrom: `${next}-25`,
    rounds: [
      { no: 1, date: `${next}-25`, amount: 300_000, state: 'left', edited: false },
      { no: 2, date: `${ymAdd(next, 1)}-25`, amount: 300_000, state: 'left', edited: false },
    ],
  })
  ok(sp.status === 201, `a buffer use bought today → ${sp.status}`)
  made.unshift(['/api/spendings', sp.json.id])

  const ls = await tool(key, 'list_spendings', {})
  ok(ls.status === 200 && !!ls.data, `list_spendings → ${ls.status}`)
  const row = (ls.data?.spendings ?? ls.data?.items ?? []).find((x) => x.id === sp.json.id)
  ok(!!row, 'the buffer use is listed')
  ok(
    row?.cardId === card.json.id && row?.refillFrom === `${next}-25`,
    'it carries cardId and refillFrom',
  )
  ok(
    row?.cardPayment?.amountKrw === 600_000 &&
      /^\d{4}-\d{2}-\d{2}$/.test(row?.cardPayment?.date ?? ''),
    `its card payment: ${JSON.stringify(row?.cardPayment)}`,
  )
  ok(row?.cardPayment?.date > today, 'the card payment is after the day it was bought')

  if (today.endsWith('-01'))
    console.log('SKIP billShort: on the 1st the card’s next bill is today, not the buffer use’s')
  else {
    const ln = await tool(key, 'list_notifications', {})
    ok(ln.status === 200 && !!ln.data, `list_notifications → ${ln.status}`)
    const n = (ln.data?.notifications ?? ln.data?.items ?? []).find(
      (x) => x.kind === 'billShort' && x.accountId === acc.json.id,
    )
    ok(!!n, `billShort for the account: ${JSON.stringify(n)}`)
    ok(
      n?.need === 600_000 && n?.have === 100_000 && n?.date === row?.cardPayment?.date,
      'need, have and the date',
    )
  }
} catch (e) {
  threw(e)
} finally {
  disarm()
  for (const [path, id] of made)
    await cleanupStep(`delete ${path}/${id}`, async () => {
      const r = await api('DELETE', `${path}/${id}`)
      ok(r.status === 204 || r.status === 404, `cleanup ${path} → ${r.status}`)
    })
  if (keyId)
    await cleanupStep('delete the key', async () => {
      const r = await api('DELETE', `/api/keys/${keyId}`)
      ok(r.status === 204 || r.status === 200 || r.status === 404, `cleanup key → ${r.status}`)
    })
  settle()
}
console.log(failures() ? `FAILED: ${failures()} check(s)` : 'ALL PASS')
process.exit(failures() ? 1 : 0)
