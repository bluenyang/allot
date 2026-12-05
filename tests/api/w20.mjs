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
//   migration  0063 on data as it was before W-20 (see the part's own comment)
// Exit 0 only if every check passed.
import { readFileSync } from 'node:fs'

import { arm, cleanupStep, disarm, failures, ok, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://127.0.0.1:3000'
const part = process.argv[2] ?? 'api'
if (!['api', 'cards', 'targets', 'migration'].includes(part))
  throw new Error('usage: w20.mjs api|cards|targets|migration')
let sql = null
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

function client() {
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
  const cu = await A('POST', '/api/auth/admin/create-user', {
    email,
    password: PASS,
    name: 'W20 u',
    role: 'user',
  })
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
  for (const u of made)
    await cleanupStep(`delete ${u.email}`, async () => {
      const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
      ok(r.status === 204, `cleanup: delete ${u.email} → ${r.status}`)
    })
  await sql?.end()
}
console.log(failures() ? `${failures()} FAILED` : 'all checks passed')
process.exit(failures() || mainErr ? 1 : 0)

async function state() {
  return (await U('GET', '/api/state')).json
}
async function lastSet() {
  return (await U('GET', '/api/changes?limit=1')).json?.[0]
}
function accBody(name) {
  return { name, role: '', inflow: '', outflow: '' }
}

async function cardsPart() {
  const acc = async (name) => (await U('POST', '/api/accounts', accBody(name))).json.id
  const salary = await acc('W20 salary')
  const bills = await acc('W20 bills')
  const card = await acc('W20 card pay')
  const save = await acc('W20 term savings')
  const st0 = await state()
  ok(
    (await U('PUT', '/api/settings', { ...st0.settings, netPay: 3_000_000, payAccountId: salary }))
      .status === 200,
    'the salary comes into W20 salary',
  )
  const credit = (
    await U('POST', '/api/cards', {
      name: 'W20 credit',
      last4: '',
      accountId: card,
      billingDay: 14,
    })
  ).json.id
  const subBody = (name, pay) => ({
    name,
    plan: '',
    amount: 10_000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    category: 'tool',
    nextDate: '2026-12-05',
    path: 'direct',
    verified: false,
    ...pay,
  })
  const subA = (await U('POST', '/api/subscriptions', subBody('W20 music', { accountId: bills })))
    .json.id
  const subC = (await U('POST', '/api/subscriptions', subBody('W20 video', { cardId: credit })))
    .json.id
  const subN = (await U('POST', '/api/subscriptions', subBody('W20 news', {}))).json.id
  const living = (
    await U('POST', '/api/living-items', {
      name: 'W20 rent',
      kind: '',
      payMethod: '',
      amount: 500_000,
      from: null,
      code: null,
      amounts: {},
    })
  ).json.id
  const income = (
    await U('POST', '/api/incomes', {
      name: 'W20 side',
      cycle: 'monthly',
      month: null,
      day: 10,
      amount: 200_000,
      accountId: null,
    })
  ).json.id
  ok(
    !!salary &&
      !!bills &&
      !!card &&
      !!save &&
      !!credit &&
      !!subA &&
      !!subC &&
      !!subN &&
      !!living &&
      !!income,
    'the data: four accounts, a card, three subscriptions, a living item, an income',
  )

  // ── create, read, update, revert ──
  const reg = await U('POST', '/api/outgo-cards', {
    kind: 'regular',
    name: 'W20 bills',
    sourceAccountId: bills,
    items: [
      { type: 'subscription', id: subA },
      { type: 'living', id: living },
      { type: 'living', id: living },
    ],
  })
  ok(
    reg.status === 201 && reg.json.items?.length === 2 && reg.json.sourceIncome === null,
    `a regular card on W20 bills with a subscription paid from it and a living item (the same item twice is one) → ${reg.status} ${JSON.stringify(reg.json)}`,
  )
  const gen = await U('POST', '/api/outgo-cards', {
    kind: 'general',
    name: 'W20 credit bill',
    sourceAccountId: card,
    items: [
      { type: 'card', id: credit },
      { type: 'subscription', id: subC },
    ],
  })
  ok(
    gen.status === 201,
    `a general card on the card's paying account with the card and a subscription paid with it → ${gen.status} ${gen.json?.error ?? ''}`,
  )
  const dep = await U('POST', '/api/outgo-cards', {
    kind: 'deposit',
    name: 'W20 savings',
    sourceAccountId: salary,
    depositAccountId: save,
    items: [{ type: 'subscription', id: subN }],
  })
  ok(
    dep.status === 201 && dep.json.items?.length === 0 && dep.json.depositAccountId === save,
    `a deposit card on the pay account keeps its account and no items → ${dep.status} ${JSON.stringify(dep.json)}`,
  )
  const onIncome = await U('POST', '/api/outgo-cards', {
    kind: 'regular',
    name: 'W20 from side',
    sourceIncome: income,
    items: [{ type: 'subscription', id: subN }],
  })
  ok(
    onIncome.status === 201,
    `a card on an income card with a subscription with no way of paying → ${onIncome.status} ${onIncome.json?.error ?? ''}`,
  )
  const st1 = await state()
  ok(
    st1.outgoCards?.length === 4 &&
      JSON.stringify(st1.outgoCards.find((c) => c.id === reg.json.id)?.items) ===
        JSON.stringify([
          { type: 'subscription', id: subA },
          { type: 'living', id: living },
        ]),
    `/api/state answers the cards with their items (${JSON.stringify(st1.outgoCards?.map((c) => [c.name, c.items.length]))})`,
  )
  const kept = await U('PUT', `/api/outgo-cards/${reg.json.id}`, {
    kind: 'regular',
    name: 'W20 bills 2',
    sourceAccountId: bills,
  })
  ok(
    kept.status === 200 && kept.json.items?.length === 2 && kept.json.name === 'W20 bills 2',
    `an update that leaves the items out keeps them → ${kept.status} ${JSON.stringify(kept.json?.items)}`,
  )
  const lessOne = await U('PUT', `/api/outgo-cards/${reg.json.id}`, {
    kind: 'regular',
    name: 'W20 bills 2',
    sourceAccountId: bills,
    items: [{ type: 'subscription', id: subA }],
  })
  ok(
    lessOne.status === 200 && lessOne.json.items?.length === 1,
    `an update with one item takes the other out → ${lessOne.status}`,
  )
  const set = await lastSet()
  ok(
    set?.changes?.length === 1 &&
      set.changes[0].tableName === 'outgo_card_item' &&
      set.changes[0].op === 'delete',
    `one change set, one item row deleted (${JSON.stringify(set?.changes?.map((c) => [c.tableName, c.op]))})`,
  )
  const rv = await U('POST', `/api/changes/${set?.id}/revert`)
  ok(
    rv.status === 200 &&
      (await state()).outgoCards.find((c) => c.id === reg.json.id)?.items.length === 2,
    `the revert brings the item back → ${rv.status}`,
  )

  // ── rc2-15b: a revert brings back a card without an item that is in another card now (logged, not refused) ──
  const subT = (await U('POST', '/api/subscriptions', subBody('W20 temp sub', 5_000, {}))).json.id
  const temp = (
    await U('POST', '/api/outgo-cards', {
      kind: 'regular',
      name: 'W20 temp',
      sourceAccountId: bills,
      items: [{ type: 'subscription', id: subT }],
    })
  ).json.id
  ok(
    (await U('DELETE', `/api/outgo-cards/${temp}`)).status === 204,
    'a card with an item is deleted',
  )
  const tempDel = await lastSet()
  const other = (
    await U('POST', '/api/outgo-cards', {
      kind: 'regular',
      name: 'W20 other',
      sourceAccountId: bills,
      items: [{ type: 'subscription', id: subT }],
    })
  ).json.id
  const back = await U('POST', `/api/changes/${tempDel?.id}/revert`)
  const st4 = await state()
  ok(
    back.status === 200 &&
      st4.outgoCards.find((c) => c.id === temp)?.items.length === 0 &&
      st4.outgoCards.find((c) => c.id === other)?.items.length === 1,
    `the revert brings the card back without the item another card holds now → ${back.status} ${back.json?.error ?? ''}`,
  )
  const backSet = await lastSet()
  ok(
    (backSet?.changes ?? []).some((c) => c.tableName === 'outgo_card_item' && c.op === 'delete'),
    "the item left out is logged in the revert's set",
  )
  for (const id of [temp, other]) await U('DELETE', `/api/outgo-cards/${id}`)
  await U('DELETE', `/api/subscriptions/${subT}`)

  // ── rc2-15c (review rc2-r10 F-3 a): a revert does not bring back an item that is gone since (logged, not refused) ──
  const subG = (await U('POST', '/api/subscriptions', subBody('W20 gone sub', {}))).json.id
  const cG = (
    await U('POST', '/api/outgo-cards', {
      kind: 'regular',
      name: 'W20 gone card',
      sourceAccountId: bills,
      items: [{ type: 'subscription', id: subG }],
    })
  ).json.id
  ok(
    (
      await U('PUT', `/api/outgo-cards/${cG}`, {
        kind: 'regular',
        name: 'W20 gone card',
        sourceAccountId: bills,
        items: [],
      })
    ).status === 200,
    'the item is taken out of its card',
  )
  const outSet = await lastSet()
  ok(
    (await U('DELETE', `/api/subscriptions/${subG}`)).status === 204,
    'then the subscription is deleted',
  )
  const backG = await U('POST', `/api/changes/${outSet?.id}/revert`)
  ok(
    backG.status === 200 && (await state()).outgoCards.find((c) => c.id === cG)?.items.length === 0,
    `the revert of taking it out does not bring back the deleted item → ${backG.status} ${backG.json?.error ?? ''}`,
  )
  ok(
    ((await lastSet())?.changes ?? []).some(
      (c) => c.tableName === 'outgo_card_item' && c.op === 'delete',
    ),
    '… and logs it as not brought back',
  )
  const renamed = await U('PUT', `/api/outgo-cards/${cG}`, {
    kind: 'regular',
    name: 'W20 gone card 2',
    sourceAccountId: bills,
  })
  ok(
    renamed.status === 200,
    `the card is still saved as it is → ${renamed.status} ${renamed.json?.error ?? ''}`,
  )
  await U('DELETE', `/api/outgo-cards/${cG}`)

  // ── rc2-15c (review rc2-r10 F-3 b): an item whose paying account changes leaves the card it no longer fits, in the same set ──
  const subM = (
    await U('POST', '/api/subscriptions', subBody('W20 moving sub', { accountId: bills }))
  ).json.id
  const cM = (
    await U('POST', '/api/outgo-cards', {
      kind: 'regular',
      name: 'W20 moving card',
      sourceAccountId: bills,
      items: [{ type: 'subscription', id: subM }],
    })
  ).json.id
  const moved = await U(
    'PUT',
    `/api/subscriptions/${subM}`,
    subBody('W20 moving sub', { accountId: salary }),
  )
  const moveSet = await lastSet()
  ok(
    moved.status === 200 && (await state()).outgoCards.find((c) => c.id === cM)?.items.length === 0,
    `a subscription now paid from another account leaves the card → ${moved.status}`,
  )
  ok(
    (moveSet?.changes ?? []).some((c) => c.tableName === 'outgo_card_item' && c.op === 'delete') &&
      (moveSet?.changes ?? []).some((c) => c.tableName === 'subscription'),
    'in the same change set as the subscription',
  )
  const renamedM = await U('PUT', `/api/outgo-cards/${cM}`, {
    kind: 'regular',
    name: 'W20 moving card 2',
    sourceAccountId: bills,
  })
  ok(
    renamedM.status === 200,
    `the card is saved after it (no refusal for the old item) → ${renamedM.status} ${renamedM.json?.error ?? ''}`,
  )
  const undoM = await U('POST', `/api/changes/${moveSet?.id}/revert`)
  const stM = await state()
  ok(
    undoM.status === 200 &&
      stM.subscriptions.find((x) => x.id === subM)?.accountId === bills &&
      stM.outgoCards.find((c) => c.id === cM)?.items.length === 1,
    `one revert brings the account and the item back → ${undoM.status}`,
  )
  // a credit card's paying account: the card and a subscription paid with it leave a card on the old account
  const credit2 = (
    await U('POST', '/api/cards', {
      name: 'W20 credit 2',
      last4: '',
      accountId: card,
      billingDay: 14,
    })
  ).json.id
  const subK = (await U('POST', '/api/subscriptions', subBody('W20 card sub', { cardId: credit2 })))
    .json.id
  const cK = (
    await U('POST', '/api/outgo-cards', {
      kind: 'general',
      name: 'W20 card 2 bill',
      sourceAccountId: card,
      items: [
        { type: 'card', id: credit2 },
        { type: 'subscription', id: subK },
      ],
    })
  ).json.id
  const repay = await U('PUT', `/api/cards/${credit2}`, {
    name: 'W20 credit 2',
    last4: '',
    accountId: bills,
    billingDay: 14,
  })
  ok(
    repay.status === 200 && (await state()).outgoCards.find((c) => c.id === cK)?.items.length === 0,
    `a card now paid from another account takes it and its subscription out of the card → ${repay.status}`,
  )
  // the salary's account: an income card's item paid from the old one leaves it
  const subP = (
    await U('POST', '/api/subscriptions', subBody('W20 pay sub', { accountId: salary }))
  ).json.id
  const cP = (
    await U('POST', '/api/outgo-cards', {
      kind: 'regular',
      name: 'W20 salary card',
      sourceIncome: 'salary',
      items: [{ type: 'subscription', id: subP }],
    })
  ).json.id
  const st5 = await state()
  const payMove = await U('PUT', '/api/settings', { ...st5.settings, payAccountId: bills })
  ok(
    payMove.status === 200 &&
      (await state()).outgoCards.find((c) => c.id === cP)?.items.length === 0,
    `the salary now coming into another account takes the item out of the salary's card → ${payMove.status}`,
  )
  ok(
    (await U('PUT', '/api/settings', { ...(await state()).settings, payAccountId: salary }))
      .status === 200,
    'the salary account back',
  )
  for (const id of [cM, cK, cP]) await U('DELETE', `/api/outgo-cards/${id}`)
  for (const id of [subM, subK, subP]) await U('DELETE', `/api/subscriptions/${id}`)
  await U('DELETE', `/api/cards/${credit2}`)

  // ── the user's two rules ──
  const before = JSON.stringify((await state()).outgoCards)
  const taken = await U('POST', '/api/outgo-cards', {
    kind: 'regular',
    name: 'W20 again',
    sourceAccountId: bills,
    items: [{ type: 'living', id: living }],
  })
  ok(
    taken.status === 400 && /W20 bills 2/.test(taken.json?.error ?? ''),
    `an item already in another card is refused, naming that card → ${taken.status} ${taken.json?.error ?? ''}`,
  )
  const takenPut = await U('PUT', `/api/outgo-cards/${gen.json.id}`, {
    kind: 'general',
    name: 'W20 credit bill',
    sourceAccountId: card,
    items: [
      { type: 'card', id: credit },
      { type: 'living', id: living },
    ],
  })
  ok(takenPut.status === 400, `… also on an update → ${takenPut.status}`)
  const subB = (await U('POST', '/api/subscriptions', subBody('W20 cloud', { accountId: bills })))
    .json.id
  const before2 = JSON.stringify((await state()).outgoCards)
  const wrongAcc = await U('POST', '/api/outgo-cards', {
    kind: 'regular',
    name: 'W20 wrong',
    sourceAccountId: salary,
    items: [{ type: 'subscription', id: subB }],
  })
  ok(
    wrongAcc.status === 400 &&
      /'W20 bills'/.test(wrongAcc.json?.error ?? '') &&
      /W20 cloud/.test(wrongAcc.json?.error ?? ''),
    `an item paid from another account is refused, naming its account → ${wrongAcc.status} ${wrongAcc.json?.error ?? ''}`,
  )
  ok(JSON.stringify((await state()).outgoCards) === before2, '… and nothing is saved')
  const wrongCard = await U('POST', '/api/outgo-cards', {
    kind: 'general',
    name: 'W20 wrong card',
    sourceIncome: 'salary',
    items: [{ type: 'card', id: credit }],
  })
  ok(
    wrongCard.status === 400,
    `a card paid from another account than the one the salary comes into, on the salary card → ${wrongCard.status}`,
  )
  const missing = await U('POST', '/api/outgo-cards', {
    kind: 'regular',
    name: 'W20 missing',
    sourceAccountId: bills,
    items: [{ type: 'living', id: 'no-such-item' }],
  })
  ok(missing.status === 400, `an item that is not the user's → ${missing.status}`)
  ok(
    JSON.stringify((await state()).outgoCards) === before,
    'nothing of the refused writes was saved',
  )
  const key = await U('POST', '/api/keys', {
    name: 'w20-chat',
    expiresInDays: 1,
    write: true,
    confirm: 'chat',
  })
  ok(key.status === 201 && !!key.json?.key, `a write key → ${key.status}`)
  const rpc = (name, args) =>
    U(
      'POST',
      '/api/mcp',
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
      {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${key.json.key}`,
        cookie: '',
        origin: '',
      },
    )
  const pr = await rpc('propose_changes', {
    changes: [
      {
        resource: 'outgo-cards',
        action: 'create',
        data: {
          kind: 'regular',
          name: 'W20 ai',
          sourceAccountId: bills,
          items: [{ type: 'living', id: living }],
        },
      },
    ],
  })
  ok(
    (!!pr.json?.error || pr.json?.result?.isError === true) &&
      /already in the outgo card/.test(pr.text),
    `an MCP proposal with an item already in a card is refused (${pr.text.slice(0, 160)})`,
  )
  const fine = await rpc('propose_changes', {
    changes: [
      {
        resource: 'outgo-cards',
        action: 'update',
        id: reg.json.id,
        data: { kind: 'regular', name: 'W20 bills 3', sourceAccountId: bills },
      },
    ],
  })
  ok(
    !fine.json?.error && fine.json?.result?.isError !== true,
    'an MCP proposal renaming a card is taken',
  )
  const alloc = await rpc('get_allocation', {})
  ok(
    /W20 bills 2/.test(alloc.text) && /W20 music/.test(alloc.text) && /outgoCards/.test(alloc.text),
    'get_allocation lists the cards with their items by name',
  )
  ok(
    JSON.stringify((await state()).outgoCards) === before,
    'the cards are as they were (a proposal changes nothing yet)',
  )

  // ── deletes take the item out, never refused ──
  ok(
    (await U('DELETE', `/api/subscriptions/${subA}`)).status === 204,
    'a subscription in a card can be deleted',
  )
  ok(
    (await U('DELETE', `/api/living-items/${living}`)).status === 204,
    'a living item in a card can be deleted',
  )
  ok((await U('DELETE', `/api/cards/${credit}`)).status === 204, 'a card in a card can be deleted')
  const st2 = await state()
  ok(
    st2.outgoCards.find((c) => c.id === reg.json.id)?.items.length === 0 &&
      st2.outgoCards.find((c) => c.id === gen.json.id)?.items.length === 1,
    `their items are gone (${JSON.stringify(st2.outgoCards.map((c) => [c.name, c.items]))})`,
  )
  const delSet = await lastSet()
  const rv2 = await U('POST', `/api/changes/${delSet?.id}/revert`)
  ok(
    rv2.status === 200 &&
      (await state()).outgoCards.find((c) => c.id === gen.json.id)?.items.length === 2,
    `the card's delete reverts with its item → ${rv2.status}`,
  )
  ok(
    (await U('DELETE', `/api/incomes/${income}`)).status === 204,
    'an income with a card on it can be deleted',
  )
  ok(
    (await U('DELETE', `/api/accounts/${save}`)).status === 204,
    'the account of a deposit card can be deleted',
  )
  const st3 = await state()
  ok(
    !st3.outgoCards.some((c) => c.id === onIncome.json.id || c.id === dep.json.id),
    `the cards attached to the income and showing the account are gone (${st3.outgoCards.map((c) => c.name)})`,
  )
  const del = await U('DELETE', `/api/outgo-cards/${gen.json.id}`)
  ok(
    del.status === 204 && !(await state()).outgoCards.some((c) => c.id === gen.json.id),
    `a card can be deleted with its items → ${del.status}`,
  )
}

async function targetsPart() {
  const acc = (await U('POST', '/api/accounts', accBody('W20 target acc'))).json.id
  const before = JSON.stringify((await state()).targets)
  const none = await U('POST', '/api/targets', {
    name: 'W20 none',
    kind: 'fixed',
    amountMode: 'amount',
  })
  ok(
    none.status === 400 && /통장|account/.test(none.json?.error ?? ''),
    `POST a target with no account → ${none.status} ${none.json?.error ?? ''}`,
  )
  const nul = await U('POST', '/api/targets', {
    name: 'W20 rest',
    kind: 'remainder',
    accountId: null,
  })
  ok(nul.status === 400, `POST the remainder target with accountId null → ${nul.status}`)
  const good = await U('POST', '/api/targets', {
    name: 'W20 fixed',
    kind: 'fixed',
    accountId: acc,
    amountMode: 'amount',
  })
  ok(good.status === 201, `a target with an account is taken → ${good.status}`)
  const keep = await U('PUT', `/api/targets/${good.json.id}`, {
    name: 'W20 fixed 2',
    kind: 'fixed',
    amountMode: 'amount',
  })
  ok(
    keep.status === 200 && keep.json.accountId === acc,
    `PUT that leaves accountId out keeps it → ${keep.status}`,
  )
  const clear = await U('PUT', `/api/targets/${good.json.id}`, {
    name: 'W20 fixed 2',
    kind: 'fixed',
    accountId: null,
    amountMode: 'amount',
  })
  ok(clear.status === 400, `PUT that clears the account → ${clear.status}`)
  const batch = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'targets',
        action: 'create',
        data: { name: 'W20 b', kind: 'fixed', amountMode: 'amount' },
      },
    ],
  })
  ok(batch.status === 400, `a batch with a target with no account → ${batch.status}`)
  const after = (await state()).targets
  ok(
    after.length === JSON.parse(before).length + 1 &&
      after.some((x) => x.id === good.json.id && x.name === 'W20 fixed 2'),
    'only the target with an account was saved',
  )
}

// migrations 0063 and 0064 on data as it was before W-20, made with the API where it still takes it and as the user in SQL where
// it no longer does (a target with no account): a 고정 target with no account (the old 남김), a Savings total (amount
// split: a parking account and an installment saving with a term, with a month adjustment) and an Investment total (ratio
// split), the living and subscriptions targets, a subscription paid from an account, one with no way of paying, one with
// a card, a regular transfer into the installment saving. The numbers the screens read (the left over and every
// account's projected balance, three months, from /api/state with src/lib/calc.ts) are the same after; the targets and
// the outgo cards are what S-37 says; an old change set of a target that went says why it cannot be reverted, another
// still reverts; a second run changes nothing.
async function migration() {
  const MIGRATION =
    readFileSync(new URL('../../drizzle/0063_targets_to_cards.sql', import.meta.url), 'utf8') +
    '\n' +
    readFileSync(
      new URL('../../drizzle/0064_remainder_off_no_account.sql', import.meta.url),
      'utf8',
    )
  const calc = await import('../../src/lib/calc.ts')
  const uid = made[0].id
  const now = new Date()
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const next = calc.addYm(ym, 1)
  const acc = async (name, extra = {}) =>
    (await U('POST', '/api/accounts', { ...accBody(name), ...extra })).json.id
  const salary = await acc('W20 salary')
  const life = await acc('W20 life')
  const bills = await acc('W20 bills')
  const cardPay = await acc('W20 card pay')
  const emerg = await acc('W20 emergency', { group: 'saving', kind: 'parking', amount: 200_000 })
  const term = await acc('W20 term', {
    group: 'saving',
    kind: '정기적금',
    term: '12개월',
    from: '2026-01',
    amount: 300_000,
  })
  const isa = await acc('W20 isa', { group: 'invest', kind: 'isa', ratio: 0.6 })
  const stock = await acc('W20 stock', { group: 'invest', kind: 'stock', ratio: 0.4 })
  const st0 = await state()
  ok(
    (
      await U('PUT', '/api/settings', {
        ...st0.settings,
        netPay: 3_000_000,
        payDay: 25,
        transferDay: 26,
        payAccountId: salary,
        savingSplit: 'amount',
        investSplit: 'ratio',
      })
    ).status === 200,
    'settings: the salary comes into W20 salary',
  )
  const tg = async (body) => (await U('POST', '/api/targets', body)).json?.id
  const tLife = await tg({ name: 'W20 living', kind: 'living', accountId: life })
  const tSubs = await tg({ name: 'W20 subs', kind: 'subscriptions', accountId: bills })
  const tRent = await tg({
    name: 'W20 rent',
    kind: 'fixed',
    accountId: life,
    amountMode: 'amount',
  })
  const tSave = await tg({ name: 'W20 saving', kind: 'saving', accountId: life })
  const tInv = await tg({ name: 'W20 invest', kind: 'invest', accountId: life })
  // rc2-15b: a 여유 전부 target with no account (0064 deletes it; the left over stays in the pay account either way)
  const tRest = await tg({ name: 'W20 rest', kind: 'remainder', accountId: life })
  const ph = await U('POST', '/api/phases', {
    label: '',
    name: 'W20 phase',
    from: '2020-01',
    to: null,
    amounts: { [tRent]: 500_000, [tInv]: 500_000 },
  })
  const adj = await U('POST', '/api/month-adjusts', {
    ym: next,
    targetId: tSave,
    amount: 600_000,
    reason: 'W20 more',
  })
  const visa = (
    await U('POST', '/api/cards', {
      name: 'W20 visa',
      last4: '',
      accountId: cardPay,
      billingDay: 14,
    })
  ).json.id
  const subBody = (name, amount, pay) => ({
    name,
    plan: '',
    amount,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    category: 'tool',
    nextDate: `${ym}-07`,
    path: 'direct',
    verified: false,
    ...pay,
  })
  const music = (
    await U('POST', '/api/subscriptions', subBody('W20 music', 11_000, { accountId: bills }))
  ).json.id
  const news = (await U('POST', '/api/subscriptions', subBody('W20 news', 7_000, {}))).json.id
  const video = (
    await U('POST', '/api/subscriptions', subBody('W20 video', 13_000, { cardId: visa }))
  ).json.id
  const food = (
    await U('POST', '/api/living-items', {
      name: 'W20 food',
      kind: '',
      payMethod: '',
      amount: 300_000,
      from: null,
      code: null,
      amounts: {},
    })
  ).json.id
  const xf = await U('POST', '/api/transfers', {
    name: 'W20 to term',
    fromAccountId: cardPay,
    toAccountId: term,
    amount: 50_000,
    day: 27,
    fromYm: ym,
    stopYm: null,
  })
  const bal = await Promise.all(
    [salary, life, bills, cardPay, emerg, term, isa, stock].map((a) =>
      U('POST', '/api/balances', { accountId: a, date: `${ym}-01`, amount: 1_000_000, note: '' }),
    ),
  )
  ok(
    [tLife, tSubs, tRent, tSave, tInv, visa, music, news, video, food].every(Boolean) &&
      ph.status === 201 &&
      adj.status === 201 &&
      xf.status === 201 &&
      bal.every((r) => r.status === 201),
    'the data: eight accounts, five targets, a phase, a month adjustment, a card, three subscriptions, a living item, a transfer, balances',
  )
  // as before W-20: the 고정 target, the Savings and Investment totals with no account (row-level security: as the user)
  const [role] = await sql`select rolsuper, rolbypassrls from pg_roles where rolname = current_user`
  ok(
    role && !role.rolsuper && !role.rolbypassrls,
    `the role is no superuser and does not bypass row-level security (${JSON.stringify(role)})`,
  )
  await sql.begin(async (q) => {
    await q`select set_config('app.user_id', ${uid}, true)`
    const w =
      await q`update allocation_target set account_id = null where user_id = ${uid} and id in (${tRent}, ${tSave}, ${tInv}, ${tRest})`
    ok(w.count === 4, `four targets with no account, as before W-20 (${w.count})`)
  })
  const months = [0, 1, 2].map((k) => calc.addYm(ym, k))
  const numbers = (st) => ({
    rest: months.map((m) => [m, calc.monthMoney(st, m).dist.remainder]),
    balances: st.accounts.map((a) => [
      a.name,
      (calc.projectAccount(a, st, new Set(), ym, 3) ?? []).map((p) => [
        p.ym,
        p.inflow,
        p.outflow,
        p.end,
      ]),
    ]),
  })
  const sets = (await U('GET', '/api/changes?limit=60')).json ?? []
  const setOf = (id) =>
    sets.find((x) =>
      x.changes.some(
        (c) => c.op === 'insert' && c.tableName === 'allocation_target' && c.after?.id === id,
      ),
    )
  const setOfSub = sets.find((x) =>
    x.changes.some(
      (c) => c.op === 'insert' && c.tableName === 'subscription' && c.after?.id === video,
    ),
  )
  const before = await state()
  const nBefore = numbers(before)
  await sql.unsafe(MIGRATION)
  const after = await state()
  const nAfter = numbers(after)
  ok(
    JSON.stringify(nAfter) === JSON.stringify(nBefore),
    `the left over and every projected balance are the same for three months (left over ${JSON.stringify(nAfter.rest)})`,
  )
  if (JSON.stringify(nAfter) !== JSON.stringify(nBefore))
    console.log('   before', JSON.stringify(nBefore), '\n   after ', JSON.stringify(nAfter))
  // what S-37 says
  const names = (xs) => xs.map((x) => x.name).sort()
  ok(
    !after.targets.some((x) => [tRent, tSave, tInv, tRest].includes(x.id)) &&
      !after.targets.some((x) => !x.accountId),
    `the 고정 target and the 여유 전부 target with no account and the two totals are gone (${JSON.stringify(after.targets.map((x) => [x.name, x.kind, x.accountId]))})`,
  )
  const perItem = after.targets.filter((x) => [emerg, term, isa, stock].includes(x.accountId))
  // rc2-15b (S-25): labelled 저축 / 투자, each sending its item's amount; the ratio split's total stays with the first (isa)
  const kindOf = (a) => perItem.find((x) => x.accountId === a)?.kind
  ok(
    perItem.length === 4 &&
      [emerg, term].every((a) => kindOf(a) === 'saving') &&
      [isa, stock].every((a) => kindOf(a) === 'invest'),
    `one 저축 / 투자 target per item account (${JSON.stringify(perItem.map((x) => [x.name, x.kind]))})`,
  )
  const amountOf = (accountId) =>
    after.phases.find((p) => p.id === ph.json.id).amounts[
      perItem.find((x) => x.accountId === accountId).id
    ]
  ok(
    amountOf(emerg) === undefined &&
      amountOf(term) === undefined &&
      amountOf(isa) === 500_000 &&
      amountOf(stock) === undefined,
    `phase amounts: none for the amount split (the items' amounts decide), the ratio total on the first (${[emerg, term, isa, stock].map(amountOf)})`,
  )
  const dist = calc.monthMoney(after, ym).dist.rows
  const sent = (a) => dist.find((r) => r.key === perItem.find((x) => x.accountId === a).id)?.amount
  ok(
    sent(emerg) === 200_000 &&
      sent(term) === 300_000 &&
      sent(isa) === 300_000 &&
      sent(stock) === 200_000,
    `each sends its item's month amount (${[emerg, term, isa, stock].map(sent)})`,
  )
  const adjs = after.monthAdjusts
    .filter((x) => x.ym === next && perItem.some((t) => t.id === x.targetId))
    .map((x) => [perItem.find((t) => t.id === x.targetId).accountId, x.amount])
  ok(
    JSON.stringify(adjs.sort()) ===
      JSON.stringify(
        [
          [emerg, 240_000],
          [term, 360_000],
        ].sort(),
      ),
    `the Savings month adjustment spread over its items (${JSON.stringify(adjs)})`,
  )
  const rent = after.livingItems.find((x) => x.name === 'W20 rent')
  ok(
    rent && rent.amount === 0 && rent.amounts[ph.json.id] === 500_000,
    `the 고정 target is a living item with its phase amount (${JSON.stringify(rent)})`,
  )
  const cardOf = (type, id) =>
    after.outgoCards.find((c) => c.items.some((i) => i.type === type && i.id === id))
  ok(
    cardOf('living', rent?.id)?.sourceAccountId === salary &&
      cardOf('living', rent?.id)?.kind === 'regular',
    'it is in the regular card of the pay account',
  )
  ok(
    cardOf('living', food)?.sourceAccountId === life,
    "the living items are in the living target account's regular card",
  )
  ok(
    cardOf('subscription', music)?.sourceAccountId === bills &&
      cardOf('subscription', news)?.sourceAccountId === bills,
    "the subscription paid from bills and the one with no way of paying are in bills' regular card",
  )
  ok(
    cardOf('card', visa)?.kind === 'general' &&
      cardOf('card', visa)?.sourceAccountId === cardPay &&
      !cardOf('subscription', video),
    'the card is in a general card of its paying account (its subscription goes with its bill)',
  )
  const deposits = after.outgoCards.filter((c) => c.kind === 'deposit')
  ok(
    deposits.length === 1 &&
      deposits[0].depositAccountId === term &&
      deposits[0].sourceAccountId === salary,
    `the installment saving has a deposit card on the pay account (${JSON.stringify(deposits)})`,
  )
  // the change log: an old set of a target that went says why; another old set still reverts
  const gone = await U('POST', `/api/changes/${setOf(tRent)?.id}/revert`)
  ok(
    gone.status === 409 && typeof gone.json?.error === 'string',
    `the create of the 고정 target that went cannot be reverted, and says why → ${gone.status} ${gone.json?.error ?? ''}`,
  )
  const other = await U('POST', `/api/changes/${setOfSub?.id}/revert`)
  ok(
    other.status === 200 && !(await state()).subscriptions.some((x) => x.id === video),
    `an older set of a row still there reverts → ${other.status}`,
  )
  const once = JSON.stringify(await state())
  await sql.unsafe(MIGRATION)
  ok(JSON.stringify(await state()) === once, 'the migration runs again and changes nothing more')
}
