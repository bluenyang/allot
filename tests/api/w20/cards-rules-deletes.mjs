import { ok } from '../lib/check.mjs'
import { U, state, lastSet } from './context.mjs'

export async function cardsRulesDeletes(S) {
  const {
    subBody,
    bills,
    salary,
    card,
    living,
    gen,
    credit,
    reg,
    subA,
    income,
    save,
    onIncome,
    dep,
  } = S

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
