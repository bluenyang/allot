import { ok } from '../lib/check.mjs'
import { U, state, lastSet, accBody } from './context.mjs'

export async function cardsCrudReverts(S) {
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
  Object.assign(S, {
    salary,
    bills,
    card,
    save,
    credit,
    subBody,
    subA,
    living,
    income,
    reg,
    gen,
    dep,
    onIncome,
  })
}
