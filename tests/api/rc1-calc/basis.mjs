import { ok } from '../lib/check.mjs'
import { sql, client, tool, PASS, BODY, made, A, U } from './context.mjs'

export async function basis(S) {
  const { state, put, kChat, apply, lastSet } = S

  // ── basis: what a month is (W-3) ──
  const month = (x) => [x?.monthBasis, x?.monthBasisCardId, x?.monthNaming].join('/')
  const monthNow = async () => month((await state()).settings)
  const mcols =
    await sql`select column_name, data_type, is_nullable, column_default from information_schema.columns
    where table_name = 'settings' and column_name in ('month_basis', 'month_basis_card_id', 'month_naming') order by 1`
  const mcons =
    await sql`select conname from pg_constraint where conname in ('settings_month_basis', 'settings_month_naming', 'settings_month_basis_card_fk') order by 1`
  ok(
    mcols
      .map((c) => `${c.column_name} ${c.data_type} ${c.is_nullable} ${c.column_default}`)
      .join('; ') ===
      "month_basis text NO 'calendar'::text; month_basis_card_id text YES null; month_naming text NO 'auto'::text" &&
      mcons.length === 3,
    `settings has the three month columns with their defaults, the two checks and the card foreign key (${mcons.map((c) => c.conname)})`,
  )
  ok(
    (await monthNow()) === 'calendar//auto',
    `a settings row saved only by bodies without the three keys reads calendar, no card, auto (${await monthNow()})`,
  )
  // an account that never saved its settings gets the same from the defaults
  const emailV = `rc1-v-${Date.now()}@example.com`
  const cv = await A('POST', '/api/auth/admin/create-user', {
    email: emailV,
    password: PASS,
    name: 'RC1 V',
    role: 'user',
  })
  ok(cv.status === 200, `create V → ${cv.status}`)
  const vid = cv.json.user.id
  made.push({ id: vid, email: emailV })
  const V = client()
  ok((await V.signIn(emailV, PASS)).status === 200, 'V signs in')
  ok(
    month((await V('GET', '/api/state')).json.settings) === 'calendar//auto',
    'an account without a settings row reads calendar, no card, auto',
  )

  const MCARD = {
    name: 'RC1 basis card',
    last4: '',
    accountId: null,
    billingDay: 25,
    usageFrom: 12,
  }
  const b1 = (await U('POST', '/api/cards', MCARD)).json.id
  const b2 = (
    await U('POST', '/api/cards', { ...MCARD, name: 'RC1 basis card 2', usageFrom: null })
  ).json.id
  ok(!!b1 && !!b2, 'basis: two cards of U')
  const m1 = await put({ ...BODY, monthBasis: 'card', monthBasisCardId: b1, monthNaming: 'end' })
  ok(
    m1.status === 200 &&
      month(m1.json) === `card/${b1}/end` &&
      (await monthNow()) === `card/${b1}/end`,
    `the three keys are saved and read back (${m1.status}, ${month(m1.json).replace(b1, 'b1')})`,
  )
  const m2 = await put(BODY)
  ok(
    m2.status === 200 && month(m2.json) === `card/${b1}/end` && m2.json.netPay === BODY.netPay,
    'a body in the 0.1.9 shape keeps the three and writes the rest',
  )
  const m3 = await put({ ...BODY, monthNaming: 'start' })
  ok(
    m3.status === 200 && month(m3.json) === `card/${b1}/start`,
    'monthNaming alone changes that key only',
  )
  const m4 = await put({ ...BODY, monthBasis: 'pay' })
  ok(
    m4.status === 200 && month(m4.json) === `pay/${b1}/start`,
    'monthBasis alone changes that key only: the card stays under another basis',
  )
  const m5 = await put({ ...BODY, monthBasisCardId: b2 })
  ok(
    m5.status === 200 && month(m5.json) === `pay/${b2}/start`,
    'monthBasisCardId alone changes that key only (a card without a first day is taken)',
  )
  const m6 = await put({ ...(await state()).settings })
  ok(
    m6.status === 200 && month(m6.json) === `pay/${b2}/start`,
    'the whole row sent back, as the screen does, keeps them',
  )
  for (const monthBasis of ['calendar', 'card', 'pay']) {
    for (const monthNaming of ['auto', 'start', 'end']) {
      const r = await put({ ...BODY, monthBasis, monthNaming })
      ok(
        r.status === 200 && month(r.json) === `${monthBasis}/${b2}/${monthNaming}`,
        `${monthBasis} + ${monthNaming} → ${r.status}`,
      )
    }
  }
  const m7 = await put({
    ...BODY,
    monthBasis: 'card',
    monthBasisCardId: null,
    monthNaming: 'auto',
  })
  ok(
    m7.status === 200 && month(m7.json) === 'card//auto',
    `null clears the card, also under the card basis (${m7.status}, ${month(m7.json)})`,
  )
  ok(
    (await put({ ...BODY, monthBasis: 'card', monthBasisCardId: b1, monthNaming: 'end' }))
      .status === 200,
    'basis: back to card / b1 / end',
  )
  // refused values
  for (const [k, bads] of [
    ['monthBasis', ['salary', '', null, 1]],
    ['monthNaming', ['middle', '', null, 15]],
    ['monthBasisCardId', ['', 12, true]],
  ]) {
    const got = []
    for (const bad of bads) {
      const r = await put({ ...BODY, [k]: bad })
      got.push(r.status === 400 && typeof r.json?.error === 'string' ? 400 : `${r.status}!`)
    }
    ok(
      got.every((x) => x === 400),
      `${k}: ${bads.map((b) => JSON.stringify(b)).join(', ')} → ${got.join(', ')} with a message`,
    )
  }
  const EN = { 'accept-language': 'en' }
  const LINK = 'A linked item could not be found.'
  const gone = await U('PUT', '/api/settings', { ...BODY, monthBasisCardId: 'no-such-card' }, EN)
  ok(
    gone.status === 400 && gone.json?.error === LINK,
    `a card id that does not exist → ${gone.status} "${gone.json?.error}"`,
  )
  const vCard = await V('POST', '/api/cards', { ...MCARD, name: 'RC1 V card' })
  ok(vCard.status === 201, `V makes a card → ${vCard.status}`)
  const others = await U('PUT', '/api/settings', { ...BODY, monthBasisCardId: vCard.json.id }, EN)
  ok(
    others.status === 400 && others.json?.error === LINK,
    `another user's card id → ${others.status} "${others.json?.error}"`,
  )
  const pBadM = await tool(kChat, 'propose_changes', {
    changes: [{ resource: 'settings', action: 'update', data: { ...BODY, monthBasis: 'salary' } }],
  })
  const pBadM2 = await apply([
    { resource: 'settings', action: 'update', data: { ...BODY, monthBasisCardId: vCard.json.id } },
  ])
  ok(
    pBadM.failed && pBadM2.failed,
    "propose_changes refuses an unknown basis, and another user's card is not applied",
  )
  ok((await monthNow()) === `card/${b1}/end`, 'the refused bodies left the row as it was')

  // a card that is not the basis card goes without touching the settings
  const del2 = await U('DELETE', `/api/cards/${b2}`)
  const set2d = await lastSet()
  const logs2 = (await U('GET', `/api/changes/${set2d.id}`)).json.changes
  ok(
    del2.status === 204 &&
      (await monthNow()) === `card/${b1}/end` &&
      logs2.length === 1 &&
      logs2[0].tableName === 'card',
    `deleting another card → ${del2.status}, the settings stay and the set holds the card alone`,
  )
  // a card's insert is not reverted while it is the basis card
  const b3 = (await U('POST', '/api/cards', { ...MCARD, name: 'RC1 basis card 3', usageFrom: 18 }))
    .json.id
  const insSet = await lastSet()
  ok(
    (await put({ ...BODY, monthBasisCardId: b3 })).status === 200,
    'basis: the new card b3 is the basis card',
  )
  const rvIns = await U('POST', `/api/changes/${insSet.id}/revert`)
  ok(
    rvIns.status === 409 &&
      (await state()).cards.some((c) => c.id === b3) &&
      (await monthNow()) === `card/${b3}/end`,
    `reverting the insert of the basis card → ${rvIns.status}, the card and the basis stay`,
  )
  // deleting the basis card: not refused, the basis goes back to calendar in the same change set
  const delB = await U('DELETE', `/api/cards/${b3}`)
  ok(
    delB.status === 204 &&
      (await monthNow()) === 'calendar//end' &&
      !(await state()).cards.some((c) => c.id === b3),
    `deleting the basis card → ${delB.status}, the settings are ${await monthNow()}`,
  )
  const delSet = await lastSet()
  const delLogs = (await U('GET', `/api/changes/${delSet.id}`)).json.changes
  const sLog = delLogs.find((c) => c.tableName === 'settings')
  ok(
    delLogs.length === 2 &&
      delLogs.some((c) => c.tableName === 'card' && c.op === 'delete') &&
      sLog?.op === 'update' &&
      sLog.before.monthBasis === 'card' &&
      sLog.before.monthBasisCardId === b3 &&
      sLog.after.monthBasis === 'calendar' &&
      sLog.after.monthBasisCardId === null,
    'the change set of the delete holds the card and the settings row, before and after',
  )
  const rvDel = await U('POST', `/api/changes/${delSet.id}/revert`)
  ok(
    rvDel.status === 200 &&
      (await state()).cards.some((c) => c.id === b3) &&
      (await monthNow()) === `card/${b3}/end`,
    `reverting the delete → ${rvDel.status}: the card is back and the basis is card / b3 again`,
  )
  // review 2 F-3 (a), A-26: the revert of a basis card's delete is not refused because the settings row changed afterwards
  // (the daily rate refresh changes it too). The card comes back; the basis comes back with it only while the month
  // keys are still what the delete left them, and the later change of the row stays.
  const b4 = (await U('POST', '/api/cards', { ...MCARD, name: 'RC1 basis card 4', usageFrom: 7 }))
    .json.id
  ok(
    (await put({ ...BODY, monthBasisCardId: b4 })).status === 200 &&
      (await monthNow()) === `card/${b4}/end`,
    'basis: the card b4',
  )
  ok(
    (await U('DELETE', `/api/cards/${b4}`)).status === 204 &&
      (await monthNow()) === 'calendar//end',
    'the basis card b4 is deleted: the calendar month',
  )
  const del4 = await lastSet()
  const later = await put({ ...BODY, netPay: BODY.netPay + 1000, fxRate: 1234.5 })
  ok(
    later.status === 200 && month(later.json) === 'calendar//end',
    'then the settings row changes (net pay, rate), the month keys left alone',
  )
  const rv4 = await U('POST', `/api/changes/${del4.id}/revert`)
  const s4 = (await state()).settings
  ok(
    rv4.status === 200 &&
      (await state()).cards.some((c) => c.id === b4) &&
      month(s4) === `card/${b4}/end` &&
      s4.netPay === BODY.netPay + 1000 &&
      s4.fxRate === 1234.5,
    `reverting the delete after that change → ${rv4.status}: the card is back, the basis is card / b4 again (${month(s4).replace(b4, 'b4')}) and the later net pay and rate stay (${s4.netPay}, ${s4.fxRate})`,
  )
  ok(
    (await U('DELETE', `/api/cards/${b4}`)).status === 204 &&
      (await monthNow()) === 'calendar//end',
    'the basis card b4 is deleted once more',
  )
  const del4b = await lastSet()
  ok(
    (await put({ ...BODY, monthBasis: 'card', monthBasisCardId: b3 })).status === 200 &&
      (await monthNow()) === `card/${b3}/end`,
    'then another card (b3) is made the basis card',
  )
  const rv4b = await U('POST', `/api/changes/${del4b.id}/revert`)
  ok(
    rv4b.status === 200 &&
      (await state()).cards.some((c) => c.id === b4) &&
      (await monthNow()) === `card/${b3}/end` &&
      (await state()).settings.netPay === BODY.netPay,
    `reverting the delete after the month keys changed → ${rv4b.status}: the card is back and the basis stays as it is now (${(await monthNow()).replace(b3, 'b3')})`,
  )
  // review 2 F-3 (b), not changed: a revert that would write a settings row naming a card that is gone is refused by
  // the foreign key, as a save of such an id is (spec 018 S-12 "없는 카드 id는 거부")
  const b5 = (await U('POST', '/api/cards', { ...MCARD, name: 'RC1 basis card 5', usageFrom: 9 }))
    .json.id
  ok(
    (await put({ ...BODY, monthBasisCardId: b5 })).status === 200 &&
      (await put({ ...BODY, monthBasisCardId: b4 })).status === 200,
    'basis: the card b5, then the card b4',
  )
  const swap = await lastSet()
  ok(
    (await U('DELETE', `/api/cards/${b5}`)).status === 204 &&
      (await monthNow()) === `card/${b4}/end`,
    'the card b5 (no basis card any more) is deleted',
  )
  const rvSwap = await U('POST', `/api/changes/${swap.id}/revert`, undefined, EN)
  ok(
    rvSwap.status === 400 && rvSwap.json?.error === LINK && (await monthNow()) === `card/${b4}/end`,
    `reverting the change b5 → b4 after b5 was deleted → ${rvSwap.status} "${rvSwap.json?.error}", the row stays`,
  )
  ok(
    (await put({ ...BODY, monthBasisCardId: b3 })).status === 200 &&
      (await U('DELETE', `/api/cards/${b4}`)).status === 204 &&
      (await monthNow()) === `card/${b3}/end`,
    'basis: back to card / b3 / end, the card b4 removed',
  )
  // a card kept under another basis is only let go: the basis stays
  ok(
    (await put({ ...BODY, monthBasis: 'pay' })).status === 200 &&
      (await monthNow()) === `pay/${b3}/end`,
    'basis: pay, the card b3 kept',
  )
  const delP = await U('DELETE', `/api/cards/${b3}`)
  ok(
    delP.status === 204 && (await monthNow()) === 'pay//end',
    `deleting a card kept under the pay basis → ${delP.status}, the settings are ${await monthNow()}`,
  )
  // a proposal that deletes the basis card does the same (and one that sets the keys)
  const pSetM = await apply([
    {
      resource: 'settings',
      action: 'update',
      data: { ...BODY, monthBasis: 'card', monthBasisCardId: b1, monthNaming: 'auto' },
    },
  ])
  ok(
    !pSetM.failed && (await monthNow()) === `card/${b1}/auto`,
    `propose_changes sets the three keys, applied: ${(await monthNow()).replace(b1, 'b1')}`,
  )
  const pDelM = await apply([{ resource: 'cards', action: 'delete', id: b1 }])
  ok(
    !pDelM.failed &&
      (await monthNow()) === 'calendar//auto' &&
      !(await state()).cards.some((c) => c.id === b1),
    `propose_changes deletes the basis card, applied: the settings are ${await monthNow()}`,
  )
  Object.assign(S, { emailV, vid, V, EN, LINK, vCard })
}
