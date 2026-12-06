import { ok } from '../lib/check.mjs'
import { mcp, insertKey, A, aId, skip, TOOLS, tool, failedCall } from './context.mjs'

export async function toolsMode() {
  const calc = await import('@allot/core/calc')
  const key = await insertKey(aId)
  const list = await mcp(A, key)
  const tools = list.json?.result?.tools ?? []
  ok(
    tools.length === TOOLS.length && TOOLS.every((n) => tools.some((t) => t.name === n)),
    `tools/list: exactly the twelve tools (${tools.map((t) => t.name).join(', ')})`,
  )
  ok(
    tools.every((t) => t.annotations?.readOnlyHint === true),
    'every tool says readOnlyHint: true',
  )
  ok(
    tools.every((t) => !/create|update|delete|write|set_|add_|remove/.test(t.name)),
    'no tool name is a write',
  )
  ok(
    tools.every((t) => typeof t.description === 'string' && /^[\x20-\x7e]+$/.test(t.description)),
    'descriptions are English text',
  )

  const unknown = await tool(key, 'delete_everything', {})
  ok(
    failedCall(unknown),
    `an unknown tool is an MCP error (${unknown.status} ${JSON.stringify(unknown.error ?? unknown.result?.content?.[0]?.text)?.slice(0, 80)})`,
  )
  for (const [name, args] of [
    ['get_overview', { month: '2026-13' }],
    ['get_overview', { month: 'now' }],
    ['get_schedule', { months: 13 }],
    ['get_schedule', { months: 0 }],
    ['list_changes', { limit: 51 }],
    ['list_changes', { before: '2026-01-01 00:00:00+00' }],
    ['list_subscriptions', { status: 'gone' }],
    ['get_budget', { month: '2026-00' }],
    ['search', {}],
    ['list_changes', { since: 'not a time' }],
    ['list_changes', { until: '2026-13-45' }],
  ]) {
    const t = await tool(key, name, args)
    ok(failedCall(t), `${name} ${JSON.stringify(args)} is refused`)
  }
  // list_accounts takes any number of months, clamped to 1..120 (review 1 F-13: no limit the spec did not state)
  for (const [months, want] of [
    [0, 1],
    [25, 25],
    [500, 120],
  ]) {
    const t = await tool(key, 'list_accounts', { months })
    const p = t.data?.accounts?.find((x) => Array.isArray(x.projection))?.projection
    ok(
      !failedCall(t) && (p === undefined || p.length === want),
      `list_accounts {"months":${months}} answers with ${want} months of projection`,
    )
  }

  // A timestamp that does not exist is an input error, and no tool failure shows SQL (review finding 1).
  for (const before of ['2026-99-99 00:00:00Z', '2026-02-30 00:00:00Z']) {
    const t = await tool(key, 'list_changes', { before, beforeId: 'x' })
    const text = JSON.stringify(t)
    ok(
      failedCall(t) && !/select|insert|\$1|params|"change/i.test(text),
      `list_changes before ${before} is refused without SQL in the answer`,
    )
  }

  const state = (await A('GET', '/api/state')).json
  const now = new Date()
  const ym0 = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const ym3 = calc.addYm(ym0, 3)
  for (const ym of [ym0, ym3]) {
    const t = await tool(key, 'get_overview', { month: ym })
    ok(!failedCall(t) && t.data?.month === ym, `get_overview ${ym} → ${t.status}`)
    const o = t.data
    // monthMoney: the same call every screen makes, so one-off spendings are in both halves (spec 011 S-5)
    const { transfer: x, dist } = calc.monthMoney(state, ym)
    ok(
      o.subscriptionTransfer.transferKrw === x.transfer &&
        o.subscriptionTransfer.neededKrw === x.needed,
      `${ym}: the subscription transfer is calc.ts's (${x.transfer})`,
    )
    ok(
      JSON.stringify(o.distribution.rows.map((r) => [r.targetId, r.amountKrw])) ===
        JSON.stringify(dist.rows.map((r) => [r.key, Math.round(r.amount)])) &&
        o.distribution.remainderKrw === Math.round(dist.remainder),
      `${ym}: the distribution rows and the remainder are calc.ts's (${dist.rows.length} rows)`,
    )
    const d = calc.monthDates(ym, state.settings, new Set())
    ok(
      o.dates.pay.nominal === d.pay.nominal &&
        o.dates.transfer.nominal === d.transfer.nominal &&
        o.dates.billing.nominal === d.billing.nominal,
      `${ym}: the nominal pay, transfer and billing dates are calc.ts's`,
    )
    const ups = calc
      .upcomingPayments(
        state.subscriptions,
        state.planChanges,
        state.settings,
        calc.parseDate(`${ym}-01`),
        new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate() - 1,
      )
      .filter((p) => calc.ymd(p.date).startsWith(ym))
    ok(
      JSON.stringify(o.payments.map((p) => [p.date, p.subscriptionId, p.amountKrw])) ===
        JSON.stringify(ups.map((p) => [calc.ymd(p.date), p.sub.id, Math.round(p.krw)])),
      `${ym}: the ${ups.length} payments are calc.ts's`,
    )
    ok(
      JSON.stringify(o.planChanges.map((c) => c.id)) ===
        JSON.stringify(calc.changesIn(state.planChanges, ym).map((c) => c.id)),
      `${ym}: the plan changes are calc.ts's`,
    )
    ok(
      o.settings.netPay === state.settings.netPay && o.settings.fxRate === state.settings.fxRate,
      `${ym}: settings carried`,
    )
    ok(
      t.result?.content?.[0]?.text === JSON.stringify(t.data),
      'the text content is the same JSON as structuredContent',
    )
  }
  const subs = await tool(key, 'list_subscriptions', {})
  ok(
    !failedCall(subs) && subs.data.subscriptions.length === state.subscriptions.length,
    `list_subscriptions: all ${state.subscriptions.length} subscriptions`,
  )
  const act = await tool(key, 'list_subscriptions', { status: 'active' })
  ok(
    act.data.subscriptions.every((s) => s.status === 'active'),
    'list_subscriptions status filter',
  )
  const pc = await tool(key, 'list_plan_changes', {})
  ok(
    pc.data.planChanges.length === state.planChanges.length,
    `list_plan_changes: ${state.planChanges.length}`,
  )
  const al = await tool(key, 'get_allocation', {})
  ok(
    al.data.targets.length === state.targets.length &&
      al.data.phases.length === state.phases.length &&
      al.data.debts.length === state.debts.length,
    'get_allocation: targets, phases, debts as stored',
  )
  const ls = await tool(key, 'list_spendings', {})
  const stSp = state.spendings ?? []
  ok(
    !failedCall(ls) &&
      ls.data.spendings.length === stSp.length &&
      stSp.every((x) =>
        ls.data.spendings.some((y) => y.id === x.id && y.rounds.length === x.rounds.length),
      ),
    `list_spendings: all ${stSp.length} spendings with their rounds`,
  )
  for (const st of ['active', 'done', 'cancelled']) {
    const f = await tool(key, 'list_spendings', { status: st })
    ok(
      !failedCall(f) &&
        f.data.spendings.every((x) =>
          st === 'cancelled'
            ? x.cancelled
            : st === 'done'
              ? x.state === 'paid'
              : !x.cancelled && x.state !== 'paid',
        ),
      `list_spendings status ${st}`,
    )
  }
  for (const bad of [{ status: 'gone' }, { month: '2026-13' }])
    ok(
      failedCall(await tool(key, 'list_spendings', bad)),
      `list_spendings ${JSON.stringify(bad)} is refused`,
    )
  // spec 013 S-10: the budget menus and the accounts, with the functions the screens use
  for (const ym of [ym0, ym3]) {
    const b = await tool(key, 'get_budget', { month: ym })
    const items = state.livingItems ?? []
    const { dist } = calc.monthMoney(state, ym)
    ok(
      !failedCall(b) &&
        b.data?.month === ym &&
        b.data.living.items.length === items.length &&
        b.data.living.sumKrw === calc.livingAt(items, state.phases, ym).sum,
      `get_budget ${ym}: the ${items.length} living items and their sum are calc.ts's`,
    )
    for (const g of ['saving', 'invest']) {
      const x = calc.groupAt(
        g,
        state.accounts,
        state.phases,
        state.targets,
        state.settings,
        ym,
        state.monthAdjusts ?? [],
      )
      ok(
        b.data?.[g]?.mode === x.mode &&
          b.data[g].sumKrw === x.sum &&
          b.data[g].totalKrw === x.total &&
          JSON.stringify(b.data[g].items.map((i) => [i.accountId, i.monthKrw])) ===
            JSON.stringify(x.rows.map((r) => [r.account.id, r.amount])),
        `get_budget ${ym}: ${g} (${x.mode}, ${x.rows.length} items) is calc.ts's`,
      )
    }
    ok(
      b.data?.targets?.length === state.targets.length &&
        b.data.targets.every(
          (t) =>
            t.amountKrw ===
            (t.kind === 'remainder'
              ? dist.remainder
              : (dist.rows.find((r) => r.key === t.targetId)?.amount ?? 0)),
        ) &&
        b.data.remainderKrw === dist.remainder,
      `get_budget ${ym}: what every target gets is monthMoney's`,
    )
    const adj = (state.monthAdjusts ?? []).filter((a) => a.ym === ym)
    ok(
      JSON.stringify((b.data?.monthAdjusts ?? []).map((a) => [a.id, a.targetId, a.amountKrw])) ===
        JSON.stringify(adj.map((a) => [a.id, a.targetId, a.amount])),
      `get_budget ${ym}: the ${adj.length} month adjustments of the month`,
    )
    ok(
      Array.isArray(b.data?.maturity) &&
        b.data.maturity.every(
          (m) =>
            state.accounts.some((a) => a.id === m.accountId && a.use === 'saving' && a.from) &&
            /^\d{4}-\d{2}$/.test(m.maturityMonth),
        ),
      `get_budget ${ym}: the maturity schedule lists savings items with a from month (${b.data?.maturity?.length})`,
    )
  }
  const la = await tool(key, 'list_accounts', {})
  const bal = state.balances ?? []
  ok(
    !failedCall(la) &&
      la.data?.accounts?.length === state.accounts.length &&
      la.data.cards.length === (state.cards ?? []).length,
    `list_accounts: all ${state.accounts.length} accounts and ${(state.cards ?? []).length} cards`,
  )
  ok(
    (la.data?.accounts ?? []).every(
      (a) =>
        a.balances.length === bal.filter((x) => x.accountId === a.id).length &&
        (a.projection === null) === !bal.some((x) => x.accountId === a.id) &&
        (a.projection === null || a.projection.length === 12),
    ),
    'list_accounts: every balance record, and twelve months of projection exactly for the accounts that have one',
  )
  ok(
    (la.data?.accounts ?? []).every((a) => {
      const g = calc.bufferGauge(
        state.accounts.find((x) => x.id === a.id),
        state,
        calc.ymd(calc.today()),
      )
      return (
        a.buffer.bufferKrw === g.buffer &&
        a.buffer.usedKrw === g.used &&
        a.buffer.leftKrw === g.left
      )
    }),
    "list_accounts: the buffer gauges are calc.ts's",
  )
  const la3 = await tool(key, 'list_accounts', { months: 3 })
  ok(
    !failedCall(la3) &&
      la3.data.accounts.every(
        (a) =>
          a.projection === null || (a.projection.length === 3 && a.projection[0].month === ym0),
      ),
    'list_accounts months 3: three months from this month',
  )
  ok(
    al.data.targets.every((t) => 'accountId' in t) &&
      al.data.accounts.every(
        (a) => 'group' in a && 'use' in a && 'role' in a && 'inflow' in a && 'outflow' in a,
      ),
    'get_allocation: targets with accountId, accounts with group and the old fields',
  )

  const sc = await tool(key, 'get_schedule', { from: ym0, months: 3 })
  ok(
    sc.data.months.length === 3 &&
      sc.data.months[0].month === ym0 &&
      sc.data.months[2].month === calc.addYm(ym0, 2),
    'get_schedule: three months from the first',
  )
  const sc12 = await tool(key, 'get_schedule', { months: 12 })
  ok(sc12.data.months.length === 12, 'get_schedule: months 12')

  const p1 = await tool(key, 'list_changes', { limit: 1 })
  ok(!failedCall(p1) && p1.data.sets.length === 1, 'list_changes limit 1 → one set')
  if (p1.data.next) {
    const p2 = await tool(key, 'list_changes', {
      limit: 1,
      before: p1.data.next.before,
      beforeId: p1.data.next.beforeId,
    })
    ok(
      !failedCall(p2) && p2.data.sets.length <= 1 && p2.data.sets[0]?.id !== p1.data.sets[0].id,
      `list_changes: the next page is another set (${p2.data.sets[0]?.id ?? 'none'})`,
    )
  } else skip('list_changes paging (only one set in the history)')

  // ── spec 013 S-18: list_changes takes the period of the change history (since inclusive, until exclusive) ──
  const allSets = (await A('GET', '/api/changes?limit=50')).json
  const pAll = await tool(key, 'list_changes', { limit: 50, since: '2000-01-01T00:00:00Z' })
  ok(
    !failedCall(pAll) &&
      JSON.stringify(pAll.data.sets.map((x) => x.id)) === JSON.stringify(allSets.map((x) => x.id)),
    'list_changes since 2000: the same sets as without a period',
  )
  const pNone = await tool(key, 'list_changes', { since: '2999-01-01' })
  ok(!failedCall(pNone) && pNone.data.sets.length === 0, 'list_changes since 2999: nothing')
  const pOld = await tool(key, 'list_changes', { until: '2000-01-01' })
  ok(!failedCall(pOld) && pOld.data.sets.length === 0, 'list_changes until 2000: nothing')
  if (allSets.length >= 2) {
    const cut = allSets[1].at // the second newest: since takes it and the newer one
    const api = (await A('GET', `/api/changes?limit=50&since=${encodeURIComponent(cut)}`)).json
    const viaTool = await tool(key, 'list_changes', { limit: 50, since: cut })
    ok(
      !failedCall(viaTool) &&
        JSON.stringify(viaTool.data.sets.map((x) => x.id)) ===
          JSON.stringify(api.map((x) => x.id)) &&
        viaTool.data.sets.length >= 2,
      `list_changes since ${cut}: the sets GET /api/changes gives (${api.length})`,
    )
  } else skip('list_changes period against the API (fewer than two sets)')

  // ── spec 013 S-19: search is the header search's matching (src/lib/search.ts) on the same state ──
  const srch = await import('@allot/core/search')
  const named = [...state.subscriptions, ...state.accounts, ...(state.spendings ?? [])].find(
    (x) => x.name.length >= 2,
  )
  for (const query of [named ? named.name.slice(0, 2) : 'a', 'a', '  ']) {
    const t = await tool(key, 'search', { query })
    const want = srch.search(state, query)
    ok(
      !failedCall(t) &&
        t.data.count === want.length &&
        JSON.stringify(t.data.results.map((x) => [x.kind, x.id, x.matched, x.page])) ===
          JSON.stringify(want.map((h) => [h.kind, h.id, h.field, h.path])),
      `search ${JSON.stringify(query)}: the ${want.length} results of src/lib/search.ts, in its order`,
    )
  }
  const onlyAcc = await tool(key, 'search', { query: 'a', kinds: ['account'] })
  ok(
    !failedCall(onlyAcc) &&
      onlyAcc.data.results.every((x) => x.kind === 'account') &&
      onlyAcc.data.count === srch.search(state, 'a', ['account']).length,
    'search kinds [account]: accounts only',
  )
  // an unknown kind is taken and matches nothing (193f231: not refused); next to a known kind it is left out
  const gone = await tool(key, 'search', { query: 'a', kinds: ['gone'] })
  ok(
    !failedCall(gone) && gone.data.count === 0 && gone.data.results.length === 0,
    `search kinds [gone]: taken, no results (${gone.data?.count})`,
  )
  const mixed = await tool(key, 'search', { query: 'a', kinds: ['gone', 'account'] })
  ok(
    !failedCall(mixed) && mixed.data.count === srch.search(state, 'a', ['account']).length,
    'search kinds [gone, account]: the accounts only',
  )

  // ── spec 013 S-20: list_notifications against calc.ts (charges and rounds of the next three days, this month's remainder) ──
  const ln = await tool(key, 'list_notifications', {})
  const todayStr = calc.ymd(calc.today())
  const in3 = calc.ymd(
    new Date(calc.today().getFullYear(), calc.today().getMonth(), calc.today().getDate() + 3),
  )
  const charges = calc
    .upcomingPayments(state.subscriptions, state.planChanges, state.settings, calc.today(), 3)
    .map((p) => `charge:${p.sub.id}:${calc.ymd(p.date)}`)
  const rounds = (state.spendings ?? [])
    .filter((x) => !x.cancelled)
    .flatMap((x) =>
      x.rounds
        .filter((r) => r.state === 'left' && r.date >= todayStr && r.date <= in3)
        .map((r) => `round:${x.id}:${r.no}:${r.date}`),
    )
  const got = ln.data?.notifications ?? []
  ok(
    !failedCall(ln) &&
      ln.data.date === todayStr &&
      got.every(
        (n) => typeof n.message === 'string' && n.message.length > 0 && typeof n.path === 'string',
      ),
    `list_notifications: ${got.length} notifications, each with a sentence and a page`,
  )
  ok(
    JSON.stringify(
      got
        .filter((n) => n.group === 'pay')
        .map((n) => n.id)
        .sort(),
    ) === JSON.stringify([...charges, ...rounds].sort()),
    `list_notifications: the ${charges.length} charges and ${rounds.length} rounds of the next three days are calc.ts's`,
  )
  const rem = calc.monthMoney(state, todayStr.slice(0, 7)).dist.remainder
  ok(
    got.some((n) => n.kind === 'remainderShort') === rem < 0,
    `list_notifications: a remainder short notice exactly when this month's remainder (${rem}) is below 0`,
  )
  ok(
    got.filter((n) => n.kind === 'proposals').every((n) => n.count === state.pendingProposals) &&
      got.some((n) => n.kind === 'proposals') === state.pendingProposals > 0,
    `list_notifications: the proposals waiting (${state.pendingProposals})`,
  )
}
