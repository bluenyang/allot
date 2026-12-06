import { ok } from '../lib/check.mjs'
import {
  cleanups,
  drop,
  client,
  insertKey,
  A,
  aId,
  made,
  createUser,
  tool,
  failedCall,
} from './context.mjs'

export async function isolationMode() {
  const calc0 = await import('@allot/core/calc')
  const stamp = Date.now()
  const users = {}
  const mk = async (tag, existing) => {
    const marker = `ISO${tag}${stamp}`
    let api, id
    if (existing) {
      api = existing.api
      id = existing.id
    } else {
      id = await createUser(`iso${tag.toLowerCase()}`)
      api = client()
      const email = made[made.length - 1].email
      const si = await api.signIn(email, 'v4-pass-12345')
      ok(si.status === 200, `${tag} sign-in ${si.status}`)
      if (si.status !== 200) throw new Error('sign-in failed')
    }
    const key = await insertKey(id)
    const made_ = []
    // registered before the first post, so a post that fails half-way still removes the rows made before it (A-47)
    cleanups.push(async () => {
      for (const [path, rid] of [...made_].reverse()) await drop(api, `${path}/${rid}`)
    })
    const post = async (path, body) => {
      const r = await api('POST', path, body)
      if (r.status !== 201) throw new Error(`POST ${path} → ${r.status} ${r.text}`)
      made_.push([path, r.json.id])
      return r.json
    }
    // this month as the tools read it: in the user's time zone (default Asia/Seoul), not UTC — on the first of a month
    // before 09:00 in Seoul, UTC still names the month before, and get_schedule (from this month) missed the event (rc2-12)
    const tz = (await api('GET', '/api/state')).json?.preferences?.timezone
    const thisMonth = calc0.ymOf(calc0.todayIn(tz))
    const sub = await post('/api/subscriptions', {
      name: `${marker}-sub`,
      category: 'tool',
      plan: `${marker}-plan`,
      amount: 5000,
      currency: 'KRW',
      vat: 0,
      cycle: 'monthly',
      status: 'active',
      nextDate: `${thisMonth}-20`,
      path: 'direct',
      verified: false,
    })
    await post('/api/plan-changes', {
      subId: sub.id,
      effective: `${thisMonth}-28`,
      to: { amount: 7000 },
      note: `${marker}-change`,
    })
    // spec 019 S-34: a target is linked to an account (made first)
    const account = await post('/api/accounts', {
      name: `${marker}-account`,
      role: 'r',
      inflow: 'i',
      outflow: 'o',
    })
    await post('/api/targets', {
      name: `${marker}-target`,
      kind: 'fixed',
      note: `${marker}-tnote`,
      accountId: account.id,
    })
    await post('/api/events', {
      when: thisMonth,
      kind: '저축',
      title: `${marker}-event`,
      state: 'todo',
    })
    await post('/api/checks', { text: `${marker}-check`, done: false })
    await post('/api/balances', {
      accountId: account.id,
      date: `${thisMonth}-01`,
      amount: 1000,
      note: `${marker}-balance`,
    })
    await post('/api/cards', {
      name: `${marker}-card`,
      last4: '',
      accountId: account.id,
      billingDay: null,
    })
    await post('/api/living-items', {
      name: `${marker}-living`,
      kind: '',
      payMethod: '',
      amount: 1000,
      from: null,
      amounts: {},
    })
    await post('/api/spendings', {
      name: `${marker}-spend`,
      note: '',
      category: 'etc',
      bought: `${thisMonth}-02`,
      amount: 33_000,
      currency: 'KRW',
      fxRate: null,
      fxBuffer: null,
      how: 'installment',
      payBy: 'salary',
      count: 2,
      fee: 0,
      interval: null,
      cancelled: false,
      rounds: [
        { no: 1, date: `${thisMonth}-15`, amount: 16_500, state: 'left', edited: false },
        {
          no: 2,
          date: `${calc0.addYm(thisMonth, 1)}-15`,
          amount: 16_500,
          state: 'left',
          edited: false,
        },
      ],
    })
    await post('/api/debts', {
      name: `${marker}-debt`,
      principal: 1000,
      rate: '1%',
      method: 'm',
      plan: 'p',
    })
    users[tag] = { id, api, key, marker, made: made_ }
  }
  const aExisting = { api: A, id: aId }
  await mk('A', aExisting)
  await mk('B')
  // B also has a phase (B has none yet; A's phases are A's own data and may not overlap)
  const bPhase = await users.B.api('POST', '/api/phases', {
    label: 'PB',
    name: `${users.B.marker}-phase`,
    from: '2020-01',
    to: null,
    amounts: {},
  })
  ok(bPhase.status === 201, `B phase → ${bPhase.status}`)
  users.B.made.push(['/api/phases', bPhase.json?.id])

  const uuidIds = (state) =>
    JSON.stringify(state).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g) ??
    []
  const ownStrings = (state) =>
    [
      ...state.subscriptions.map((x) => x.name),
      ...state.targets.map((x) => x.name),
      ...state.accounts.map((x) => x.name),
      ...state.debts.map((x) => x.name),
      ...(state.spendings ?? []).map((x) => x.name),
      ...(state.cards ?? []).map((x) => x.name),
      ...(state.livingItems ?? []).map((x) => x.name),
    ].filter((x) => x.length >= 4)
  const states = {}
  for (const tag of ['A', 'B']) states[tag] = (await users[tag].api('GET', '/api/state')).json
  const calls = [
    ['get_overview', {}],
    ['list_subscriptions', {}],
    ['list_plan_changes', {}],
    ['get_allocation', {}],
    ['get_schedule', { months: 12 }],
    ['list_changes', { limit: 50 }],
    ['list_spendings', {}],
    ['get_budget', {}],
    ['list_accounts', {}],
    ['search', { query: 'ISO' }],
    ['list_notifications', {}],
    ['get_income', {}],
  ]
  for (const [me, other] of [
    ['A', 'B'],
    ['B', 'A'],
  ]) {
    const out = {}
    const outD = {}
    for (const [name, args] of calls) {
      const t = await tool(users[me].key, name, args)
      ok(
        !failedCall(t) && !!t.data,
        `${me}'s key: ${name} → ${t.status}${t.error ? ' ' + JSON.stringify(t.error) : ''}`,
      )
      out[name] = t.text
      outD[name] = t.data
    }
    const all = Object.values(out).join('\n')
    ok(
      !all.includes(users[other].marker),
      `${me}'s key: nothing marked ${users[other].marker} in any of the twelve answers`,
    )
    const foreignIds = uuidIds(states[other]).filter((x) => !uuidIds(states[me]).includes(x))
    ok(
      foreignIds.length > 0 && !foreignIds.some((x) => all.includes(x)),
      `${me}'s key: none of ${other}'s ${foreignIds.length} ids appear`,
    )
    const foreignNames = ownStrings(states[other]).filter(
      (n) => !ownStrings(states[me]).includes(n),
    )
    ok(
      foreignNames.length > 0 && !foreignNames.some((n) => all.includes(n)),
      `${me}'s key: none of ${other}'s ${foreignNames.length} names appear`,
    )
    // and the user's own marked data is there
    const m = users[me].marker
    ok(
      out.list_subscriptions.includes(`${m}-sub`) &&
        out.list_plan_changes.includes(`${m}-change`) &&
        out.get_allocation.includes(`${m}-target`) &&
        out.get_allocation.includes(`${m}-account`) &&
        out.get_allocation.includes(`${m}-debt`) &&
        out.get_schedule.includes(`${m}-event`) &&
        out.get_schedule.includes(`${m}-check`),
      `${me}'s key: ${me}'s own marked data is in the answers`,
    )
    const mine = outD.list_spendings.spendings.filter((x) => x.name.startsWith('ISO'))
    ok(
      mine.length === 1 &&
        mine[0].name === `${m}-spend` &&
        mine[0].rounds.length === 2 &&
        outD.get_overview.spendingRounds.some((r) => r.name === `${m}-spend`) &&
        out.get_schedule.includes(`${m}-spend`),
      `${me}'s key: list_spendings, get_overview and get_schedule show ${me}'s own spending and its rounds, and no other ISO one`,
    )
    ok(
      !out.list_spendings.includes(users[other].marker) &&
        !out.get_overview.includes(users[other].marker) &&
        !out.get_schedule.includes(users[other].marker),
      `${me}'s key: ${other}'s spending is in none of the three`,
    )
    ok(
      out.list_changes.includes('subscription') || out.list_changes.includes(`${m}-sub`),
      `${me}'s key: list_changes shows ${me}'s own changes`,
    )
    ok(
      out.list_accounts.includes(`${m}-account`) &&
        out.list_accounts.includes(`${m}-balance`) &&
        out.list_accounts.includes(`${m}-card`) &&
        out.get_budget.includes(`${m}-living`),
      `${me}'s key: list_accounts shows ${me}'s own account, balance record and card, get_budget ${me}'s own living item`,
    )
    const found = outD.search.results.map((x) => x.name)
    ok(
      [
        `${m}-sub`,
        `${m}-spend`,
        `${m}-living`,
        `${m}-account`,
        `${m}-card`,
        `${m}-target`,
        `${m}-event`,
        `${m}-check`,
      ].every((n) => found.includes(n)) && !found.some((n) => n.includes(users[other].marker)),
      `${me}'s key: search finds ${me}'s own marked rows of every kind and none of ${other}'s`,
    )
  }
  // A's key cannot ask for B's data by id or by any argument: the tools take none, and an extra argument is ignored or refused
  const sneaky = await tool(users.A.key, 'list_changes', { limit: 50, userId: users.B.id })
  ok(
    !JSON.stringify(sneaky.text).includes(users.B.marker),
    "an extra userId argument does not reach B's data",
  )
  // clean up both users' marked rows by id (the users go at the end), then the spendings must be gone
  for (const tag of ['A', 'B'])
    for (const [path, id] of [...users[tag].made].reverse())
      await users[tag].api('DELETE', `${path}/${id}`)
  for (const tag of ['A', 'B'])
    ok(
      !(await users[tag].api('GET', '/api/state')).json.spendings.some((x) =>
        x.name.includes(users[tag].marker),
      ),
      `${tag}'s marked spending is gone`,
    )
}
