import { readFileSync } from 'node:fs'

import { ok } from '../lib/check.mjs'
import { sql, made, U, state, accBody } from './context.mjs'

// migrations 0063 and 0064 on data as it was before W-20, made with the API where it still takes it and as the user in SQL where
// it no longer does (a target with no account): a 고정 target with no account (the old 남김), a Savings total (amount
// split: a parking account and an installment saving with a term, with a month adjustment) and an Investment total (ratio
// split), the living and subscriptions targets, a subscription paid from an account, one with no way of paying, one with
// a card, a regular transfer into the installment saving. The numbers the screens read (the left over and every
// account's projected balance, three months, from /api/state with src/lib/calc.ts) are the same after; the targets and
// the outgo cards are what S-37 says; an old change set of a target that went says why it cannot be reverted, another
// still reverts; a second run changes nothing.
export async function migration() {
  const MIGRATION =
    readFileSync(
      new URL('../../../apps/api/drizzle/0063_targets_to_cards.sql', import.meta.url),
      'utf8',
    ) +
    '\n' +
    readFileSync(
      new URL('../../../apps/api/drizzle/0064_remainder_off_no_account.sql', import.meta.url),
      'utf8',
    )
  const calc = await import('@allot/core/calc')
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
