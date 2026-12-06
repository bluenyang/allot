import { ok } from '../lib/check.mjs'
import { U } from './context.mjs'

export async function payWays(S) {
  const { state } = S
  const ONE_OF = 'A subscription is paid with a card or from an account, not both.'
  const SUB = {
    name: 'RC1 paid sub',
    category: 'tool',
    plan: 'RC1 Basic',
    amount: 10_000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    nextDate: '2031-02-10',
    path: 'direct',
    verified: false,
  }
  const mkAcc = async (name) => {
    const r = await U('POST', '/api/accounts', { name, role: '', inflow: '', outflow: '' })
    if (r.status !== 201) throw new Error(`account ${name} → ${r.status} ${r.text}`)
    return r.json.id
  }
  const mkCard = async (name, accountId) => {
    const r = await U('POST', '/api/cards', { name, last4: '', accountId, billingDay: 14 })
    if (r.status !== 201) throw new Error(`card ${name} → ${r.status} ${r.text}`)
    return r.json.id
  }
  const acc1 = await mkAcc('RC1 sub account')
  const card1 = await mkCard('RC1 sub card', acc1)
  const loose = await mkCard('RC1 sub card, no account', null)
  const way = (x) =>
    `${x?.cardId ?? '-'}/${x?.accountId ?? '-'}`
      .replace(card1, 'card1')
      .replace(loose, 'loose')
      .replace(acc1, 'acc1')
  const saved = async (id) => (await state()).subscriptions.find((x) => x.id === id)

  // the 0.1.9 shape: no way of paying, answered as null
  const c0 = await U('POST', '/api/subscriptions', SUB)
  const sid = c0.json?.id
  ok(
    c0.status === 201 &&
      c0.json.cardId === null &&
      c0.json.accountId === null &&
      way(await saved(sid)) === '-/-',
    `pay: a subscription in the 0.1.9 shape → ${c0.status}, no card and no account (${way(c0.json)})`,
  )
  const put1 = (body, headers) =>
    U('PUT', `/api/subscriptions/${sid}`, { ...SUB, ...body }, headers)
  // saved and read back, kept by a body that leaves the keys out, cleared by null
  const p1 = await put1({ cardId: card1 })
  ok(
    p1.status === 200 && way(p1.json) === 'card1/-' && way(await saved(sid)) === 'card1/-',
    `pay: a card is saved and read back (${p1.status}, ${way(p1.json)})`,
  )
  const p2 = await put1({ plan: 'RC1 Plus' })
  ok(
    p2.status === 200 &&
      p2.json.plan === 'RC1 Plus' &&
      way(p2.json) === 'card1/-' &&
      way(await saved(sid)) === 'card1/-',
    `pay: a body in the 0.1.9 shape keeps the card and writes the rest (${way(p2.json)})`,
  )
  const p3 = await put1({ cardId: null, accountId: acc1 })
  ok(
    p3.status === 200 && way(p3.json) === '-/acc1' && way(await saved(sid)) === '-/acc1',
    `pay: the card cleared and an account set in one body (${way(p3.json)})`,
  )
  const p4 = await put1({})
  ok(
    p4.status === 200 && way(p4.json) === '-/acc1',
    `pay: a body in the 0.1.9 shape keeps the account (${way(p4.json)})`,
  )
  const p5 = await put1({ accountId: null })
  ok(
    p5.status === 200 && way(p5.json) === '-/-' && way(await saved(sid)) === '-/-',
    `pay: null clears the account (${way(p5.json)})`,
  )
  const p6 = await put1({ cardId: loose })
  ok(
    p6.status === 200 && way(p6.json) === 'loose/-',
    `pay: a card without a paying account may be linked (${p6.status}, ${way(p6.json)})`,
  )
  const p7 = await put1({ cardId: card1, accountId: null })
  ok(
    p7.status === 200 && way(p7.json) === 'card1/-',
    `pay: the whole row sent, as the screen does (${way(p7.json)})`,
  )
  const c1Inner = await U('POST', '/api/subscriptions', {
    ...SUB,
    name: 'RC1 paid sub 2',
    accountId: acc1,
  })
  ok(
    c1Inner.status === 201 && way(c1Inner.json) === '-/acc1',
    `pay: a new subscription with an account → ${c1Inner.status} (${way(c1Inner.json)})`,
  )
  const sid2 = c1Inner.json.id
  Object.assign(S, { ONE_OF, SUB, mkAcc, mkCard, acc1, card1, loose, way, saved, sid, put1, sid2 })
}
