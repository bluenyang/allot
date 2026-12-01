// API check for spec 019 S-32…S-37 (0.1.10-rc.2, W-20, the user's model of the money flow 2026-12-01: income, allotment
// and outgo cards). Fake data only; U is made here and deleted at the end.
//   node tests/api/w20.mjs api|cards|targets   (any test server: :15174, or the disposable stack; api = both parts)
//   bash scripts/test-server/disposable.sh <log> node tests/api/w20.mjs migration   (writes the database directly)
//   cards      /api/outgo-cards: create, read in /api/state, update, delete, one change set each that reverts; a deposit
//              card keeps no items; the user's two rules — an item already in another card (400 outgoItemTaken) and an
//              item with its own paying account in a card of another account (400 outgoItemAccount) — refused with
//              nothing saved, on POST, PUT and an MCP proposal; deleting a subscription / living item / spending / card
//              takes it out of its card, deleting an account or an income deletes the cards attached to it (never
//              refused); the MCP get_allocation lists the cards with their items' names
//   targets    a target with no account is refused (400 targetNeedsAccount) on POST, on PUT that clears it and in a
//              batch; a body that leaves accountId out keeps the saved one; other writes are taken as before
//   migration  0062 on data as it was before W-20 (see the part's own comment)
// Exit 0 only if every check passed.
import { readFileSync } from 'node:fs'
import { arm, cleanupStep, disarm, failures, ok, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
const part = process.argv[2] ?? 'api'
if (!['api', 'cards', 'targets', 'migration'].includes(part)) throw new Error('usage: w20.mjs api|cards|targets|migration')
let sql = null
if (part === 'migration') {
  const url = new URL(process.env.DATABASE_URL ?? 'postgres://missing')
  if (url.hostname !== '127.0.0.1' || url.port !== '15183') {
    console.log('FAIL the migration part writes the database directly: it runs only on the disposable database (127.0.0.1:15183)')
    process.exit(2)
  }
  sql = (await import('postgres')).default(process.env.DATABASE_URL, { max: 1, onnotice: () => {} })
}

function client() {
  let cookie = ''
  const api = async (method, path, body, headers = {}) => {
    const all = Object.fromEntries(Object.entries({ 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}), ...headers }).filter(([, v]) => v !== ''))
    const res = await fetch(BASE + path, { method, redirect: 'manual', headers: all, body: body === undefined ? undefined : JSON.stringify(body) })
    const set = res.headers.getSetCookie?.() ?? []
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ')
    const text = await res.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { json = text }
    return { status: res.status, json, text }
  }
  api.signIn = (email, password) => api('POST', '/api/auth/sign-in/email', { email, password })
  return api
}
const PASS = 'w20-pass-12345'
const made = []
const A = client()
const U = client()
let mainErr = null
try {
  const sa = await A.signIn(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  ok(sa.status === 200, `admin sign-in ${sa.status}`)
  if (failures()) process.exit(1)
  arm()
  const email = `w20-u-${Date.now()}@example.com`
  const cu = await A('POST', '/api/auth/admin/create-user', { email, password: PASS, name: 'W20 u', role: 'user' })
  ok(cu.status === 200, `create u → ${cu.status}`)
  made.push({ id: cu.json.user.id, email })
  ok((await U.signIn(email, PASS)).status === 200, 'u signs in')
  if (part === 'migration') await migration()
  else {
    if (part !== 'targets') await cardsPart()
    if (part !== 'cards') await targetsPart()
  }
} catch (e) {
  mainErr = e
  threw(e)
} finally {
  disarm()
  for (const u of made) await cleanupStep(`delete ${u.email}`, async () => {
    const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
    ok(r.status === 204, `cleanup: delete ${u.email} → ${r.status}`)
  })
  await sql?.end()
}
console.log(failures() ? `${failures()} FAILED` : 'all checks passed')
process.exit(failures() || mainErr ? 1 : 0)

async function state() { return (await U('GET', '/api/state')).json }
async function lastSet() { return (await U('GET', '/api/changes?limit=1')).json?.[0] }
function accBody(name) { return { name, role: '', inflow: '', outflow: '' } }

async function cardsPart() {
  const acc = async (name) => (await U('POST', '/api/accounts', accBody(name))).json.id
  const salary = await acc('W20 salary')
  const bills = await acc('W20 bills')
  const card = await acc('W20 card pay')
  const save = await acc('W20 term savings')
  const st0 = await state()
  ok((await U('PUT', '/api/settings', { ...st0.settings, netPay: 3_000_000, payAccountId: salary })).status === 200, 'the salary comes into W20 salary')
  const credit = (await U('POST', '/api/cards', { name: 'W20 credit', last4: '', accountId: card, billingDay: 14 })).json.id
  const subBody = (name, pay) => ({ name, plan: '', amount: 10_000, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', category: 'tool', nextDate: '2026-12-05', path: 'direct', verified: false, ...pay })
  const subA = (await U('POST', '/api/subscriptions', subBody('W20 music', { accountId: bills }))).json.id
  const subC = (await U('POST', '/api/subscriptions', subBody('W20 video', { cardId: credit }))).json.id
  const subN = (await U('POST', '/api/subscriptions', subBody('W20 news', {}))).json.id
  const living = (await U('POST', '/api/living-items', { name: 'W20 rent', kind: '', payMethod: '', amount: 500_000, from: null, code: null, amounts: {} })).json.id
  const income = (await U('POST', '/api/incomes', { name: 'W20 side', cycle: 'monthly', month: null, day: 10, amount: 200_000, accountId: null })).json.id
  ok(!!salary && !!bills && !!card && !!save && !!credit && !!subA && !!subC && !!subN && !!living && !!income, 'the data: four accounts, a card, three subscriptions, a living item, an income')

  // ── create, read, update, revert ──
  const reg = await U('POST', '/api/outgo-cards', { kind: 'regular', name: 'W20 bills', sourceAccountId: bills, items: [{ type: 'subscription', id: subA }, { type: 'living', id: living }, { type: 'living', id: living }] })
  ok(reg.status === 201 && reg.json.items?.length === 2 && reg.json.sourceIncome === null, `a regular card on W20 bills with a subscription paid from it and a living item (the same item twice is one) → ${reg.status} ${JSON.stringify(reg.json)}`)
  const gen = await U('POST', '/api/outgo-cards', { kind: 'general', name: 'W20 credit bill', sourceAccountId: card, items: [{ type: 'card', id: credit }, { type: 'subscription', id: subC }] })
  ok(gen.status === 201, `a general card on the card's paying account with the card and a subscription paid with it → ${gen.status} ${gen.json?.error ?? ''}`)
  const dep = await U('POST', '/api/outgo-cards', { kind: 'deposit', name: 'W20 savings', sourceAccountId: salary, depositAccountId: save, items: [{ type: 'subscription', id: subN }] })
  ok(dep.status === 201 && dep.json.items?.length === 0 && dep.json.depositAccountId === save, `a deposit card on the pay account keeps its account and no items → ${dep.status} ${JSON.stringify(dep.json)}`)
  const onIncome = await U('POST', '/api/outgo-cards', { kind: 'regular', name: 'W20 from side', sourceIncome: income, items: [{ type: 'subscription', id: subN }] })
  ok(onIncome.status === 201, `a card on an income card with a subscription with no way of paying → ${onIncome.status} ${onIncome.json?.error ?? ''}`)
  const st1 = await state()
  ok(st1.outgoCards?.length === 4 && JSON.stringify(st1.outgoCards.find((c) => c.id === reg.json.id)?.items) === JSON.stringify([{ type: 'subscription', id: subA }, { type: 'living', id: living }]),
    `/api/state answers the cards with their items (${JSON.stringify(st1.outgoCards?.map((c) => [c.name, c.items.length]))})`)
  const kept = await U('PUT', `/api/outgo-cards/${reg.json.id}`, { kind: 'regular', name: 'W20 bills 2', sourceAccountId: bills })
  ok(kept.status === 200 && kept.json.items?.length === 2 && kept.json.name === 'W20 bills 2', `an update that leaves the items out keeps them → ${kept.status} ${JSON.stringify(kept.json?.items)}`)
  const lessOne = await U('PUT', `/api/outgo-cards/${reg.json.id}`, { kind: 'regular', name: 'W20 bills 2', sourceAccountId: bills, items: [{ type: 'subscription', id: subA }] })
  ok(lessOne.status === 200 && lessOne.json.items?.length === 1, `an update with one item takes the other out → ${lessOne.status}`)
  const set = await lastSet()
  ok(set?.changes?.length === 1 && set.changes[0].tableName === 'outgo_card_item' && set.changes[0].op === 'delete', `one change set, one item row deleted (${JSON.stringify(set?.changes?.map((c) => [c.tableName, c.op]))})`)
  const rv = await U('POST', `/api/changes/${set?.id}/revert`)
  ok(rv.status === 200 && (await state()).outgoCards.find((c) => c.id === reg.json.id)?.items.length === 2, `the revert brings the item back → ${rv.status}`)

  // ── the user's two rules ──
  const before = JSON.stringify((await state()).outgoCards)
  const taken = await U('POST', '/api/outgo-cards', { kind: 'regular', name: 'W20 again', sourceAccountId: bills, items: [{ type: 'living', id: living }] })
  ok(taken.status === 400 && /W20 bills 2/.test(taken.json?.error ?? ''), `an item already in another card is refused, naming that card → ${taken.status} ${taken.json?.error ?? ''}`)
  const takenPut = await U('PUT', `/api/outgo-cards/${gen.json.id}`, { kind: 'general', name: 'W20 credit bill', sourceAccountId: card, items: [{ type: 'card', id: credit }, { type: 'living', id: living }] })
  ok(takenPut.status === 400, `… also on an update → ${takenPut.status}`)
  const subB = (await U('POST', '/api/subscriptions', subBody('W20 cloud', { accountId: bills }))).json.id
  const before2 = JSON.stringify((await state()).outgoCards)
  const wrongAcc = await U('POST', '/api/outgo-cards', { kind: 'regular', name: 'W20 wrong', sourceAccountId: salary, items: [{ type: 'subscription', id: subB }] })
  ok(wrongAcc.status === 400 && /'W20 bills'/.test(wrongAcc.json?.error ?? '') && /W20 cloud/.test(wrongAcc.json?.error ?? ''), `an item paid from another account is refused, naming its account → ${wrongAcc.status} ${wrongAcc.json?.error ?? ''}`)
  ok(JSON.stringify((await state()).outgoCards) === before2, '… and nothing is saved')
  const wrongCard = await U('POST', '/api/outgo-cards', { kind: 'general', name: 'W20 wrong card', sourceIncome: 'salary', items: [{ type: 'card', id: credit }] })
  ok(wrongCard.status === 400, `a card paid from another account than the one the salary comes into, on the salary card → ${wrongCard.status}`)
  const missing = await U('POST', '/api/outgo-cards', { kind: 'regular', name: 'W20 missing', sourceAccountId: bills, items: [{ type: 'living', id: 'no-such-item' }] })
  ok(missing.status === 400, `an item that is not the user's → ${missing.status}`)
  ok(JSON.stringify((await state()).outgoCards) === before, 'nothing of the refused writes was saved')
  const key = await U('POST', '/api/keys', { name: 'w20-chat', expiresInDays: 1, write: true, confirm: 'chat' })
  ok(key.status === 201 && !!key.json?.key, `a write key → ${key.status}`)
  const rpc = (name, args) => U('POST', '/api/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    { accept: 'application/json, text/event-stream', authorization: `Bearer ${key.json.key}`, cookie: '', origin: '' })
  const pr = await rpc('propose_changes', { changes: [{ resource: 'outgo-cards', action: 'create', data: { kind: 'regular', name: 'W20 ai', sourceAccountId: bills, items: [{ type: 'living', id: living }] } }] })
  ok((!!pr.json?.error || pr.json?.result?.isError === true) && /already in the outgo card/.test(pr.text), `an MCP proposal with an item already in a card is refused (${pr.text.slice(0, 160)})`)
  const fine = await rpc('propose_changes', { changes: [{ resource: 'outgo-cards', action: 'update', id: reg.json.id, data: { kind: 'regular', name: 'W20 bills 3', sourceAccountId: bills } }] })
  ok(!fine.json?.error && fine.json?.result?.isError !== true, 'an MCP proposal renaming a card is taken')
  const alloc = await rpc('get_allocation', {})
  ok(/W20 bills 2/.test(alloc.text) && /W20 music/.test(alloc.text) && /outgoCards/.test(alloc.text), 'get_allocation lists the cards with their items by name')
  ok(JSON.stringify((await state()).outgoCards) === before, 'the cards are as they were (a proposal changes nothing yet)')

  // ── deletes take the item out, never refused ──
  ok((await U('DELETE', `/api/subscriptions/${subA}`)).status === 204, 'a subscription in a card can be deleted')
  ok((await U('DELETE', `/api/living-items/${living}`)).status === 204, 'a living item in a card can be deleted')
  ok((await U('DELETE', `/api/cards/${credit}`)).status === 204, 'a card in a card can be deleted')
  const st2 = await state()
  ok(st2.outgoCards.find((c) => c.id === reg.json.id)?.items.length === 0 && st2.outgoCards.find((c) => c.id === gen.json.id)?.items.length === 1, `their items are gone (${JSON.stringify(st2.outgoCards.map((c) => [c.name, c.items]))})`)
  const delSet = await lastSet()
  const rv2 = await U('POST', `/api/changes/${delSet?.id}/revert`)
  ok(rv2.status === 200 && (await state()).outgoCards.find((c) => c.id === gen.json.id)?.items.length === 2, `the card's delete reverts with its item → ${rv2.status}`)
  ok((await U('DELETE', `/api/incomes/${income}`)).status === 204, 'an income with a card on it can be deleted')
  ok((await U('DELETE', `/api/accounts/${save}`)).status === 204, 'the account of a deposit card can be deleted')
  const st3 = await state()
  ok(!st3.outgoCards.some((c) => c.id === onIncome.json.id || c.id === dep.json.id), `the cards attached to the income and showing the account are gone (${st3.outgoCards.map((c) => c.name)})`)
  const del = await U('DELETE', `/api/outgo-cards/${gen.json.id}`)
  ok(del.status === 204 && !(await state()).outgoCards.some((c) => c.id === gen.json.id), `a card can be deleted with its items → ${del.status}`)
}

async function targetsPart() {
  const acc = (await U('POST', '/api/accounts', accBody('W20 target acc'))).json.id
  const before = JSON.stringify((await state()).targets)
  const none = await U('POST', '/api/targets', { name: 'W20 none', kind: 'fixed', amountMode: 'amount' })
  ok(none.status === 400 && /통장|account/.test(none.json?.error ?? ''), `POST a target with no account → ${none.status} ${none.json?.error ?? ''}`)
  const nul = await U('POST', '/api/targets', { name: 'W20 rest', kind: 'remainder', accountId: null })
  ok(nul.status === 400, `POST the remainder target with accountId null → ${nul.status}`)
  const good = await U('POST', '/api/targets', { name: 'W20 fixed', kind: 'fixed', accountId: acc, amountMode: 'amount' })
  ok(good.status === 201, `a target with an account is taken → ${good.status}`)
  const keep = await U('PUT', `/api/targets/${good.json.id}`, { name: 'W20 fixed 2', kind: 'fixed', amountMode: 'amount' })
  ok(keep.status === 200 && keep.json.accountId === acc, `PUT that leaves accountId out keeps it → ${keep.status}`)
  const clear = await U('PUT', `/api/targets/${good.json.id}`, { name: 'W20 fixed 2', kind: 'fixed', accountId: null, amountMode: 'amount' })
  ok(clear.status === 400, `PUT that clears the account → ${clear.status}`)
  const batch = await U('POST', '/api/batch', { ops: [{ resource: 'targets', action: 'create', data: { name: 'W20 b', kind: 'fixed', amountMode: 'amount' } }] })
  ok(batch.status === 400, `a batch with a target with no account → ${batch.status}`)
  const after = (await state()).targets
  ok(after.length === JSON.parse(before).length + 1 && after.some((x) => x.id === good.json.id && x.name === 'W20 fixed 2'), 'only the target with an account was saved')
}

// filled in by the migration's commit
async function migration() {
  ok(false, 'the migration part is not written yet')
}
