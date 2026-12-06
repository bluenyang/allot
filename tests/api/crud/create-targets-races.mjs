import { writeFileSync } from 'node:fs'

import { ok } from '../lib/check.mjs'
import { STATE, restores, cookie, api, MARK, sub } from './context.mjs'

export async function createTargetsRaces(S) {
  const { before, ids, ac, cd, buf, lumpCard, tAccount } = S
  // the two kinds that existed once per user (S-9), once per account since rc2-15b
  for (const kind of ['saving', 'invest']) {
    const had = before.json.targets.find((x) => x.kind === kind)
    let mine = null
    if (!had) {
      const c = await api('POST', '/api/targets', {
        name: `${MARK}-${kind}`,
        kind,
        accountId: ids.acc2,
      })
      ok(
        c.status === 201 && c.json?.accountId === ids.acc2,
        `first '${kind}' target with a linked account → ${c.status} ${c.json?.accountId === ids.acc2 ? '(linked)' : ''}`,
      )
      if (c.status === 201) mine = c.json.id
    }
    // spec 019 rc2-15b (S-25): a second one is taken (one per account) — was refused (400) up to W-20
    const dup = await api('POST', '/api/targets', {
      name: `${MARK}-${kind}2`,
      kind,
      accountId: ids.acc2,
    })
    ok(dup.status === 201, `a second '${kind}' target → ${dup.status} (want 201)`)
    if (dup.status === 201)
      ok(
        (await api('DELETE', `/api/targets/${dup.json.id}`)).status === 204,
        `DELETE the second '${kind}' target`,
      )
    if (mine)
      ok(
        (await api('DELETE', `/api/targets/${mine}`)).status === 204,
        `DELETE the '${kind}' target`,
      )
  }
  // Delete rules (S-9, S-13): a card or an account a buffer use pays through cannot go; otherwise a card's
  // spendings lose the card, an account takes its balance records with it and leaves its card and target unlinked.
  {
    const tAcc = await api('POST', '/api/accounts', {
      ...ac,
      name: `${MARK}-del`,
      buffer: 500_000,
    })
    const tCard = await api('POST', '/api/cards', {
      ...cd,
      name: `${MARK}-delc`,
      accountId: tAcc.json?.id,
    })
    const tBal = await api('POST', '/api/balances', {
      accountId: tAcc.json?.id,
      date: '2090-01-01',
      amount: 10,
      note: MARK,
    })
    const tTgt = await api('POST', '/api/targets', {
      name: `${MARK}-delt`,
      kind: 'fixed',
      accountId: tAcc.json?.id,
    })
    const tBuf = await api('POST', '/api/spendings', buf(`${MARK}-delb`, tCard.json?.id))
    const tLump = await api('POST', '/api/spendings', {
      ...lumpCard,
      name: `${MARK}-dell`,
      cardId: tCard.json?.id,
    })
    ok(
      [tAcc, tCard, tBal, tTgt, tBuf, tLump].every((r) => r.status === 201),
      `delete-rule rows made (${[tAcc, tCard, tBal, tTgt, tBuf, tLump].map((r) => r.status).join(',')})`,
    )
    const dCard = await api('DELETE', `/api/cards/${tCard.json.id}`)
    ok(
      dCard.status === 400,
      `DELETE a card a buffer use pays through → ${dCard.status} (want 400) ${dCard.json?.error ?? ''}`,
    )
    const dAcc = await api('DELETE', `/api/accounts/${tAcc.json.id}`)
    ok(
      dAcc.status === 400,
      `DELETE the account that buffer use pays from → ${dAcc.status} (want 400) ${dAcc.json?.error ?? ''}`,
    )
    ok(
      (await api('DELETE', `/api/spendings/${tBuf.json.id}`)).status === 204,
      'DELETE that buffer use',
    )
    ok((await api('DELETE', `/api/cards/${tCard.json.id}`)).status === 204, 'then the card can go')
    const s1Inner = (await api('GET', '/api/state')).json
    const l1Inner = s1Inner.spendings.find((x) => x.id === tLump.json.id)
    ok(
      l1Inner &&
        l1Inner.cardId === null &&
        l1Inner.rounds.length === 1 &&
        l1Inner.rounds[0].date === '2090-02-20',
      `the card's lump sum keeps its round and has no card (${l1Inner?.cardId})`,
    )
    ok(
      (await api('DELETE', `/api/accounts/${tAcc.json.id}`)).status === 204,
      'then the account can go',
    )
    const s2 = (await api('GET', '/api/state')).json
    ok(!s2.balances.some((b) => b.id === tBal.json.id), "the account's balance record went with it")
    ok(
      s2.targets.find((x) => x.id === tTgt.json.id)?.accountId === null,
      'the target linked to it is unlinked',
    )
    ok(
      (await api('DELETE', `/api/spendings/${tLump.json.id}`)).status === 204 &&
        (await api('DELETE', `/api/targets/${tTgt.json.id}`)).status === 204,
      'delete-rule rows removed',
    )
  }

  // Target rules (spec 003 S-1). The seeded data must have one of each non-fixed kind;
  // if it does not, the rule checks below cannot run, and that is a failure, not a skip.
  const byKind = (k) => before.json.targets.find((t) => t.kind === k)
  const living = byKind('living'),
    subsT = byKind('subscriptions'),
    rem = byKind('remainder')
  ok(
    !!living && !!subsT && !!rem,
    'seed has one living, one subscriptions and one remainder target (needed for the rule checks)',
  )
  for (const k of ['living', 'subscriptions', 'remainder']) {
    const dup = await api('POST', '/api/targets', {
      name: `${MARK}-dup`,
      kind: k,
      accountId: tAccount,
    })
    ok(
      dup.status === 400,
      `second '${k}' target → ${dup.status} (want 400) ${dup.json?.error ?? ''}`,
    )
  }
  // The remainder target may be deleted and may change kind since spec 010 W-6: tests/api/remainder.mjs checks that.
  // spec 019 S-26 since W-18 (A-122): a living target may be 고정, so it takes a phase amount (taking more is no refusal)
  const amtOnLiving = await api('PUT', `/api/phases/${ids.phase}`, {
    label: 'V',
    name: `${MARK}-2`,
    from: '2090-01',
    to: '2090-12',
    amounts: { [living?.id]: 1 },
  })
  const livingBack = (await api('GET', '/api/state')).json.phases.find((p) => p.id === ids.phase)
    ?.amounts?.[living?.id]
  ok(
    amtOnLiving.status === 200 && livingBack === 1,
    `phase amount on a living target → ${amtOnLiving.status} (want 200), read back ${livingBack}`,
  )
  // The remainder target takes no phase amount (spec 013 S-3, spec 019 S-25): refused, and nothing of the phase changes.
  const phaseBefore = (await api('GET', '/api/state')).json.phases.find(
    (p) => p.id === ids.phase,
  )?.amounts
  const amtOnRem = await api('PUT', `/api/phases/${ids.phase}`, {
    label: 'V',
    name: `${MARK}-2`,
    from: '2090-01',
    to: '2090-12',
    amounts: { [rem?.id]: 1 },
  })
  const phaseAfter = (await api('GET', '/api/state')).json.phases.find(
    (p) => p.id === ids.phase,
  )?.amounts
  ok(
    amtOnRem.status === 400 &&
      JSON.stringify(phaseAfter) === JSON.stringify(phaseBefore) &&
      !(rem?.id in (phaseAfter ?? {})),
    `phase amount on the remainder target → ${amtOnRem.status} (want 400), nothing saved (${JSON.stringify(phaseBefore)} → ${JSON.stringify(phaseAfter)})`,
  )

  // Race (review #2): a phase write giving target X an amount, against X changing kind to one that takes none — since
  // W-18 (A-122) only the remainder target takes no amount. Free the 'remainder' kind for the test by making that target
  // fixed for a moment, race 15 times with X between fixed and remainder, then check no amount sits on the remainder
  // target (or on no target) and the fixed target's amount is there.
  if (rem) {
    const { id: remId, ...remBody } = rem
    const remBack = {
      ...remBody,
      kind: 'remainder',
      amountMode: 'remainder',
      note: remBody.note ?? '',
    }
    restores.push(['remainder target', () => api('PUT', `/api/targets/${remId}`, remBack)])
    const freed = await api('PUT', `/api/targets/${remId}`, {
      ...remBody,
      kind: 'fixed',
      amountMode: 'amount',
      note: remBody.note ?? '',
    })
    ok(
      freed.status === 200 && freed.json?.kind === 'fixed',
      `free the remainder kind for the race test → ${freed.status} ${freed.json?.kind}`,
    )
    const x = await api('POST', '/api/targets', {
      name: `${MARK}-race`,
      kind: 'fixed',
      accountId: tAccount,
    })
    // Deterministic first: while X is fixed, a phase write with an amount for X succeeds.
    const seq = await api('PUT', `/api/phases/${ids.phase}`, {
      label: 'V',
      name: `${MARK}-2`,
      from: '2090-01',
      to: '2090-12',
      amounts: { [ids.target]: 12_345, [x.json.id]: 1 },
    })
    ok(
      seq.status === 200 && seq.json?.amounts?.[x.json.id] === 1,
      `race: sequential phase write with an amount for fixed X → ${seq.status}`,
    )
    const phaseCodes = [],
      targetCodes = []
    for (let i = 0; i < 15; i++) {
      const [p, tg] = await Promise.all([
        api('PUT', `/api/phases/${ids.phase}`, {
          label: 'V',
          name: `${MARK}-2`,
          from: '2090-01',
          to: '2090-12',
          amounts: { [ids.target]: 12_345, [x.json.id]: 1 + i },
        }),
        api('PUT', `/api/targets/${x.json.id}`, {
          name: `${MARK}-race`,
          kind: i % 2 ? 'fixed' : 'remainder',
        }),
      ])
      phaseCodes.push(p.status)
      targetCodes.push(tg.status)
    }
    // The writes must really happen: every kind change succeeds; a phase write either succeeds or is refused
    // because X is the remainder target at that moment (400) — never a server error. Which one wins depends on
    // scheduling, so success is proven by the sequential write above, not required here.
    ok(
      targetCodes.every((c) => c === 200),
      `race: all target kind changes → 200 (${targetCodes.join(',')})`,
    )
    ok(
      phaseCodes.every((c) => c === 200 || c === 400),
      `race: phase writes → 200 or 400 only (${phaseCodes.join(',')})`,
    )
    const st = (await api('GET', '/api/state')).json
    ok(
      st.targets.find((t) => t.id === x.json.id)?.kind === 'remainder',
      'race: X ends as the remainder target (the last kind change)',
    )
    const amountIds = new Set(st.targets.filter((t) => t.kind !== 'remainder').map((t) => t.id))
    const stray = st.phases.flatMap((p) =>
      Object.keys(p.amounts).filter((tid) => !amountIds.has(tid)),
    )
    ok(
      stray.length === 0,
      `after 15 concurrent phase/target writes no amount sits on the remainder target or on no target (${stray.length})`,
    )
    const fixedKept = st.phases.find((p) => p.id === ids.phase)?.amounts?.[ids.target]
    ok(fixedKept === 12_345, `after the race the fixed target keeps its amount (${fixedKept})`)
    const delX = await api('DELETE', `/api/targets/${x.json.id}`)
    const back = await api('PUT', `/api/targets/${remId}`, remBack)
    ok(
      delX.status === 204 && back.status === 200 && back.json.kind === 'remainder',
      `race test cleaned up → ${delX.status}, ${back.status} ${back.json?.kind}`,
    )
    // the phase must keep only the marker target's amount for verify
    await api('PUT', `/api/phases/${ids.phase}`, {
      label: 'V',
      name: `${MARK}-2`,
      from: '2090-01',
      to: '2090-12',
      amounts: { [ids.target]: 12_345 },
    })
  }

  const overlap = await api('POST', '/api/phases', {
    label: 'V',
    name: 'overlap',
    from: '2090-06',
    to: null,
    amounts: {},
  })
  ok(
    overlap.status === 400,
    `POST overlapping phase → ${overlap.status} (want 400) ${overlap.json?.error ?? ''}`,
  )
  const badRef = await api('POST', '/api/plan-changes', {
    subId: 'no-such-sub',
    effective: null,
    to: { amount: 1 },
    note: '',
  })
  ok(
    badRef.status === 400,
    `POST plan change for missing subscription → ${badRef.status} (want 400)`,
  )
  const bad = await api('POST', '/api/subscriptions', { ...sub, name: '' })
  ok(bad.status === 400, `POST subscription without name → ${bad.status} (want 400)`)
  const badDate = await api('POST', '/api/subscriptions', { ...sub, nextDate: '2031-02-30' })
  ok(badDate.status === 400, `POST subscription with 2031-02-30 → ${badDate.status} (want 400)`)
  const overflow = await api('POST', '/api/debts', {
    name: MARK,
    principal: 2_147_483_648,
    rate: '',
    method: '',
    plan: '',
  })
  ok(overflow.status === 400, `POST debt with principal 2^31 → ${overflow.status} (want 400)`)
  const bigLiving = await api('PUT', '/api/living', {
    ...before.json.living,
    food: 2_147_483_648,
  })
  ok(bigLiving.status === 400, `PUT living with food 2^31 → ${bigLiving.status} (want 400)`)
  // Two overlapping phases at the same time: exactly one may win.
  const race = await Promise.all(
    [1, 2].map((i) =>
      api('POST', '/api/phases', {
        label: 'R',
        name: `${MARK}-race${i}`,
        from: '2095-01',
        to: '2095-12',
        amounts: {},
      }),
    ),
  )
  const won = race.filter((r) => r.status === 201)
  ok(
    won.length === 1 && race.some((r) => r.status === 400),
    `concurrent overlapping phases → ${race.map((r) => r.status).join(',')} (want one 201, one 400)`,
  )
  ids.racePhase = won[0]?.json?.id ?? null

  writeFileSync(STATE, JSON.stringify({ ids, cookie }, null, 2))
}
