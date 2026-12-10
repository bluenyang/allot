import { ok } from '../lib/check.mjs'
import { api, MARK, spend } from './context.mjs'

export async function createLivingCards(S) {
  const { ids, created, before } = S

  // ── spec 013 V-5: living items, the new account fields, balance records, cards, a card / buffer-use spending ──
  // Marker rows that stay for verify (the phase above gives them per-phase amounts).
  ids.livingItem = await created(
    '/api/living-items',
    {
      name: `${MARK}-li`,
      kind: 'k',
      payMethod: 'm',
      amount: 1_000,
      from: '2090-01',
      note: MARK,
      amounts: { [ids.phase]: 5_000 },
    },
    { amount: 2_000 },
  )
  const acc2 = {
    name: `${MARK}-acc`,
    role: '',
    inflow: '',
    outflow: '',
    bank: 'b',
    last4: '0123',
    kind: 'k',
    rate: '3.1%',
    term: '12m',
    buffer: 100_000,
    goal: 5_000_000,
    annualLimit: 20_000_000,
    group: 'saving',
    amount: 50_000,
    ratio: 0.25,
    from: '2090-01',
    stopFrom: '2090-06',
    goalAck: 4_000_000,
    note: MARK,
    amounts: { [ids.phase]: 60_000 },
    afterMaturity: `${MARK}-after`,
  }
  ids.acc2 = await created('/api/accounts', acc2, { buffer: 150_000 })
  ids.balance = await created(
    '/api/balances',
    { accountId: ids.acc2, date: '2090-01-05', amount: 1_000_000, note: MARK },
    { amount: 1_100_000 },
  )
  ids.card = await created(
    '/api/cards',
    { name: `${MARK}-card`, last4: '0123', accountId: ids.acc2, billingDay: 5, note: MARK },
    { billingDay: 20 },
  )
  const lumpCard = {
    ...spend,
    name: `${MARK}-cl`,
    how: 'lump',
    count: 1,
    fee: 0,
    cardId: ids.card,
    rounds: [{ no: 1, date: '2090-02-20', amount: 300_000, state: 'left', edited: false }],
  }
  ids.cardSpend = await created('/api/spendings', lumpCard, { note: 'n2' })
  const buf = (name, cardId, over = {}) => ({
    ...spend,
    name,
    how: 'buffer',
    payBy: 'card',
    count: 3,
    fee: 0,
    interval: null,
    cardId,
    refillFrom: '2090-02-25',
    rounds: [1, 2, 3].map((no) => ({
      no,
      date: `2090-0${no + 1}-25`,
      amount: 100_000,
      state: 'left',
      edited: false,
    })),
    ...over,
  })
  ids.bufSpend = await created('/api/spendings', buf(`${MARK}-buf`, ids.card), {
    refillFrom: '2090-02-26',
  })
  // rc.2 (S-14): one month's amount of the fixed target
  ids.adjust = await created(
    '/api/month-adjusts',
    { ym: '2090-03', targetId: ids.target, amount: 7_000, reason: MARK },
    { amount: 8_000 },
  )
  const lv = (await api('GET', '/api/state')).json.livingItems.find((x) => x.code === 'food')
  ok(lv?.amount === 300_001, `PUT /api/living (above) changed the coded food item → ${lv?.amount}`)

  // One refused value and one accepted boundary value per S-9 limit. An accepted row is deleted at once.
  const refused = async (path, body, why) => {
    const r = await api('POST', path, body)
    ok(r.status === 400, `POST ${path} with ${why} → ${r.status} (want 400)`)
  }
  const accepted = async (path, body, why, check) => {
    const r = await api('POST', path, body)
    ok(
      r.status === 201 && (!check || check(r.json)),
      `POST ${path} with ${why} → ${r.status} (want 201)`,
    )
    if (r.status === 201)
      ok(
        (await api('DELETE', `${path}/${r.json.id}`)).status === 204,
        `DELETE that ${path.split('/')[2]} row`,
      )
  }
  const li = {
    name: `${MARK}-lb`,
    kind: '',
    payMethod: '',
    amount: 0,
    from: null,
    note: '',
    amounts: {},
  }
  const s41 = 'x'.repeat(41),
    s40 = 'x'.repeat(40),
    m201 = 'x'.repeat(201),
    m200 = 'x'.repeat(200)
  await refused('/api/living-items', { ...li, name: ' ' }, 'an empty name')
  await refused('/api/living-items', { ...li, amount: -1 }, 'amount -1')
  await accepted('/api/living-items', { ...li, amount: 0 }, 'amount 0', (j) => j.amount === 0)
  await refused('/api/living-items', { ...li, amount: 2_147_483_648 }, 'amount 2^31')
  await accepted(
    '/api/living-items',
    { ...li, amount: 2_147_483_647 },
    'amount 2^31-1',
    (j) => j.amount === 2_147_483_647,
  )
  await refused('/api/living-items', { ...li, amount: 1.5 }, 'amount 1.5')
  await refused('/api/living-items', { ...li, from: '2090-13' }, 'from 2090-13')
  await accepted(
    '/api/living-items',
    { ...li, from: '2090-12' },
    'from 2090-12',
    (j) => j.from === '2090-12',
  )
  await refused('/api/living-items', { ...li, kind: s41 }, 'a kind of 41 characters')
  await accepted(
    '/api/living-items',
    { ...li, kind: s40, payMethod: s40 },
    'a kind and a pay method of 40 characters',
    (j) => j.kind === s40 && j.payMethod === s40,
  )
  await refused('/api/living-items', { ...li, note: m201 }, 'a note of 201 characters')
  await accepted(
    '/api/living-items',
    { ...li, note: m200 },
    'a note of 200 characters',
    (j) => j.note === m200,
  )
  const ac = { name: `${MARK}-ab`, role: '', inflow: '', outflow: '' }
  await accepted(
    '/api/accounts',
    ac,
    'only the four old fields',
    (j) => j.buffer === 0 && j.goal === null && j.use === 'other' && j.last4 === '',
  )
  await refused('/api/accounts', { ...ac, last4: '123' }, "last4 '123'")
  await refused('/api/accounts', { ...ac, last4: '12a4' }, "last4 '12a4'")
  await accepted(
    '/api/accounts',
    { ...ac, last4: '0123' },
    "last4 '0123'",
    (j) => j.last4 === '0123',
  )
  await refused('/api/accounts', { ...ac, buffer: -1 }, 'buffer -1')
  await accepted(
    '/api/accounts',
    { ...ac, buffer: 2_147_483_647, goal: 0, annualLimit: 2_147_483_647 },
    'buffer and limit 2^31-1, goal 0',
    (j) => j.buffer === 2_147_483_647 && j.goal === 0,
  )
  await refused('/api/accounts', { ...ac, goal: 2_147_483_648 }, 'goal 2^31')
  await refused('/api/accounts', { ...ac, group: 'saving', ratio: 0.12345 }, 'ratio 0.12345')
  await refused('/api/accounts', { ...ac, group: 'saving', ratio: 1.0001 }, 'ratio 1.0001')
  await accepted(
    '/api/accounts',
    { ...ac, group: 'invest', ratio: 0.1234 },
    'ratio 0.1234',
    (j) => j.ratio === 0.1234,
  )
  await accepted(
    '/api/accounts',
    { ...ac, group: 'invest', ratio: 1 },
    'ratio 1',
    (j) => j.ratio === 1,
  )
  await refused(
    '/api/accounts',
    { ...ac, group: null, amount: 1_000 },
    'a monthly amount without a group',
  )
  await refused('/api/accounts', { ...ac, group: null, ratio: 0.5 }, 'a ratio without a group')
  await refused(
    '/api/accounts',
    { ...ac, group: null, amounts: { [ids.phase]: 1 } },
    'phase amounts without a group',
  )
  await refused('/api/accounts', { ...ac, from: '2090-1' }, "from '2090-1'")
  await refused('/api/accounts', { ...ac, stopFrom: '2090-00' }, "stopFrom '2090-00'")
  await refused('/api/accounts', { ...ac, bank: s41 }, 'a bank of 41 characters')
  await accepted(
    '/api/accounts',
    { ...ac, bank: s40, kind: s40, rate: s40, term: s40, note: m200 },
    'bank, kind, rate, term of 40 and a note of 200',
    (j) => j.bank === s40 && j.term === s40 && j.note === m200,
  )
  await refused('/api/accounts', { ...ac, note: m201 }, 'a note of 201 characters')
  const bl = { accountId: ids.acc2, date: '2090-02-28', amount: 0, note: '' }
  await accepted(
    '/api/balances',
    bl,
    'date 2090-02-28 and amount 0',
    (j) => j.date === '2090-02-28' && j.amount === 0,
  )
  await refused('/api/balances', { ...bl, date: '2090-02-30' }, 'date 2090-02-30')
  await refused('/api/balances', { ...bl, date: '2090-02' }, "date '2090-02'")
  // spec 026 R-1: a balance below zero is taken (tests/api/balance-signed.mjs); a fraction is still refused
  await refused('/api/balances', { ...bl, amount: -1.5 }, 'amount -1.5')
  await refused(
    '/api/balances',
    { ...bl, accountId: 'no-such-account' },
    'an account that does not exist',
  )
  const cd = { name: `${MARK}-cb`, last4: '', accountId: null, billingDay: null, note: '' }
  await accepted(
    '/api/cards',
    cd,
    'no account and no billing day',
    (j) => j.accountId === null && j.billingDay === null,
  )
  await refused('/api/cards', { ...cd, name: '' }, 'an empty name')
  await refused('/api/cards', { ...cd, last4: '123' }, "last4 '123'")
  await accepted('/api/cards', { ...cd, last4: '0123' }, "last4 '0123'", (j) => j.last4 === '0123')
  await refused('/api/cards', { ...cd, billingDay: 0 }, 'billing day 0')
  await refused('/api/cards', { ...cd, billingDay: 32 }, 'billing day 32')
  await accepted(
    '/api/cards',
    { ...cd, billingDay: 31 },
    'billing day 31',
    (j) => j.billingDay === 31,
  )
  await refused(
    '/api/cards',
    { ...cd, accountId: 'no-such-account' },
    'an account that does not exist',
  )
  // rc.2 (S-26): an adjustment amount is a whole won of 0 or more; its target is any but the remainder target (W-18)
  const ad = { ym: '2090-04', targetId: ids.target, amount: 0, reason: '' }
  await accepted('/api/month-adjusts', ad, 'amount 0', (j) => j.amount === 0 && j.ym === '2090-04')
  await refused('/api/month-adjusts', { ...ad, amount: -1 }, 'amount -1')
  await refused('/api/month-adjusts', { ...ad, amount: 1.5 }, 'amount 1.5')
  await refused('/api/month-adjusts', { ...ad, amount: 2_147_483_648 }, 'amount 2^31')
  await accepted(
    '/api/month-adjusts',
    { ...ad, amount: 2_147_483_647 },
    'amount 2^31-1',
    (j) => j.amount === 2_147_483_647,
  )
  await refused('/api/month-adjusts', { ...ad, ym: '2090-13' }, 'ym 2090-13')
  // the reason: S-26 sets no limit on it (review rc2-1 F-4; checked in tests/api/budget-rules.mjs)
  await accepted(
    '/api/month-adjusts',
    { ...ad, reason: m200 },
    'a reason of 200 characters',
    (j) => j.reason === m200,
  )
  // spec 019 S-26 since W-18 (A-122): a living or subscriptions target may be 고정, so it takes a month adjustment too
  // (taking more is no refusal); the remainder target still takes none
  for (const kind of ['living', 'subscriptions']) {
    const tg = before.json.targets.find((x) => x.kind === kind)
    if (!tg) continue
    const r = await api('POST', '/api/month-adjusts', { ...ad, targetId: tg.id, amount: 3_000 })
    const back =
      r.status === 201
        ? (await api('GET', '/api/state')).json.monthAdjusts.find((x) => x.id === r.json.id)
        : null
    ok(
      r.status === 201 &&
        back?.targetId === tg.id &&
        back?.amount === 3_000 &&
        back?.ym === '2090-04',
      `POST /api/month-adjusts with a '${kind}' target → ${r.status} (want 201), read back ${JSON.stringify(back)}`,
    )
    if (r.status === 201)
      ok(
        (await api('DELETE', `/api/month-adjusts/${r.json.id}`)).status === 204,
        'DELETE that month-adjusts row',
      )
  }
  const rest = before.json.targets.find((x) => x.kind === 'remainder')
  if (rest)
    await refused('/api/month-adjusts', { ...ad, targetId: rest.id }, "a 'remainder' target")
  await refused(
    '/api/month-adjusts',
    { ...ad, targetId: 'no-such-target' },
    'a target that does not exist',
  )
  // rc.2 (S-26): afterMaturity is free text of up to 200 characters
  await accepted(
    '/api/accounts',
    { ...ac, group: 'saving', afterMaturity: m200 },
    'afterMaturity of 200 characters',
    (j) => j.afterMaturity === m200,
  )
  await refused(
    '/api/accounts',
    { ...ac, group: 'saving', afterMaturity: m201 },
    'afterMaturity of 201 characters',
  )
  await accepted(
    '/api/accounts',
    ac,
    'no afterMaturity (the 0.1.7-rc.1 body)',
    (j) => (j.afterMaturity ?? '') === '',
  )
  // spendings (S-9): a buffer use needs a card that has a paying account, by card, no fee, a refill start
  const noAcc = await api('POST', '/api/cards', { ...cd, name: `${MARK}-noacc` })
  ok(noAcc.status === 201, `POST a card without an account → ${noAcc.status}`)
  await refused('/api/spendings', buf(`${MARK}-b1`, null), 'a buffer use without a card')
  await refused(
    '/api/spendings',
    buf(`${MARK}-b2`, noAcc.json?.id),
    'a buffer use whose card has no paying account',
  )
  await refused(
    '/api/spendings',
    buf(`${MARK}-b3`, ids.card, { payBy: 'salary' }),
    'a buffer use paid from the salary account',
  )
  await refused(
    '/api/spendings',
    buf(`${MARK}-b4`, ids.card, {
      fee: 1_000,
      rounds: buf('', '').rounds.map((r) => (r.no === 3 ? { ...r, amount: 101_000 } : r)),
    }),
    'a buffer use with a fee',
  )
  await refused(
    '/api/spendings',
    buf(`${MARK}-b5`, ids.card, { refillFrom: null }),
    'a buffer use without a refill start',
  )
  await refused(
    '/api/spendings',
    buf(`${MARK}-b6`, ids.card, { count: 61 }),
    'a buffer use over 61 months',
  )
  await accepted(
    '/api/spendings',
    buf(`${MARK}-b7`, ids.card, {
      count: 1,
      rounds: [{ no: 1, date: '2090-02-25', amount: 300_000, state: 'left', edited: false }],
    }),
    'a buffer use over 1 month (A-3)',
  )
  await refused(
    '/api/spendings',
    { ...lumpCard, name: `${MARK}-r1`, refillFrom: '2090-02-25' },
    'a refill start on a lump sum',
  )
  await refused(
    '/api/spendings',
    { ...lumpCard, name: `${MARK}-r2`, payBy: 'salary' },
    'a card on a salary spending',
  )
  await accepted(
    '/api/spendings',
    { ...lumpCard, name: `${MARK}-r3`, cardId: noAcc.json?.id },
    'a card lump sum on a card without an account',
    (j) => j.cardId === noAcc.json?.id,
  )
  if (noAcc.status === 201)
    ok(
      (await api('DELETE', `/api/cards/${noAcc.json.id}`)).status === 204,
      'DELETE the card without an account',
    )
  Object.assign(S, { lumpCard, buf, ac, cd })
}
