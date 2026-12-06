import { ok } from '../lib/check.mjs'
import { BODY, ACC, NOW, LATER, U } from './context.mjs'

export async function deleteIcons(S) {
  const { a2, state, a1, T, a3 } = S

  // ── delete ──
  // a2 has two transfers (in from a1, out to a3); a1 is the pay account
  const delA2 = await U('DELETE', `/api/accounts/${a2}`)
  const st1 = await state()
  ok(
    delA2.status === 204 &&
      !st1.transfers.some((x) => x.fromAccountId === a2 || x.toAccountId === a2) &&
      st1.transfers.length === 0,
    `deleting a2 deletes both its transfers → ${delA2.status} (${st1.transfers.length} left)`,
  )
  const delA1 = await U('DELETE', `/api/accounts/${a1}`)
  const st2 = await state()
  ok(
    delA1.status === 204 && st2.settings.payAccountId === null,
    `deleting the pay account puts it back to none → ${delA1.status} (${st2.settings.payAccountId})`,
  )
  const sets = (await U('GET', '/api/changes?limit=5')).json
  const list = Array.isArray(sets) ? sets : (sets?.sets ?? sets?.items ?? [])
  const setA1 = list.find((s) =>
    s.changes?.some(
      (c) => c.tableName === 'bank_account' && c.op === 'delete' && c.rowKey.id === a1,
    ),
  )
  const setA2 = list.find((s) =>
    s.changes?.some(
      (c) => c.tableName === 'bank_account' && c.op === 'delete' && c.rowKey.id === a2,
    ),
  )
  ok(
    !!setA1 &&
      setA1.changes.some((c) => c.tableName === 'settings') &&
      !!setA2 &&
      setA2.changes.filter((c) => c.tableName === 'account_transfer' && c.op === 'delete')
        .length === 2,
    "the settings change and the two transfers are in their account delete's change set",
  )
  // the daily rate refresh may write the settings row in between: change another column, then revert the pay account's delete
  ok(
    (await U('PUT', '/api/settings', { ...BODY, fxRate: 1500 })).status === 200,
    'another settings column changes after the delete',
  )
  const rv1 = await U('POST', `/api/changes/${setA1.id}/revert`)
  const st3 = await state()
  ok(
    rv1.status === 200 &&
      st3.accounts.some((a) => a.id === a1) &&
      st3.settings.payAccountId === a1 &&
      st3.settings.fxRate === 1500,
    `reverting the pay account's delete brings it back as the pay account → ${rv1.status} (${st3.settings.payAccountId}, rate ${st3.settings.fxRate})`,
  )
  const rv2 = await U('POST', `/api/changes/${setA2.id}/revert`)
  const st4 = await state()
  ok(
    rv2.status === 200 && st4.accounts.some((a) => a.id === a2) && st4.transfers.length === 2,
    `reverting a2's delete brings back its two transfers → ${rv2.status} (${st4.transfers.length})`,
  )

  // reverting an account's delete after the other account of one of its transfers was deleted too (review rc2-r2 F-2):
  // not refused; the account comes back, that transfer does not, and the revert's set logs it as not brought back
  const g1 = (await U('POST', '/api/accounts', ACC('RC2 from'))).json.id
  const g2 = (await U('POST', '/api/accounts', ACC('RC2 to'))).json.id
  const gt = await U('POST', '/api/transfers', {
    ...T,
    name: 'RC2 orphan',
    fromAccountId: g1,
    toAccountId: g2,
  })
  ok(gt.status === 201, `a transfer g1 → g2 → ${gt.status}`)
  ok((await U('DELETE', `/api/accounts/${g1}`)).status === 204, 'g1 deleted (its transfer with it)')
  const lastSet = async () => {
    const j = (await U('GET', '/api/changes?limit=1')).json
    return (Array.isArray(j) ? j : (j?.sets ?? j?.items ?? []))[0]
  }
  const setG1 = await lastSet()
  ok(
    setG1?.changes?.some(
      (c) => c.tableName === 'account_transfer' && c.op === 'delete' && c.rowKey.id === gt.json.id,
    ),
    "the transfer is in g1's delete set",
  )
  ok((await U('DELETE', `/api/accounts/${g2}`)).status === 204, 'then g2 deleted')
  const rvG1 = await U('POST', `/api/changes/${setG1.id}/revert`)
  const st6 = await state()
  const rvSet = await lastSet()
  ok(
    rvG1.status === 200 &&
      st6.accounts.some((a) => a.id === g1) &&
      !st6.accounts.some((a) => a.id === g2) &&
      !st6.transfers.some((x) => x.id === gt.json.id),
    `reverting g1's delete is not refused: g1 is back, the transfer to the gone g2 is not → ${rvG1.status} ${rvG1.json?.error ?? ''}`,
  )
  ok(
    rvSet?.changes?.some(
      (c) => c.tableName === 'bank_account' && c.op === 'insert' && c.rowKey.id === g1,
    ) &&
      rvSet.changes.some(
        (c) =>
          c.tableName === 'account_transfer' &&
          c.op === 'delete' &&
          c.rowKey.id === gt.json.id &&
          c.after === null,
      ),
    `the revert's set logs g1 back and the transfer as not brought back (${JSON.stringify(rvSet?.changes?.map((c) => [c.tableName, c.op]))})`,
  )
  ok((await U('DELETE', `/api/accounts/${g1}`)).status === 204, 'g1 deleted again (clean up)')

  // reverting an account's insert after a transfer and the pay account named it (A-2, A-3)
  const n1 = await U('POST', '/api/accounts', ACC('RC2 new'))
  const setNew = (await U('GET', '/api/changes?limit=1')).json
  const newSet = (Array.isArray(setNew) ? setNew : (setNew?.sets ?? setNew?.items ?? []))[0]
  ok(
    n1.status === 201 &&
      newSet?.changes?.some(
        (c) => c.tableName === 'bank_account' && c.op === 'insert' && c.rowKey.id === n1.json.id,
      ),
    'a new account and its change set',
  )
  ok(
    (
      await U('POST', '/api/transfers', {
        ...T,
        name: 'RC2 to new',
        fromAccountId: a3,
        toAccountId: n1.json.id,
      })
    ).status === 201,
    'a transfer to it',
  )
  ok(
    (await U('PUT', '/api/settings', { ...BODY, payAccountId: n1.json.id })).status === 200,
    'it becomes the pay account',
  )
  const rvNew = await U('POST', `/api/changes/${newSet.id}/revert`)
  const st5 = await state()
  ok(
    rvNew.status === 200 &&
      !st5.accounts.some((a) => a.id === n1.json.id) &&
      !st5.transfers.some((x) => x.toAccountId === n1.json.id) &&
      st5.settings.payAccountId === null,
    `reverting its insert is not refused: the transfer goes and the pay account is none → ${rvNew.status} ${rvNew.json?.error ?? ''}`,
  )

  // ── W-11, W-13 (spec 019 S-15, S-16, S-19, S-22): icons, the amount mode, a list of changes as one set ──
  const ic = await U('POST', '/api/accounts', { ...ACC('RC2 icon'), icon: 'piggy' })
  ok(
    ic.status === 201 && ic.json.icon === 'piggy',
    `an account with an icon → ${ic.status} ${ic.json?.icon}`,
  )
  const icOld = await U('PUT', `/api/accounts/${ic.json.id}`, ACC('RC2 icon'))
  ok(
    icOld.status === 200 && icOld.json.icon === 'piggy',
    `a body without icon (the shape before rc.2) keeps it → ${icOld.json?.icon}`,
  )
  ok(
    (await U('PUT', `/api/accounts/${ic.json.id}`, { ...ACC('RC2 icon'), icon: 'not-a-kit-icon' }))
      .json?.icon === 'not-a-kit-icon',
    'a name outside the kit is kept (S-22)',
  )
  for (const [what, icon] of [
    ['empty', ''],
    ['41 characters', 'x'.repeat(41)],
  ]) {
    const r = await U('PUT', `/api/accounts/${ic.json.id}`, { ...ACC('RC2 icon'), icon })
    ok(r.status === 400, `icon ${what} refused (S-22) → ${r.status}`)
  }
  ok(
    (await U('PUT', `/api/accounts/${ic.json.id}`, { ...ACC('RC2 icon'), icon: null })).json
      ?.icon === null,
    'icon null clears it',
  )
  const tg = await U('POST', '/api/targets', {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
  })
  ok(
    tg.status === 201 && tg.json.amountMode === 'amount' && tg.json.icon === null,
    `a new target: amountMode amount, no icon (${JSON.stringify(tg.json)})`,
  )
  const tgM = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    amountMode: 'outgo',
    icon: 'k-home',
  })
  ok(
    tgM.status === 200 && tgM.json.amountMode === 'outgo' && tgM.json.icon === 'k-home',
    `amountMode outgo and an icon saved → ${JSON.stringify(tgM.json)}`,
  )
  const tgOld = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    note: '',
  })
  ok(
    tgOld.status === 200 && tgOld.json.amountMode === 'outgo' && tgOld.json.icon === 'k-home',
    `a body without them keeps both → ${JSON.stringify(tgOld.json)}`,
  )
  ok(
    (
      await U('PUT', `/api/targets/${tg.json.id}`, {
        name: 'RC2 hub target',
        kind: 'fixed',
        amountMode: 'nope',
      })
    ).status === 400,
    'an amountMode outside the two refused',
  )
  // rc2-7b (S-16): a fixed target's months — saved, kept when left out, null clears; a stop on or before the start is taken
  const rg = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    fromYm: NOW,
    stopYm: LATER,
  })
  ok(
    rg.status === 200 && rg.json.fromYm === NOW && rg.json.stopYm === LATER,
    `fromYm and stopYm saved → ${JSON.stringify(rg.json)}`,
  )
  const rgOld = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
  })
  ok(rgOld.json?.fromYm === NOW && rgOld.json?.stopYm === LATER, 'a body without them keeps both')
  ok(
    (
      await U('PUT', `/api/targets/${tg.json.id}`, {
        name: 'RC2 hub target',
        kind: 'fixed',
        accountId: a2,
        fromYm: LATER,
        stopYm: NOW,
      })
    ).status === 200,
    'a stop before the start is not refused',
  )
  const rgNull = await U('PUT', `/api/targets/${tg.json.id}`, {
    name: 'RC2 hub target',
    kind: 'fixed',
    accountId: a2,
    fromYm: null,
    stopYm: null,
  })
  ok(rgNull.json?.fromYm === null && rgNull.json?.stopYm === null, 'null clears both')
  ok(
    (
      await U('PUT', `/api/targets/${tg.json.id}`, {
        name: 'RC2 hub target',
        kind: 'fixed',
        fromYm: '2026-13',
      })
    ).status === 400,
    'a month that is not YYYY-MM refused',
  )

  // a phase covering this month, to carry a new target's amount
  const ph = await U('POST', '/api/phases', {
    label: '',
    name: 'RC2 phase',
    from: NOW,
    to: null,
    amounts: {},
  })
  ok(ph.status === 201, `a phase → ${ph.status} ${ph.json?.error ?? ''}`)
  const PH = { label: '', name: 'RC2 phase', from: NOW, to: null, note: '' }
  Object.assign(S, { ph, PH })
}
