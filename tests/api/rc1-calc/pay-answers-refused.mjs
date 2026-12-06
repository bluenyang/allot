import { ok } from '../lib/check.mjs'
import { BODY, U, tool } from './context.mjs'

export async function payAnswersRefused(S) {
  const {
    state,
    put,
    acc1,
    SUB,
    kRead,
    sid,
    card1,
    sid2,
    put1,
    loose,
    EN,
    ONE_OF,
    way,
    saved,
    vCard,
    vAcc,
    LINK,
  } = S

  // the MCP answers: list_subscriptions names the card or the account, list_accounts takes the charges out
  const was = (await state()).settings
  ok(
    (
      await put({
        ...BODY,
        payShift: 'none',
        transferShift: 'none',
        billingShift: 'none',
        monthBasis: 'calendar',
        monthBasisCardId: null,
        monthNaming: 'auto',
      })
    ).status === 200,
    'pay: calendar months, no rule',
  )
  const nowP = new Date(
    new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).replace(' ', 'T'),
  )
  const todayP = `${nowP.getFullYear()}-${String(nowP.getMonth() + 1).padStart(2, '0')}-${String(nowP.getDate()).padStart(2, '0')}`
  ok(
    (
      await U('POST', '/api/balances', {
        accountId: acc1,
        date: todayP,
        amount: 500_000,
        note: '',
      })
    ).status === 201,
    'pay: a balance record of the account, today',
  )
  const sid3 = (await U('POST', '/api/subscriptions', { ...SUB, name: 'RC1 paid sub 3' })).json?.id
  const lsP = await tool(kRead, 'list_subscriptions', {})
  const rowP = (id) => lsP.data?.subscriptions?.find((x) => x.id === id)
  const said = (x) => JSON.stringify([x?.cardId, x?.card, x?.accountId, x?.account, x?.payPath])
  ok(
    !lsP.failed &&
      said(rowP(sid)) === JSON.stringify([card1, 'RC1 sub card', null, null, 'direct']) &&
      said(rowP(sid2)) === JSON.stringify([null, null, acc1, 'RC1 sub account', 'direct']),
    `list_subscriptions: the card and its name, the account and its name (${said(rowP(sid)).replace(card1, 'card1')}, ${said(rowP(sid2)).replace(acc1, 'acc1')})`,
  )
  ok(
    !!sid3 && said(rowP(sid3)) === JSON.stringify([null, null, null, null, 'direct']),
    `list_subscriptions: a subscription that does not say has the four keys as null (${said(rowP(sid3))})`,
  )
  ok(
    (await U('DELETE', `/api/subscriptions/${sid3}`)).status === 204,
    'pay: that subscription is deleted again',
  )
  // both are charged on the 10th from January 2031 on (one cycle before the date entered): the account pays its own
  // charge on the 10th, and on the 14th of the month after the card's charge of the 10th
  const laP = await tool(kRead, 'list_accounts', { months: 60 })
  const outP = (m) =>
    laP.data?.accounts?.find((a) => a.id === acc1)?.projection?.find((r) => r.month === m)
      ?.outflowKrw
  ok(
    !laP.failed &&
      outP('2030-12') === 0 &&
      outP('2031-01') === 10_000 &&
      outP('2031-02') === 20_000 &&
      outP('2031-03') === 20_000,
    `list_accounts: the account pays nothing in 2030-12 (${outP('2030-12')}), its own charge in 2031-01 (${outP('2031-01')}), and from 2031-02 that and the card's bill (${outP('2031-02')}, ${outP('2031-03')})`,
  )
  ok(
    (await put1({ cardId: loose, accountId: null })).status === 200,
    'pay: the first subscription moves to the card without a paying account',
  )
  const laP2 = await tool(kRead, 'list_accounts', { months: 60 })
  const outP2 = (m) =>
    laP2.data?.accounts?.find((a) => a.id === acc1)?.projection?.find((r) => r.month === m)
      ?.outflowKrw
  ok(
    outP2('2031-02') === 10_000 &&
      laP2.data?.accounts?.every(
        (a) =>
          a.id === acc1 ||
          !a.projection ||
          a.projection.every(
            (r, i) =>
              r.outflowKrw ===
              laP.data.accounts.find((b) => b.id === a.id).projection[i].outflowKrw,
          ),
      ),
    `list_accounts: with a card that has no paying account its charge leaves no account (the account's 2031-02: ${outP2('2031-02')})`,
  )
  ok(
    (await put1({ cardId: card1, accountId: null })).status === 200 &&
      (
        await put({
          ...BODY,
          payShift: was.payShift,
          transferShift: was.transferShift,
          billingShift: was.billingShift,
          monthBasis: was.monthBasis,
          monthBasisCardId: was.monthBasisCardId,
          monthNaming: was.monthNaming,
        })
      ).status === 200,
    'pay: the first card again, and the settings are put back',
  )

  // refused: both, an id that does not exist, another user's id, an empty id
  const both = await put1({ cardId: card1, accountId: acc1 }, EN)
  const bothNew = await U(
    'POST',
    '/api/subscriptions',
    { ...SUB, name: 'RC1 both', cardId: card1, accountId: acc1 },
    EN,
  )
  ok(
    both.status === 400 &&
      both.json?.error === ONE_OF &&
      bothNew.status === 400 &&
      bothNew.json?.error === ONE_OF,
    `pay: a card and an account together → ${both.status} "${both.json?.error}", also for a new one (${bothNew.status})`,
  )
  // a body that names one of the two while the other is saved is not refused: the way of paying is one of the two,
  // so naming one clears the other (W-7's report, A-37) — through the API and through propose_changes
  const half = await put1({ accountId: acc1 }, EN)
  const half2 = await U(
    'PUT',
    `/api/subscriptions/${sid2}`,
    { ...SUB, name: 'RC1 paid sub 2', cardId: card1 },
    EN,
  )
  ok(
    half.status === 200 && way(half.json) === '-/acc1' && way(await saved(sid)) === '-/acc1',
    `pay: an account named while a card is saved → ${half.status}, the account replaces the card (${way(await saved(sid))})`,
  )
  ok(
    half2.status === 200 && way(half2.json) === 'card1/-' && way(await saved(sid2)) === 'card1/-',
    `pay: a card named while an account is saved → ${half2.status}, the card replaces the account (${way(await saved(sid2))})`,
  )
  // and back the same way: the card named for the first, the account for the second
  const back1 = await put1({ cardId: card1 }, EN)
  const back2 = await U(
    'PUT',
    `/api/subscriptions/${sid2}`,
    { ...SUB, name: 'RC1 paid sub 2', accountId: acc1 },
    EN,
  )
  ok(
    back1.status === 200 &&
      back2.status === 200 &&
      way(await saved(sid)) === 'card1/-' &&
      way(await saved(sid2)) === '-/acc1',
    `pay: named the other way round, each is back (${way(await saved(sid))}, ${way(await saved(sid2))})`,
  )
  const got = []
  for (const [k, id] of [
    ['cardId', 'no-such-card'],
    ['accountId', 'no-such-account'],
    ['cardId', vCard.json.id],
    ['accountId', vAcc.json.id],
    ['cardId', acc1],
    ['accountId', card1],
  ]) {
    const r = await put1({ cardId: null, accountId: null, [k]: id }, EN)
    got.push(r.status === 400 && r.json?.error === LINK ? 400 : `${r.status}! ${r.json?.error}`)
  }
  ok(
    got.every((x) => x === 400),
    `pay: a card or account id that does not exist, another user's, and an id of the other kind → ${got.join(', ')} "${LINK}"`,
  )
  const empties = []
  for (const k of ['cardId', 'accountId'])
    for (const bad of ['', 12, true]) empties.push((await put1({ [k]: bad })).status)
  ok(
    empties.every((x) => x === 400),
    `pay: '', a number and a boolean for either key → ${empties.join(', ')}`,
  )
  ok(
    way(await saved(sid)) === 'card1/-' &&
      way(await saved(sid2)) === '-/acc1' &&
      !(await state()).subscriptions.some((x) => x.name === 'RC1 both'),
    'pay: the refused bodies left the rows as they were',
  )
}
