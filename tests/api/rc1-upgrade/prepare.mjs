import { ok, failures, arm } from '../lib/check.mjs'
import {
  MARK,
  isObj,
  api,
  state,
  named,
  mine,
  todayIn,
  ymAdd,
  dayOf,
  offWeekend,
  withKey,
} from './context.mjs'

// ───────────────────────────── prepare ─────────────────────────────
export async function prepare() {
  const st = await state()
  const left = Object.entries(st).flatMap(([k, v]) =>
    Array.isArray(v) ? v.filter((r) => isObj(r) && mine(r)).map((r) => `${k}: ${named(r)}`) : [],
  )
  ok(
    left.length === 0,
    `no "${MARK}" row yet${left.length ? ` (run cleanup first: ${left.join('; ')})` : ''}`,
  )
  const subsTarget = (st.targets ?? []).find((t) => t.kind === 'subscriptions')
  ok(!!subsTarget, `the seed's subscriptions target is there (${subsTarget?.name})`)
  if (failures()) return
  arm()
  const today = todayIn(st.preferences?.timezone)
  const ym = today.slice(0, 7)
  const create = async (what, path, body) => {
    const r = await api('POST', path, body)
    ok(
      r.status === 201,
      `create ${what} → ${r.status}${r.status === 201 ? ` id ${r.json.id}` : ` ${JSON.stringify(r.json)}`}`,
    )
    return r.json
  }

  // the account first: its note keeps what cleanup has to put back
  const restore = {
    dayShift: st.settings.dayShift ?? null,
    subsTargetId: subsTarget.id,
    subsAccountId: subsTarget.accountId ?? null,
  }
  const acc = await create('account "RC1-up pay" (buffer 300,000)', '/api/accounts', {
    name: `${MARK}pay`,
    role: 'card payments',
    inflow: 'salary',
    outflow: 'card',
    buffer: 300_000,
    note: `restore ${JSON.stringify(restore)}`,
  })
  console.log(`  kept for cleanup: ${JSON.stringify(restore)}`)

  // settings: only the holiday rule changes; every other value stays as the seed or an earlier run left it
  const s0 = st.settings
  const put = await api('PUT', '/api/settings', { ...s0, dayShift: 'before' })
  ok(
    put.status === 200 && put.json?.dayShift === 'before',
    `settings: dayShift ${s0.dayShift} → ${put.json?.dayShift} (${put.status}); kept: payDay ${put.json?.payDay}, transferDay ${put.json?.transferDay}, billingDay ${put.json?.billingDay}, netPay ${put.json?.netPay}, subRound ${put.json?.subRound}, fxRate ${put.json?.fxRate}, fxBuffer ${put.json?.fxBuffer}`,
  )

  await create('own date "RC1-up own 31" (day 31, out)', '/api/schedules', {
    name: `${MARK}own 31`,
    day: 31,
    accountId: null,
    direction: 'out',
    note: '',
  })
  const card = await create(
    'card "RC1-up card" (billing day 14, paid from RC1-up pay)',
    '/api/cards',
    { name: `${MARK}card`, last4: '', accountId: acc.id, billingDay: 14, note: '' },
  )

  const { id: _id, ...target } = subsTarget
  const link = await api('PUT', `/api/targets/${subsTarget.id}`, { ...target, accountId: acc.id })
  ok(
    link.status === 200 && link.json?.accountId === acc.id,
    `subscriptions target "${subsTarget.name}": accountId ${subsTarget.accountId ?? null} → ${link.json?.accountId} (${link.status})`,
  )

  // spendings
  const base = {
    note: '',
    category: '생활',
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    fee: 0,
    interval: null,
    cancelled: false,
  }
  const round = (no, date, amount) => ({ no, date, amount, state: 'left', edited: false })
  // The dates a round is saved with are the ones the app works out under the rule just set (weekends and the account's
  // holidays): the billing and pay dates of get_schedule. The card bills on the settings' billing day only when both
  // are 14; otherwise day 14 moved off a weekend.
  const sched = await withKey((tool) => tool('get_schedule', { from: ym, months: 4 }))
  const dates = (n) => sched.months.find((m) => m.month === ymAdd(ym, n))?.dates
  const bill = (n) =>
    (put.json?.billingDay === 14 && dates(n)?.billing?.date) || offWeekend(dayOf(ymAdd(ym, n), 14))
  const spend = async (what, body) => {
    const r = await create(`spending ${what}`, '/api/spendings', body)
    console.log(
      `  bought ${body.bought}; rounds ${body.rounds.map((x) => `${x.date} ${x.amount}`).join(', ')}`,
    )
    return r
  }
  await spend('"RC1-up card lump" (card, lump sum 120,000)', {
    ...base,
    name: `${MARK}card lump`,
    bought: dayOf(ym, 20),
    amount: 120_000,
    how: 'lump',
    payBy: 'card',
    cardId: card.id,
    count: 1,
    rounds: [round(1, bill(1), 120_000)],
  })
  await spend('"RC1-up card 3m" (card, 3-month installment 300,000 + fee 6,000)', {
    ...base,
    name: `${MARK}card 3m`,
    bought: dayOf(ym, 10),
    amount: 300_000,
    fee: 6_000,
    how: 'installment',
    payBy: 'card',
    cardId: card.id,
    count: 3,
    rounds: [round(1, bill(1), 102_000), round(2, bill(2), 102_000), round(3, bill(3), 102_000)],
  })
  const refill = (n) => dates(n)?.pay?.date || offWeekend(dayOf(ymAdd(ym, n), st.settings.payDay))
  console.log(
    `  dates from get_schedule: billing ${[1, 2, 3].map(bill).join(', ')}; pay ${[1, 2].map(refill).join(', ')}`,
  )
  await spend('"RC1-up buffer use" (card, from the buffer 200,000, 2 refills)', {
    ...base,
    name: `${MARK}buffer use`,
    bought: dayOf(ym, 12),
    amount: 200_000,
    how: 'buffer',
    payBy: 'card',
    cardId: card.id,
    count: 2,
    refillFrom: refill(1),
    rounds: [round(1, refill(1), 100_000), round(2, refill(2), 100_000)],
  })
  await spend('"RC1-up salary lump" (salary account, 77,000)', {
    ...base,
    name: `${MARK}salary lump`,
    bought: today,
    amount: 77_000,
    how: 'lump',
    payBy: 'salary',
    count: 1,
    rounds: [round(1, today, 77_000)],
  })
  await spend('"RC1-up subs lump" (subscription account, 33,000)', {
    ...base,
    name: `${MARK}subs lump`,
    bought: today,
    amount: 33_000,
    how: 'lump',
    payBy: 'subs',
    count: 1,
    rounds: [round(1, today, 33_000)],
  })

  // subscriptions and their plan changes
  const sub = (name, over) => ({
    name: `${MARK}${name}`,
    category: 'tool',
    plan: 'basic',
    amount: 10_000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    path: 'direct',
    verified: false,
    ...over,
  })
  const m27 = await create(
    `subscription "RC1-up monthly 27" (10,000 a month, next charge ${dayOf(ym, 27)})`,
    '/api/subscriptions',
    sub('monthly 27', { nextDate: dayOf(ym, 27) }),
  )
  await create(
    `plan change "RC1-up price 30" (amount 10,000 → 15,000, effective ${dayOf(ym, 30)})`,
    '/api/plan-changes',
    { subId: m27.id, effective: dayOf(ym, 30), to: { amount: 15_000 }, note: `${MARK}price 30` },
  )
  const m28 = await create(
    `subscription "RC1-up cancel after charge" (8,000 a month, next charge ${dayOf(ym, 28)})`,
    '/api/subscriptions',
    sub('cancel after charge', { amount: 8_000, nextDate: dayOf(ym, 28) }),
  )
  await create(
    `plan change "RC1-up cancel 29" (status → cancelled, effective ${dayOf(ym, 29)})`,
    '/api/plan-changes',
    {
      subId: m28.id,
      effective: dayOf(ym, 29),
      to: { status: 'cancelled' },
      note: `${MARK}cancel 29`,
    },
  )
  await create(
    `subscription "RC1-up yearly" (120,000 a year, next charge ${dayOf(ymAdd(ym, 1), 15)})`,
    '/api/subscriptions',
    sub('yearly', {
      amount: 120_000,
      cycle: 'yearly',
      plan: 'yearly',
      nextDate: dayOf(ymAdd(ym, 1), 15),
    }),
  )

  await create(`balance record of RC1-up pay (1,500,000 on ${today})`, '/api/balances', {
    accountId: acc.id,
    date: today,
    amount: 1_500_000,
    note: `${MARK}balance`,
  })
  console.log(`prepared for ${today} (month ${ym})`)
}
