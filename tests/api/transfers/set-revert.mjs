import { ok } from '../lib/check.mjs'
import { ACC, NOW, U } from './context.mjs'

export async function setRevert(S) {
  const { a3, ph, PH, state, a2, vAcc, T } = S
  // S-15: a new target with its phase amount, one set; `$new:0` names the target
  const b1 = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'targets',
        action: 'create',
        data: { name: 'RC2 send', kind: 'fixed', accountId: a3 },
      },
      {
        resource: 'phases',
        action: 'update',
        id: ph.json.id,
        data: { ...PH, amounts: { '$new:0': 250_000 } },
      },
    ],
  })
  const bs6 = await state()
  const sent = bs6.targets.find((x) => x.name === 'RC2 send')
  ok(
    b1.status === 200 &&
      !!sent &&
      bs6.phases.find((p) => p.id === ph.json.id)?.amounts?.[sent.id] === 250_000,
    `batch: a target and its phase amount → ${b1.status} ${b1.json?.error ?? ''}`,
  )
  const bset6 = (await U('GET', '/api/changes?limit=1')).json
  const bss6 = (Array.isArray(bset6) ? bset6 : (bset6?.sets ?? bset6?.items ?? []))[0]
  ok(
    bss6?.changes?.some((c) => c.tableName === 'allocation_target' && c.op === 'insert') &&
      bss6?.changes?.some((c) => c.tableName === 'phase_amount'),
    'both are in one change set',
  )
  // S-16: that target becomes a regular transfer from a2 (delete + create in one set), and one revert brings it back
  const b2 = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'transfers',
        action: 'create',
        data: {
          name: 'RC2 send',
          fromAccountId: a2,
          toAccountId: a3,
          amount: 250_000,
          day: 26,
          fromYm: NOW,
          stopYm: null,
        },
      },
      { resource: 'targets', action: 'delete', id: sent.id },
    ],
  })
  const bs7 = await state()
  ok(
    b2.status === 200 &&
      !bs7.targets.some((x) => x.id === sent.id) &&
      bs7.transfers.some((x) => x.name === 'RC2 send' && x.fromAccountId === a2),
    `batch: the target is gone, the transfer is there → ${b2.status} ${b2.json?.error ?? ''}`,
  )
  const bset7 = (await U('GET', '/api/changes?limit=1')).json
  const bss7 = (Array.isArray(bset7) ? bset7 : (bset7?.sets ?? bset7?.items ?? []))[0]
  const brv7 = await U('POST', `/api/changes/${bss7.id}/revert`)
  const bs8 = await state()
  ok(
    brv7.status === 200 &&
      bs8.targets.some((x) => x.id === sent.id) &&
      !bs8.transfers.some((x) => x.name === 'RC2 send') &&
      bs8.phases.find((p) => p.id === ph.json.id)?.amounts?.[sent.id] === 250_000,
    `one revert: the target and its phase amount are back, the transfer gone → ${brv7.status} ${brv7.json?.error ?? ''}`,
  )
  // all or none: a list whose second change is refused changes nothing
  const bn8 = bs8.transfers.length
  const b3 = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'transfers',
        action: 'create',
        data: {
          name: 'RC2 half',
          fromAccountId: a2,
          toAccountId: a3,
          amount: 1,
          day: 1,
          fromYm: NOW,
        },
      },
      {
        resource: 'transfers',
        action: 'create',
        data: {
          name: 'RC2 half 2',
          fromAccountId: a2,
          toAccountId: a2,
          amount: 1,
          day: 1,
          fromYm: NOW,
        },
      },
    ],
  })
  ok(
    b3.status === 400 && b3.json?.index === 1 && (await state()).transfers.length === bn8,
    `a refused second change rolls the first back → ${b3.status} ${JSON.stringify(b3.json)}`,
  )
  for (const [what, ops] of [
    [
      'a reference to a later change',
      [
        { resource: 'targets', action: 'update', id: '$new:1', data: { name: 'x', kind: 'fixed' } },
        { resource: 'targets', action: 'create', data: { name: 'x', kind: 'fixed' } },
      ],
    ],
    [
      'a resource it does not take',
      [{ resource: 'accounts', action: 'create', data: ACC('RC2 no') }],
    ],
    [
      "another user's account",
      [
        {
          resource: 'transfers',
          action: 'create',
          data: {
            name: 'RC2 v',
            fromAccountId: a2,
            toAccountId: vAcc,
            amount: 1,
            day: 1,
            fromYm: NOW,
          },
        },
      ],
    ],
    ['no change', []],
  ]) {
    const r = await U('POST', '/api/batch', { ops })
    ok(r.status === 400, `batch refuses ${what} → ${r.status} ${r.json?.error ?? ''}`)
  }

  // ── W-17 (spec 019 S-24): a regular transfer's icon, by S-19's rule ──
  const xi = await U('POST', '/api/transfers', { ...T, name: 'RC2 icon move' })
  ok(
    xi.status === 201 && xi.json.icon === null,
    `a new transfer has no icon → ${xi.status} ${JSON.stringify(xi.json?.icon)}`,
  )
  const xiS = await U('PUT', `/api/transfers/${xi.json.id}`, {
    ...T,
    name: 'RC2 icon move',
    icon: 'plane',
  })
  ok(
    xiS.status === 200 && xiS.json.icon === 'plane',
    `an icon saved → ${xiS.status} ${JSON.stringify(xiS.json?.icon)}`,
  )
  ok(
    (await state()).transfers.find((x) => x.id === xi.json.id)?.icon === 'plane',
    '/api/state has it',
  )
  const xiOld = await U('PUT', `/api/transfers/${xi.json.id}`, {
    ...T,
    name: 'RC2 icon move',
    amount: 9_000,
  })
  ok(
    xiOld.status === 200 && xiOld.json.icon === 'plane' && xiOld.json.amount === 9_000,
    `a body without icon (the shape before rc.2) keeps it → ${JSON.stringify(xiOld.json?.icon)}`,
  )
  ok(
    (
      await U('PUT', `/api/transfers/${xi.json.id}`, {
        ...T,
        name: 'RC2 icon move',
        icon: 'not-a-kit-icon',
      })
    ).json?.icon === 'not-a-kit-icon',
    'a name outside the kit is kept (S-22)',
  )
  for (const [what, icon] of [
    ['empty', ''],
    ['41 characters', 'x'.repeat(41)],
  ]) {
    const r = await U('PUT', `/api/transfers/${xi.json.id}`, { ...T, name: 'RC2 icon move', icon })
    ok(r.status === 400, `a transfer icon ${what} refused (S-22's one limit) → ${r.status}`)
  }
  ok(
    (await U('PUT', `/api/transfers/${xi.json.id}`, { ...T, name: 'RC2 icon move', icon: null }))
      .json?.icon === null,
    'icon null clears it',
  )
  // W-17's also-send choices (spec 019 S-23) went with W-18 (S-26): tests/api/w18.mjs checks that the keys are still taken
}
