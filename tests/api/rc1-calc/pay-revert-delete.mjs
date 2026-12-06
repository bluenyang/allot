import { ok } from '../lib/check.mjs'
import { sql, U, tool } from './context.mjs'

export async function payRevertDelete(S) {
  const {
    put1,
    lastSet,
    uid,
    saved,
    sid,
    way,
    card1,
    state,
    acc1,
    sid2,
    mkAcc,
    mkCard,
    SUB,
    EN,
    apply,
    loose,
    kChat,
    vCard,
  } = S

  // a change logged before the columns existed (the 0.1.9 shape) is still reverted, and leaves the way of paying
  ok((await put1({ plan: 'RC1 Max' })).status === 200, 'pay: a plan change of the row')
  const oldSet = await lastSet()
  const strippedInner = await sql.begin(async (q) => {
    await q`select set_config('app.user_id', ${uid}, true)`
    const r =
      await q`update change_log set before = before - 'cardId' - 'accountId', after = after - 'cardId' - 'accountId'
        where user_id = ${uid} and set_id = ${oldSet.id} and table_name = 'subscription' and op = 'update'`
    return r.count
  })
  const rvOld = await U('POST', `/api/changes/${oldSet.id}/revert`)
  const afterOld = await saved(sid)
  ok(
    strippedInner === 1 &&
      rvOld.status === 200 &&
      afterOld.plan === 'RC1 Basic' &&
      way(afterOld) === 'card1/-',
    `pay: a subscription change logged without the two keys is reverted → ${rvOld.status}, the plan is back (${afterOld.plan}) and the card stays (${way(afterOld)})`,
  )

  // deleting the card: not refused, the subscription is unlinked in the same change set; the revert brings both back
  const delC = await U('DELETE', `/api/cards/${card1}`)
  const setC = await lastSet()
  const logsC = (await U('GET', `/api/changes/${setC.id}`)).json.changes
  const subLog = logsC.find((c) => c.tableName === 'subscription')
  ok(
    delC.status === 204 &&
      way(await saved(sid)) === '-/-' &&
      logsC.length === 2 &&
      logsC.some((c) => c.tableName === 'card' && c.op === 'delete') &&
      subLog?.op === 'update' &&
      subLog.rowKey.id === sid &&
      subLog.before.cardId === card1 &&
      subLog.after.cardId === null,
    `pay: deleting the card → ${delC.status}, the subscription has no way of paying and the change set holds the card and the subscription row`,
  )
  const rvC = await U('POST', `/api/changes/${setC.id}/revert`)
  ok(
    rvC.status === 200 &&
      (await state()).cards.some((c) => c.id === card1) &&
      way(await saved(sid)) === 'card1/-',
    `pay: reverting the delete → ${rvC.status}: the card is back and the subscription uses it again`,
  )
  // deleting the account: the same for the subscription paid from it (its card is unlinked from it too, as before)
  const delA = await U('DELETE', `/api/accounts/${acc1}`)
  const setA = await lastSet()
  const logsA = (await U('GET', `/api/changes/${setA.id}`)).json.changes
  const subLogA = logsA.find((c) => c.tableName === 'subscription')
  ok(
    delA.status === 204 &&
      way(await saved(sid2)) === '-/-' &&
      way(await saved(sid)) === 'card1/-' &&
      subLogA?.rowKey.id === sid2 &&
      subLogA.before.accountId === acc1 &&
      subLogA.after.accountId === null &&
      logsA.some((c) => c.tableName === 'bank_account' && c.op === 'delete') &&
      logsA.some((c) => c.tableName === 'card' && c.op === 'update'),
    `pay: deleting the account → ${delA.status}, the subscription paid from it has no way of paying; the one paid by card keeps its card`,
  )
  const rvA = await U('POST', `/api/changes/${setA.id}/revert`)
  ok(
    rvA.status === 200 &&
      way(await saved(sid2)) === '-/acc1' &&
      (await state()).cards.find((c) => c.id === card1)?.accountId === acc1,
    `pay: reverting the delete → ${rvA.status}: the account is back, with the subscription and the card on it`,
  )

  // the insert of a card or an account is not reverted while a subscription is paid with it (S-12); unlinked first, it is
  const acc2 = await mkAcc('RC1 sub account 2')
  const setAcc2 = await lastSet()
  const card2 = await mkCard('RC1 sub card 2', null)
  const setCard2 = await lastSet()
  const CHILD = 'Something was linked to it afterwards, so this cannot be reverted.'
  ok(
    (await put1({ cardId: card2, accountId: null })).status === 200 &&
      (
        await U('PUT', `/api/subscriptions/${sid2}`, {
          ...SUB,
          name: 'RC1 paid sub 2',
          cardId: null,
          accountId: acc2,
        })
      ).status === 200,
    'pay: one subscription uses the new card, the other the new account',
  )
  const rvCard2 = await U('POST', `/api/changes/${setCard2.id}/revert`, undefined, EN)
  const rvAcc2 = await U('POST', `/api/changes/${setAcc2.id}/revert`, undefined, EN)
  const st2 = await state()
  ok(
    rvCard2.status === 409 &&
      rvAcc2.status === 409 &&
      rvCard2.json?.error === rvAcc2.json?.error &&
      st2.cards.some((c) => c.id === card2) &&
      st2.accounts.some((a) => a.id === acc2),
    `pay: reverting the insert of a card or an account a subscription is paid with → ${rvCard2.status}, ${rvAcc2.status} "${rvCard2.json?.error}"; both stay`,
  )
  ok(rvCard2.json?.error === CHILD, `pay: the answer is the one for a linked item ("${CHILD}")`)
  ok(
    (await put1({ cardId: card1, accountId: null })).status === 200 &&
      (
        await U('PUT', `/api/subscriptions/${sid2}`, {
          ...SUB,
          name: 'RC1 paid sub 2',
          cardId: null,
          accountId: acc1,
        })
      ).status === 200,
    'pay: the two subscriptions go back to the first card and account',
  )
  const rvCard2b = await U('POST', `/api/changes/${setCard2.id}/revert`)
  const rvAcc2b = await U('POST', `/api/changes/${setAcc2.id}/revert`)
  const st3 = await state()
  ok(
    rvCard2b.status === 200 &&
      rvAcc2b.status === 200 &&
      !st3.cards.some((c) => c.id === card2) &&
      !st3.accounts.some((a) => a.id === acc2),
    `pay: once nothing uses them the two inserts are reverted → ${rvCard2b.status}, ${rvAcc2b.status}`,
  )

  // a proposal sets the card, keeps it when the keys are left out, refuses both, replaces the card when it names an
  // account alone (A-37), and deletes a card in use the same way
  const pSetInner = await apply([
    {
      resource: 'subscriptions',
      action: 'update',
      id: sid2,
      data: { ...SUB, name: 'RC1 paid sub 2', cardId: loose, accountId: null },
    },
  ])
  ok(
    !pSetInner.failed && way(await saved(sid2)) === 'loose/-',
    `pay: propose_changes sets the card, applied (${way(await saved(sid2))})`,
  )
  const pKeepInner = await apply([
    {
      resource: 'subscriptions',
      action: 'update',
      id: sid2,
      data: { ...SUB, name: 'RC1 paid sub 2', plan: 'RC1 Pro' },
    },
  ])
  const afterKeep = await saved(sid2)
  ok(
    !pKeepInner.failed && afterKeep.plan === 'RC1 Pro' && way(afterKeep) === 'loose/-',
    `pay: a proposal that leaves the keys out keeps the card (${way(afterKeep)})`,
  )
  const pBoth = await tool(kChat, 'propose_changes', {
    changes: [
      {
        resource: 'subscriptions',
        action: 'update',
        id: sid2,
        data: { ...SUB, name: 'RC1 paid sub 2', cardId: loose, accountId: acc1 },
      },
    ],
  })
  const pGone = await tool(kChat, 'propose_changes', {
    changes: [
      {
        resource: 'subscriptions',
        action: 'update',
        id: sid2,
        data: { ...SUB, name: 'RC1 paid sub 2', cardId: vCard.json.id },
      },
    ],
  })
  ok(
    pBoth.failed && pGone.failed && way(await saved(sid2)) === 'loose/-',
    "pay: propose_changes refuses a card with an account in one body, and another user's card",
  )
  const pHalf = await apply([
    {
      resource: 'subscriptions',
      action: 'update',
      id: sid2,
      data: { ...SUB, name: 'RC1 paid sub 2', plan: 'RC1 Pro', accountId: acc1 },
    },
  ])
  ok(
    !pHalf.failed && way(await saved(sid2)) === '-/acc1',
    `pay: a proposal that names an account while a card is saved is taken: the account replaces the card (${way(await saved(sid2))})`,
  )
  const pHalf2 = await apply([
    {
      resource: 'subscriptions',
      action: 'update',
      id: sid2,
      data: { ...SUB, name: 'RC1 paid sub 2', plan: 'RC1 Pro', cardId: loose },
    },
  ])
  ok(
    !pHalf2.failed && way(await saved(sid2)) === 'loose/-',
    `pay: and one that names the card again puts it back (${way(await saved(sid2))})`,
  )
  const pNewInner = await apply([
    {
      resource: 'subscriptions',
      action: 'create',
      data: { ...SUB, name: 'RC1 proposed sub', accountId: acc1 },
    },
  ])
  const proposed = (await state()).subscriptions.find((x) => x.name === 'RC1 proposed sub')
  ok(
    !pNewInner.failed && way(proposed) === '-/acc1',
    `pay: propose_changes creates a subscription paid from an account (${way(proposed)})`,
  )
  const pDel = await apply([{ resource: 'cards', action: 'delete', id: loose }])
  ok(
    !pDel.failed &&
      way(await saved(sid2)) === '-/-' &&
      !(await state()).cards.some((c) => c.id === loose),
    `pay: propose_changes deletes a card a subscription uses, applied: the subscription is unlinked (${way(await saved(sid2))})`,
  )

  for (const id of [sid, sid2, proposed?.id]) if (id) await U('DELETE', `/api/subscriptions/${id}`)
  ok(
    (await U('DELETE', `/api/cards/${card1}`)).status === 204 &&
      (await U('DELETE', `/api/accounts/${acc1}`)).status === 204,
    'pay: the card and the account are deleted again',
  )
  ok(
    !(await state()).subscriptions.some(
      (x) => x.name.startsWith('RC1 paid') || x.name === 'RC1 proposed sub',
    ),
    'pay: the subscriptions are gone',
  )
}
