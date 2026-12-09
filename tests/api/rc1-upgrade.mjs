// API check for spec 018 V-2 (the migration and the data of 0.1.9): made-up data is put in through the API of 0.1.9,
// the state and the MCP answers are written to a file before and after the image is upgraded in place, and the two
// files are compared. Four modes: prepare, dump, compare, cleanup (below).
// The PM runs it in the test step against the throwaway test server (:15174, through scripts/test-server/run.sh):
// prepare and dump on the released 0.1.9 image, the upgrade to the image under test, dump again, compare, cleanup.
// It refuses any BASE but :15174 and the disposable API (:15184); it never runs against :15173.
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/rc1-upgrade.mjs prepare
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/rc1-upgrade.mjs dump <file.json>
//   node tests/api/rc1-upgrade.mjs compare <before.json> <after.json>
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/rc1-upgrade.mjs cleanup
// prepare  adds rows whose names start with "RC1-up " on top of the seed (scripts/test-server/seed.mjs), with the
//          bodies 0.1.9 takes (server/validation.ts of 0.1.9): the one holiday rule set to 'before', an own date on
//          day 31, an account with a buffer and a card paid from it (billing day 14), the subscriptions target linked
//          to that account, card spendings (lump sum, 3-month installment, buffer use), one spending from the salary
//          account and one from the subscription account, three subscriptions (monthly on the 27th with a price
//          change on the 30th; one cancelled after this month's charge; one yearly) and a balance record dated today.
//          What it changed in rows it did not make (the rule, the target's link) is kept in the note of the account
//          it made, so cleanup can put it back after an upgrade too. It refuses to run twice.
// dump     /api/state without the fields that change by themselves, and the answers of the read tools of the MCP
//          server (a read key named E2E-rc1-upgrade, removed at the end), keys sorted.
// compare  every difference between two dumps: (a) keys only after, (b) keys gone, (c) values changed. Exit 0 always.
// cleanup  removes the "RC1-up " rows and puts back what prepare changed.
// The output holds made-up data only. A dump is written under .loctx/, never committed.

import { writeFileSync } from 'node:fs'

import { arm, ok, disarm, threw, failures } from './lib/check.mjs'
import {
  MARK,
  mode,
  args,
  isObj,
  BASE,
  api,
  state,
  named,
  mine,
  todayIn,
  ymAdd,
  withKey,
} from './rc1-upgrade/context.mjs'
import { prepare } from './rc1-upgrade/prepare.mjs'

// ───────────────────────────── dump ─────────────────────────────
/** Fields that change without anyone saving: the time of the last automatic rate refresh (the USD one and a listed currency's). */
const VOLATILE = new Set(['fxAutoAt', 'autoAt'])
const dropped = new Set()
function tidy(v, path = '') {
  if (Array.isArray(v)) return v.map((x, i) => tidy(x, `${path}[${i}]`))
  if (!isObj(v)) return v
  const out = {}
  for (const k of Object.keys(v).sort()) {
    if (VOLATILE.has(k)) {
      dropped.add(`${path.replace(/\[\d+\]/g, '[]')}.${k}`)
      continue
    }
    out[k] = tidy(v[k], path ? `${path}.${k}` : k)
  }
  return out
}
async function dump(file) {
  arm()
  try {
    const st = await api('GET', '/api/state')
    ok(st.status === 200, `GET /api/state → ${st.status}`)
    const today = todayIn(st.json.preferences?.timezone)
    const ym = today.slice(0, 7)
    const months = [0, 1, 2].map((n) => ymAdd(ym, n))
    const mcp = await withKey(async (tool) => {
      const out = {}
      for (const m of months) out[`get_overview ${m}`] = await tool('get_overview', { month: m })
      out[`get_schedule from ${ym}, 3 months`] = await tool('get_schedule', {
        from: ym,
        months: 3,
      })
      out.get_allocation = await tool('get_allocation')
      out['list_accounts, 3 months'] = await tool('list_accounts', { months: 3 })
      out.list_subscriptions = await tool('list_subscriptions')
      out.list_spendings = await tool('list_spendings')
      for (const m of months)
        out[`list_spendings ${m}`] = await tool('list_spendings', { month: m })
      for (const m of months) out[`get_income ${m}`] = await tool('get_income', { month: m })
      out.list_notifications = await tool('list_notifications')
      return out
    })
    const out = {
      meta: { base: BASE, at: new Date().toISOString(), today, months },
      state: tidy(st.json, 'state'),
      mcp: tidy(mcp, 'mcp'),
    }
    writeFileSync(file, JSON.stringify(out, null, 1) + '\n')
    console.log(
      `dump written to ${file}: state (${Object.keys(out.state).length} keys), ${Object.keys(out.mcp).length} MCP answers, today ${today}`,
    )
    console.log(
      `fields left out (they change by themselves): ${
        [...dropped]
          .map((p) => p.replace(/ \d{4}-\d{2}(?=\.)/, ''))
          .filter((p, i, all) => all.indexOf(p) === i)
          .sort()
          .join(', ') || 'none'
      }`,
    )
  } finally {
    disarm()
  }
}

// ───────────────────────────── cleanup ─────────────────────────────
async function cleanup() {
  const st = await state()
  const acc = (st.accounts ?? []).find((a) => a.name === `${MARK}pay`)
  let restore = null
  try {
    restore = acc?.note?.startsWith('restore ') ? JSON.parse(acc.note.slice(8)) : null
  } catch {
    restore = null
  }
  console.log(
    restore
      ? `to put back: ${JSON.stringify(restore)}`
      : 'nothing to put back was kept (no "RC1-up pay" account with its note)',
  )
  if (restore) {
    // the target's link first: an account a target sends to cannot be removed
    const t = (st.targets ?? []).find((x) => x.id === restore.subsTargetId)
    if (t) {
      const { id: _id, ...body } = t
      const r = await api('PUT', `/api/targets/${t.id}`, {
        ...body,
        accountId: restore.subsAccountId,
      })
      ok(
        r.status === 200 && (r.json?.accountId ?? null) === restore.subsAccountId,
        `subscriptions target "${t.name}": accountId back to ${restore.subsAccountId} (${r.status})`,
      )
    }
    if (restore.dayShift) {
      // `dayShift` is the one rule of 0.1.9; a later server takes it as the rule of each date
      const r = await api('PUT', '/api/settings', { ...st.settings, dayShift: restore.dayShift })
      ok(
        r.status === 200,
        `settings: the holiday rule back to ${restore.dayShift} (${r.status}; now ${JSON.stringify(Object.fromEntries(Object.entries(r.json ?? {}).filter(([k]) => /shift/i.test(k))))})`,
      )
    }
  }
  // a spending before its card, a balance record and a card before their account, a plan change before its subscription
  for (const [key, path] of [
    ['planChanges', 'plan-changes'],
    ['subscriptions', 'subscriptions'],
    ['spendings', 'spendings'],
    ['cards', 'cards'],
    ['balances', 'balances'],
    ['schedules', 'schedules'],
    ['accounts', 'accounts'],
  ]) {
    for (const row of (st[key] ?? []).filter(mine)) {
      const r = await api('DELETE', `/api/${path}/${row.id}`)
      ok(r.status === 204 || r.status === 404, `delete ${key} "${named(row)}" → ${r.status}`)
    }
  }
  const end = await state()
  const left = Object.entries(end).flatMap(([k, v]) =>
    Array.isArray(v) ? v.filter((r) => isObj(r) && mine(r)).map((r) => `${k}: ${named(r)}`) : [],
  )
  ok(left.length === 0, `no "${MARK}" row is left${left.length ? ` (${left.join('; ')})` : ''}`)
}

try {
  if (mode === 'prepare') await prepare()
  else if (mode === 'dump') await dump(args[0])
  else await cleanup()
} catch (e) {
  threw(e)
}
console.log(failures() ? `\n${failures()} FAILED` : '\nall passed')
process.exit(failures() ? 1 : 0)
