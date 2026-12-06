import { ok } from '../lib/check.mjs'
import { BASE, restores, api, signIn, MARK, spend, sub } from './context.mjs'

export async function createAuthSpendings(S) {
  const anon = await api('GET', '/api/state')
  ok(anon.status === 401, `GET /api/state without session → ${anon.status} (want 401)`)
  for (const path of ['/api/me', '/api/health', '/api/subscriptions/x']) {
    const r = await api(path.endsWith('/x') ? 'DELETE' : 'GET', path)
    ok(r.status === 401, `${path} without session → ${r.status} (want 401)`)
  }
  // Private files must not be served by the LAN-facing dev server: each answer must be a refusal
  // or Vite's SPA fallback (the same body as '/'). Bodies are compared, never printed.
  const fallback = await (await fetch(BASE + '/')).text()
  for (const path of [
    '/.loctx/scripts/seed-data.ts',
    '/.loctx/scripts/seed-data.ts?raw',
    '/@fs/app/.loctx/scripts/seed-data.ts',
    '/tests/e2e/.auth.json',
    '/tests/api/.state.json',
    '/server/auth.ts',
    '/docker/.env.dev',
    '/AGENTS.md',
    '/drizzle/0000_init.sql',
  ]) {
    const res = await fetch(BASE + path)
    const text = await res.text()
    const refused =
      res.status === 403 || res.status === 404 || (res.status === 200 && text === fallback)
    ok(
      refused,
      `${path} not served → ${res.status}${res.status === 200 ? (text === fallback ? ' (SPA fallback)' : ' (FILE CONTENT)') : ''}`,
    )
  }
  const signup = await api('POST', '/api/auth/sign-up/email', {
    email: `v5-${Date.now()}@example.com`,
    password: 'abcdefgh12',
    name: 'x',
  })
  ok(
    signup.status >= 400 &&
      signup.status < 500 &&
      signup.json?.code === 'EMAIL_PASSWORD_SIGN_UP_DISABLED',
    `sign-up → ${signup.status} ${signup.json?.code ?? ''}`,
  )
  await signIn()
  const before = await api('GET', '/api/state')
  ok(before.status === 200, `GET /api/state with session → ${before.status}`)
  const ids = { settings: before.json.settings, living: before.json.living }

  restores.push(['settings', () => api('PUT', '/api/settings', ids.settings)])
  restores.push(['living', () => api('PUT', '/api/living', ids.living)])
  const s1 = await api('PUT', '/api/settings', { ...before.json.settings, netPay: 2_600_001 })
  ok(s1.status === 200 && s1.json.netPay === 2_600_001, `PUT /api/settings → ${s1.status}`)
  const l1 = await api('PUT', '/api/living', { ...before.json.living, food: 300_001 })
  ok(l1.status === 200 && l1.json.food === 300_001, `PUT /api/living → ${l1.status}`)

  const created = async (path, body, patch) => {
    const c = await api('POST', path, body)
    ok(c.status === 201 && typeof c.json?.id === 'string', `POST ${path} → ${c.status}`)
    if (c.status !== 201) {
      console.log('   ', JSON.stringify(c.json))
      return null
    }
    const u = await api('PUT', `${path}/${c.json.id}`, { ...body, ...patch })
    const key = Object.keys(patch)[0]
    ok(
      u.status === 200 && JSON.stringify(u.json[key]) === JSON.stringify(patch[key]),
      `PUT ${path}/:id → ${u.status}`,
    )
    return c.json.id
  }
  ids.sub = await created('/api/subscriptions', sub, { plan: 'p2' })
  ids.chg = await created(
    '/api/plan-changes',
    { subId: ids.sub, effective: null, to: { amount: 2 }, note: MARK },
    { note: `${MARK}-2` },
  )
  // Real data has an open-ended last phase; close it before 2090 for the test, restore it in cleanup.
  ids.openPhases = before.json.phases.filter((p) => p.to === null)
  for (const p of ids.openPhases) {
    const { id, ...rest } = p
    restores.push([`open phase ${p.label}`, () => api('PUT', `/api/phases/${id}`, rest)])
    const r = await api('PUT', `/api/phases/${id}`, { ...rest, to: '2089-12' })
    ok(r.status === 200, `close open phase ${p.label} for the test → ${r.status}`)
  }
  // A fixed target, and a phase that gives it an amount. spec 019 S-34: a target is linked to an account (one of the
  // data's that is not the pay account)
  const tAccount = before.json.accounts.find((a) => a.id !== before.json.settings.payAccountId)?.id
  ok(!!tAccount, 'the data has an account a target can send to')
  ids.target = await created(
    '/api/targets',
    { name: MARK, kind: 'fixed', note: '', accountId: tAccount },
    { name: `${MARK}-t2` },
  )
  ids.phase = await created(
    '/api/phases',
    { label: 'V', name: MARK, from: '2090-01', to: '2090-12', amounts: { [ids.target]: 12_345 } },
    { name: `${MARK}-2` },
  )
  const ph = (await api('GET', '/api/state')).json.phases.find((p) => p.id === ids.phase)
  ok(
    ph?.amounts?.[ids.target] === 12_345,
    `phase amount for the new target kept across PUT (${ph?.amounts?.[ids.target]})`,
  )
  ids.event = await created(
    '/api/events',
    { when: '2090-01', kind: '저축', title: MARK, state: 'todo' },
    { state: 'doing' },
  )
  ids.check = await created('/api/checks', { text: MARK, done: false }, { done: true })
  ids.account = await created(
    '/api/accounts',
    { name: MARK, role: '', inflow: '', outflow: '' },
    { role: 'r' },
  )
  ids.debt = await created(
    '/api/debts',
    { name: MARK, principal: 1, rate: '', method: '', plan: '' },
    { principal: 2 },
  )
  // Spendings with rounds: the rounds come back with the spending, are replaced as a whole, and a revert restores them.
  ids.spend = await created('/api/spendings', spend, {
    rounds: spend.rounds.map((r) => (r.no === 2 ? { ...r, amount: 100_500, edited: true } : r)),
  })
  const sp = (await api('GET', '/api/state')).json.spendings.find((x) => x.id === ids.spend)
  ok(
    sp?.rounds?.length === 3 &&
      sp.rounds[1].amount === 100_500 &&
      sp.rounds[1].edited === true &&
      sp.rounds.every((r, i) => r.no === i + 1),
    'spending rounds replaced by PUT, sorted by no',
  )
  const putSet = (await api('GET', '/api/changes?limit=1')).json?.[0]
  const rvSp = await api('POST', `/api/changes/${putSet?.id}/revert`)
  const spBack = (await api('GET', '/api/state')).json.spendings.find((x) => x.id === ids.spend)
  ok(
    rvSp.status === 200 &&
      spBack?.rounds?.[1]?.amount === 101_000 &&
      spBack.rounds[1].edited === false,
    `revert of a spending PUT restores its rounds → ${rvSp.status}`,
  )
  const spAgain = await api('PUT', `/api/spendings/${ids.spend}`, {
    ...spend,
    rounds: spend.rounds.map((r) => (r.no === 2 ? { ...r, amount: 100_500, edited: true } : r)),
  })
  ok(
    spAgain.status === 200 && spAgain.json.rounds[1].amount === 100_500,
    `spending PUT again after the revert → ${spAgain.status}`,
  )
  // Review 1 (P2): a revert that would leave rounds not matching the count is refused, and nothing changes.
  const own = await api('POST', '/api/spendings', {
    ...spend,
    fee: 0,
    payBy: 'salary',
    name: `${MARK}-rv`,
  })
  const ownPath = `/api/spendings/${own.json?.id}`
  const paidOff = [
    { ...spend.rounds[0], state: 'paid' },
    { ...spend.rounds[1], state: 'merged' },
    { ...spend.rounds[2], state: 'merged' },
    { no: 4, date: '2090-05-16', amount: 202_000, state: 'left', edited: false },
  ]
  const offPut = await api('PUT', ownPath, {
    ...spend,
    fee: 0,
    payBy: 'salary',
    name: `${MARK}-rv`,
    rounds: paidOff,
  })
  const offSet = (await api('GET', '/api/changes?limit=1')).json?.[0]
  const countPut = await api('PUT', ownPath, {
    ...spend,
    fee: 0,
    payBy: 'salary',
    name: `${MARK}-rv`,
    count: 4,
    rounds: paidOff,
  })
  const beforeRv = (await api('GET', '/api/state')).json.spendings.find(
    (x) => x.id === own.json?.id,
  )
  const rvBad = await api('POST', `/api/changes/${offSet?.id}/revert`)
  const afterRv = (await api('GET', '/api/state')).json.spendings.find((x) => x.id === own.json?.id)
  ok(
    own.status === 201 &&
      offPut.status === 200 &&
      countPut.status === 200 &&
      rvBad.status === 400 &&
      JSON.stringify(afterRv) === JSON.stringify(beforeRv) &&
      afterRv?.count === 4 &&
      afterRv.rounds.length === 4,
    `revert of a payoff after the count changed is refused, data unchanged (${own.status}, ${offPut.status}, ${countPut.status}, ${rvBad.status})`,
  )
  ok(
    (
      await api('POST', '/api/spendings', {
        ...spend,
        fee: 0,
        payBy: 'salary',
        name: `${MARK}-big`,
        amount: 3_000_000_000,
        rounds: spend.rounds.map((r) => ({ ...r, amount: 1_000_000_000 })),
      })
    ).status === 400,
    'POST spending whose rounds add up past 2147483647 → 400',
  )
  if (own.status === 201)
    ok((await api('DELETE', ownPath)).status === 204, 'DELETE the revert test spending')
  // Rules (spec 011 S-2, S-4): each of these is refused.
  // the rate and the buffer a USD spending was saved with come back as they were (S-3)
  const usdBody = {
    ...spend,
    name: `${MARK}-usd`,
    currency: 'USD',
    amount: 100,
    fxRate: 1000,
    fxBuffer: 3.5,
    fee: 0,
    payBy: 'salary',
    how: 'lump',
    count: 1,
    rounds: [{ no: 1, date: '2090-02-16', amount: 103_500, state: 'left', edited: false }],
  }
  const usdPost = await api('POST', '/api/spendings', usdBody)
  const usdBack = (await api('GET', '/api/state')).json.spendings.find(
    (x) => x.id === usdPost.json?.id,
  )
  ok(
    usdPost.status === 201 && usdBack?.fxRate === 1000 && usdBack?.fxBuffer === 3.5,
    `USD spending keeps fxRate and fxBuffer → ${usdPost.status} ${usdBack?.fxRate}/${usdBack?.fxBuffer}`,
  )
  if (usdPost.status === 201)
    ok(
      (await api('DELETE', `/api/spendings/${usdPost.json.id}`)).status === 204,
      'DELETE the USD test spending',
    )
  const spendBad = {
    'USD without a rate': { ...spend, currency: 'USD', fxRate: null },
    'KRW with a rate': { ...spend, fxRate: 1380 },
    'USD without a buffer': { ...spend, currency: 'USD', fxRate: 1380, fxBuffer: null },
    'KRW with a buffer': { ...spend, fxBuffer: 3 },
    'USD with a 3-decimal buffer': { ...spend, currency: 'USD', fxRate: 1380, fxBuffer: 3.456 },
    // a spending's rate takes up to 6 decimals since rc.3 (review rc3-1 F-2, A-43); the buffer keeps 2
    'USD with a 7-decimal rate': { ...spend, currency: 'USD', fxRate: 1380.2560001, fxBuffer: 3 },
    'lump with 2 rounds': {
      ...spend,
      how: 'lump',
      count: 1,
      fee: 0,
      rounds: spend.rounds.slice(0, 2),
    },
    'fee on a salary installment': { ...spend, payBy: 'salary' },
    'interval on an installment': { ...spend, interval: 'monthly' },
    'split without an interval': { ...spend, how: 'split', payBy: 'salary', fee: 0 },
    'rounds not numbered from 1': {
      ...spend,
      rounds: spend.rounds.map((r) => ({ ...r, no: r.no + 1 })),
    },
    'fewer rounds than the count': { ...spend, rounds: spend.rounds.slice(0, 2) },
    'a negative round': {
      ...spend,
      rounds: spend.rounds.map((r) => (r.no === 1 ? { ...r, amount: -1 } : r)),
    },
    'a date that does not exist': {
      ...spend,
      rounds: spend.rounds.map((r) => (r.no === 1 ? { ...r, date: '2090-02-30' } : r)),
    },
    'how buffer': { ...spend, how: 'buffer' },
    'no rounds': { ...spend, rounds: [] },
  }
  for (const [why, body] of Object.entries(spendBad)) {
    const r = await api('POST', '/api/spendings', body)
    ok(r.status === 400, `POST spending with ${why} → ${r.status} (want 400)`)
  }
  ids.split = await created(
    '/api/remainder-split',
    { name: MARK, code: 'X', ratio: 0 },
    { ratio: 0.5 },
  )
  Object.assign(S, { before, ids, created, tAccount })
}
