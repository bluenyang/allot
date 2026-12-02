// spec 019 S-32…S-37 (W-20): made-up data shaped like a real user's month, for the W-20 task E2E (flow-tasks.spec.ts
// 'W-20') and the screen shots: the salary (3,200,000 on the 25th) comes into a salary account, a side income (400,000 on
// the 10th); a living account (the seed's living target, 나가는 만큼), a subscriptions account (the seed's subscriptions
// target, 나가는 만큼), a card account that pays two credit cards with different billing days (14th, 1st) and gets what leaves it (나가는 만큼), an emergency
// fund that gets two targets (비상금 300,000 and 경조사 100,000), a buffer account (고정 200,000) and an installment
// saving with a regular transfer of 300,000 from the salary account on the 27th; living items (식비, 교통, a rent-like
// 월세), subscriptions (one paid from the subscriptions account, one with no way of paying, one on each card) and a lump
// card spending. Outgo cards: the living items on the living account, the subscriptions account's two subscriptions, the
// rent on the salary account (where the old 남김 goes, S-37), a general card with the two credit cards, a deposit card for
// the saving on the salary account. Every name starts with the mark; `drop` puts the seed's rows and the settings back
// and deletes the rest. No date, name or amount of the seed is read as a constant.
import type { APIRequestContext } from '@playwright/test'
import { TASK_SETTINGS } from './flow-tasks-data'

export interface W20Data {
  mark: string
  ym: string
  nextYm: string
  acc: Record<'salary' | 'live' | 'subs' | 'cards' | 'emg' | 'buffer' | 'save', string>
  names: Record<'salary' | 'live' | 'subs' | 'cards' | 'emg' | 'buffer' | 'save' | 'side' | 'cardA' | 'cardB' | 'music' | 'news' | 'video' | 'cloud' | 'food' | 'bus' | 'rent' | 'laptop' | 'xfer' | 'tgEmg' | 'tgGift' | 'tgBuffer' | 'tgCards' | 'ocLive' | 'ocSubs' | 'ocPay' | 'ocCards' | 'ocSave', string>
  ids: Record<'cardA' | 'cardB' | 'music' | 'news' | 'video' | 'cloud' | 'food' | 'bus' | 'rent' | 'laptop' | 'xfer' | 'tgEmg' | 'tgGift' | 'tgBuffer' | 'tgCards' | 'side' | 'liveTarget' | 'subsTarget' | 'ocLive' | 'ocSubs' | 'ocPay' | 'ocCards' | 'ocSave', string>
  /** the two cards' billing days */
  billing: { a: number; b: number }
  drop: (request?: APIRequestContext) => Promise<void>
}

const ymOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

/**
 * `plain`: names without the mark, as a user would write them (the screen shots of rc2-15b) — only on the throwaway stack
 * of `disposable.sh` (:15184), which is deleted after the run; `drop` still deletes by id.
 */
export async function makeW20Data(request: APIRequestContext, base: string, mark: string, o: { cards?: boolean; plain?: boolean } = {}): Promise<W20Data> {
  const withCards = o.cards ?? true
  if (o.plain && base !== 'http://127.0.0.1:15184') throw new Error('plain names only on the disposable stack (:15184)')
  let req = request
  const call = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) => {
    const r = await req.fetch(path, { method, data, headers: { origin: base } })
    const json = await r.json().catch(() => null)
    if (r.status() >= 400) throw new Error(`${method} ${path} → ${r.status()} ${JSON.stringify(json)}`)
    return json
  }
  const st = await call('GET', '/api/state')
  const settings = { ...st.settings }
  const now = new Date()
  const ym = ymOf(now)
  const nextYm = ymOf(new Date(now.getFullYear(), now.getMonth() + 1, 1))
  type Row = Record<string, unknown> & { id: string; kind: string }
  const seedPhase = (st.phases as (Row & { from: string; to: string | null; amounts: Record<string, number> })[]).find((p) => p.from <= ym && (p.to === null || p.to >= ym))
  if (!seedPhase) throw new Error('no phase covers this month (run scripts/test-server/seed.mjs)')
  const seedSubs = (st.targets as Row[]).find((x) => x.kind === 'subscriptions')
  const seedLive = (st.targets as Row[]).find((x) => x.kind === 'living')
  if (!seedSubs || !seedLive) throw new Error('the seed has no subscriptions or living target (run scripts/test-server/seed.mjs)')
  const n = (s: string) => (o.plain ? s : `${mark} ${s}`)
  const names: W20Data['names'] = {
    salary: n('급여 통장'), live: n('생활비 통장'), subs: n('구독 통장'), cards: n('카드값 통장'), emg: n('비상금 통장'), buffer: n('버퍼 통장'), save: n('적금 통장'),
    side: n('부업'), cardA: n('A카드'), cardB: n('B카드'), music: n('음악'), news: n('뉴스'), video: n('영상'), cloud: n('클라우드'),
    food: n('식비'), bus: n('교통'), rent: n('월세'), laptop: n('노트북'), xfer: n('적금 넣기'),
    tgEmg: n('비상금'), tgGift: n('경조사'), tgBuffer: n('버퍼'), tgCards: n('카드값 보내기'),
    ocLive: n('생활비'), ocSubs: n('구독료'), ocPay: n('고정 지출'), ocCards: n('카드값'), ocSave: n('적금'),
  }
  const made: [string, string][] = []
  const { id: seedId, ...seedBody } = seedPhase
  const drop = async (other?: APIRequestContext) => {
    if (other) req = other
    const errs: string[] = []
    const tryIt = async (f: () => Promise<unknown>) => { try { await f() } catch (e) { errs.push((e as Error).message) } }
    for (const t of [seedSubs, seedLive]) { const { id, ...body } = t; await tryIt(() => call('PUT', `/api/targets/${id}`, body)) }
    await tryIt(() => call('PUT', `/api/phases/${seedId}`, seedBody))
    await tryIt(() => call('PUT', '/api/settings', settings))
    const now2 = await call('GET', '/api/state')
    for (const c of now2.outgoCards as { id: string; name: string }[]) if (c.name.startsWith(mark) || (o.plain && Object.values(names).includes(c.name))) await tryIt(() => call('DELETE', `/api/outgo-cards/${c.id}`))
    for (const [p, id] of made) await tryIt(() => call('DELETE', `${p}/${id}`)) // the accounts last
    if (errs.length) throw new Error(`clean-up: ${errs.join(' · ')}`)
  }
  const acc = {} as W20Data['acc']
  const ids = { liveTarget: seedLive.id, subsTarget: seedSubs.id } as W20Data['ids']
  const billing = { a: 14, b: 1 }
  try {
    for (const k of ['salary', 'live', 'subs', 'cards', 'emg', 'buffer', 'save'] as const) {
      const r = await call('POST', '/api/accounts', {
        name: names[k], role: '', inflow: '', outflow: '', bank: '△△은행',
        ...(k === 'buffer' ? { buffer: 300_000 } : {}), ...(k === 'save' ? { kind: '정기적금', term: '12개월', from: ym } : {}),
      })
      acc[k] = r.id
      made.push(['/api/accounts', r.id])
    }
    await call('PUT', '/api/settings', { ...settings, ...TASK_SETTINGS, netPay: 3_200_000, payDay: 25, transferDay: 26, payAccountId: acc.salary, billingShift: 'none', payShift: 'none', transferShift: 'none' })
    const side = await call('POST', '/api/incomes', { name: names.side, cycle: 'monthly', day: 10, amount: 400_000, accountId: acc.salary, note: '' })
    ids.side = side.id
    made.unshift(['/api/incomes', side.id])
    // the targets: the seed's living and subscriptions targets on their accounts; two targets to the emergency fund; the buffer
    { const { id, ...body } = seedLive; await call('PUT', `/api/targets/${id}`, { ...body, accountId: acc.live, amountMode: 'outgo' }) }
    { const { id, ...body } = seedSubs; await call('PUT', `/api/targets/${id}`, { ...body, accountId: acc.subs, amountMode: 'outgo' }) }
    for (const [k, name, a, mode] of [['tgEmg', names.tgEmg, acc.emg, 'amount'], ['tgGift', names.tgGift, acc.emg, 'amount'], ['tgBuffer', names.tgBuffer, acc.buffer, 'amount'], ['tgCards', names.tgCards, acc.cards, 'outgo']] as const) {
      const r = await call('POST', '/api/targets', { name, kind: 'fixed', accountId: a, amountMode: mode })
      ids[k] = r.id
      made.unshift(['/api/targets', r.id])
    }
    await call('PUT', `/api/phases/${seedId}`, { ...seedBody, amounts: { ...seedPhase.amounts, [ids.tgEmg]: 300_000, [ids.tgGift]: 100_000, [ids.tgBuffer]: 200_000 } })
    // the cards: two billing days, both paid from the card account
    ids.cardA = (await call('POST', '/api/cards', { name: names.cardA, last4: '', accountId: acc.cards, billingDay: billing.a, note: '' })).id
    ids.cardB = (await call('POST', '/api/cards', { name: names.cardB, last4: '', accountId: acc.cards, billingDay: billing.b, note: '' })).id
    made.unshift(['/api/cards', ids.cardA], ['/api/cards', ids.cardB])
    const sub = (name: string, amount: number, day: string, how: Record<string, string>) => call('POST', '/api/subscriptions', {
      name, plan: '기본', amount, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', category: 'content', nextDate: `${ym}-${day}`, path: 'direct', verified: false, ...how,
    })
    ids.music = (await sub(names.music, 11_000, '05', { accountId: acc.subs })).id
    ids.news = (await sub(names.news, 7_000, '12', {})).id
    ids.video = (await sub(names.video, 13_500, '03', { cardId: ids.cardA })).id
    ids.cloud = (await sub(names.cloud, 3_300, '20', { cardId: ids.cardB })).id
    for (const k of ['music', 'news', 'video', 'cloud'] as const) made.unshift(['/api/subscriptions', ids[k]])
    const item = (name: string, amount: number) => call('POST', '/api/living-items', { name, kind: '', payMethod: '', amount, from: null, code: null, amounts: {} })
    ids.food = (await item(names.food, 400_000)).id
    ids.bus = (await item(names.bus, 80_000)).id
    ids.rent = (await item(names.rent, 550_000)).id
    for (const k of ['food', 'bus', 'rent'] as const) made.unshift(['/api/living-items', ids[k]])
    // a lump spending on card A, bought on the 2nd: billed on A's billing day next month (the data's own day)
    const bill = `${nextYm}-${String(billing.a).padStart(2, '0')}`
    ids.laptop = (await call('POST', '/api/spendings', {
      name: names.laptop, note: '', category: 'etc', bought: `${ym}-02`, amount: 600_000, currency: 'KRW', fxRate: null, fxBuffer: null,
      how: 'lump', payBy: 'card', count: 1, fee: 0, interval: null, cancelled: false, cardId: ids.cardA, rounds: [{ no: 1, date: bill, amount: 600_000, state: 'left', edited: false }],
    })).id
    made.unshift(['/api/spendings', ids.laptop])
    ids.xfer = (await call('POST', '/api/transfers', { name: names.xfer, fromAccountId: acc.salary, toAccountId: acc.save, amount: 300_000, day: 27, fromYm: ym, stopYm: null })).id
    made.unshift(['/api/transfers', ids.xfer])
    const balance = (a: string, amount: number) => call('POST', '/api/balances', { accountId: a, date: `${ym}-01`, amount, note: '' })
    for (const [k, amount] of [['salary', 1_200_000], ['live', 300_000], ['subs', 50_000], ['cards', 200_000], ['emg', 4_000_000], ['buffer', 300_000], ['save', 1_500_000]] as const) {
      made.unshift(['/api/balances', (await balance(acc[k], amount)).id])
    }
    if (withCards) {
      const card = async (body: Record<string, unknown>) => (await call('POST', '/api/outgo-cards', body)).id as string
      ids.ocLive = await card({ kind: 'regular', name: names.ocLive, sourceAccountId: acc.live, items: [{ type: 'living', id: ids.food }, { type: 'living', id: ids.bus }] })
      ids.ocSubs = await card({ kind: 'regular', name: names.ocSubs, sourceAccountId: acc.subs, items: [{ type: 'subscription', id: ids.music }, { type: 'subscription', id: ids.news }] })
      ids.ocPay = await card({ kind: 'regular', name: names.ocPay, sourceAccountId: acc.salary, items: [{ type: 'living', id: ids.rent }] })
      ids.ocCards = await card({ kind: 'general', name: names.ocCards, sourceAccountId: acc.cards, items: [{ type: 'card', id: ids.cardA }, { type: 'card', id: ids.cardB }] })
      ids.ocSave = await card({ kind: 'deposit', name: names.ocSave, sourceAccountId: acc.salary, depositAccountId: acc.save })
    }
  } catch (e) {
    await drop().catch(() => undefined)
    throw e
  }
  return { mark, ym, nextYm, acc, names, ids, billing, drop }
}
