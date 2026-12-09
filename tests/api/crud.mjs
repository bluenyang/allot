// API check for spec 001 V-4, V-5, V-8 and spec 003 V-4: auth, CRUD on every resource, phase overlap, allocation targets;
// spec 013 V-5: living items, the new account fields, balance records, cards, card and buffer-use spendings, one refused
// and one accepted value per S-9 limit, the delete rules, and PUT /api/living writing the three coded items;
// spec 013 rev 1 (rc.2) V-14, V-15: a month adjustment and an account's `afterMaturity`, with the S-26 limits.
//   BASE=http://<host>:15173 ADMIN_EMAIL=... ADMIN_PASSWORD=... node tests/api/crud.mjs [create|verify|cleanup]
// Phases (each its own process, so a restart of the api can sit between them):
//   create  — sign in, create/update a marker row in every resource, write the ids to tests/api/.state.json
//   verify  — read /api/state and check every marker is still there (run after `restart api`)
//   cleanup — delete the markers (checks DELETE), restore settings/living
// Exit code 0 only when every check passed.

import { readFileSync } from 'node:fs'

import { STATE, phase, api, signIn, rollback, MARK } from './crud/context.mjs'
import { createAuthSpendings } from './crud/create-auth-spendings.mjs'
import { createLivingCards } from './crud/create-living-cards.mjs'
import { createTargetsRaces } from './crud/create-targets-races.mjs'
import { arm, ok, cleanupStep, threw, failures } from './lib/check.mjs'

// create and verify stop at the first failed check; cleanup tries every step (a leftover is the worse outcome)
// and still exits non-zero when any step failed.
if (phase !== 'cleanup') arm()
try {
  if (phase === 'create') {
    const S = {}
    await createAuthSpendings(S)
    await createLivingCards(S)
    await createTargetsRaces(S)
  }

  if (phase === 'verify' || phase === 'cleanup') {
    const saved = JSON.parse(readFileSync(STATE, 'utf8'))
    await signIn()
    const { ids } = saved
    const st = (await api('GET', '/api/state')).json
    if (phase === 'verify') {
      const find = (list, id) => st[list].find((x) => x.id === id)
      ok(st.settings.netPay === 2_600_001, 'settings.netPay persisted')
      ok(st.living.food === 300_001, 'living.food persisted')
      ok(find('subscriptions', ids.sub)?.plan === 'p2', 'subscription persisted')
      ok(find('planChanges', ids.chg)?.note === `${MARK}-2`, 'plan change persisted')
      ok(find('phases', ids.phase)?.name === `${MARK}-2`, 'phase persisted')
      ok(find('phases', ids.phase)?.amounts?.[ids.target] === 12_345, 'phase amount persisted')
      ok(find('targets', ids.target)?.name === `${MARK}-t2`, 'target persisted')
      ok(find('events', ids.event)?.state === 'doing', 'event persisted')
      ok(find('checks', ids.check)?.done === true, 'check persisted')
      ok(find('accounts', ids.account)?.role === 'r', 'account persisted')
      ok(find('debts', ids.debt)?.principal === 2, 'debt persisted')
      ok(find('remainderSplit', ids.split)?.ratio === 0.5, 'remainder split persisted')
      const sp = find('spendings', ids.spend)
      ok(
        sp?.rounds?.length === 3 &&
          sp.rounds[1].amount === 100_500 &&
          sp.rounds[1].edited === true &&
          sp.rounds[2].date === '2090-04-16' &&
          sp.fee === 3_000 &&
          sp.how === 'installment',
        'spending with its rounds persisted',
      )
      // spec 013 V-5
      const li = find('livingItems', ids.livingItem)
      ok(
        li?.amount === 2_000 &&
          li.kind === 'k' &&
          li.payMethod === 'm' &&
          li.from === '2090-01' &&
          li.code === null &&
          li.note === MARK &&
          li.amounts?.[ids.phase] === 5_000,
        'living item with its phase amount persisted',
      )
      ok(
        st.livingItems.find((x) => x.code === 'food')?.amount === 300_001,
        'the coded food item persisted (PUT /api/living)',
      )
      const a2 = find('accounts', ids.acc2)
      const want = {
        bank: 'b',
        last4: '0123',
        kind: 'k',
        rate: '3.1%',
        term: '12m',
        buffer: 150_000,
        goal: 5_000_000,
        annualLimit: 20_000_000,
        use: 'saving',
        amount: 50_000,
        ratio: 0.25,
        from: '2090-01',
        stopFrom: '2090-06',
        goalAck: 4_000_000,
        note: MARK,
      }
      ok(
        !!a2 &&
          Object.entries(want).every(([k, v]) => a2[k] === v) &&
          a2.amounts?.[ids.phase] === 60_000,
        `account with the new fields and its phase amount persisted ${a2 ? '' : '(missing)'}`,
      )
      const bl = find('balances', ids.balance)
      ok(
        bl?.accountId === ids.acc2 &&
          bl.date === '2090-01-05' &&
          bl.amount === 1_100_000 &&
          bl.note === MARK,
        'balance record persisted',
      )
      const cd = find('cards', ids.card)
      ok(
        cd?.name === `${MARK}-card` &&
          cd.last4 === '0123' &&
          cd.accountId === ids.acc2 &&
          cd.billingDay === 20 &&
          cd.note === MARK,
        'card persisted',
      )
      ok(
        find('spendings', ids.cardSpend)?.cardId === ids.card &&
          find('spendings', ids.cardSpend)?.note === 'n2',
        'card lump sum with its card persisted',
      )
      const bs = find('spendings', ids.bufSpend)
      ok(
        bs?.how === 'buffer' &&
          bs.payBy === 'card' &&
          bs.cardId === ids.card &&
          bs.refillFrom === '2090-02-26' &&
          bs.fee === 0 &&
          bs.rounds.length === 3 &&
          bs.rounds.every((r) => r.amount === 100_000),
        'buffer use persisted',
      )
      // rc.2 V-14, V-15
      const adj = find('monthAdjusts', ids.adjust)
      ok(
        adj?.ym === '2090-03' &&
          adj.targetId === ids.target &&
          adj.amount === 8_000 &&
          adj.reason === MARK,
        `month adjustment persisted ${adj ? '' : '(missing)'}`,
      )
      ok(a2?.afterMaturity === `${MARK}-after`, `afterMaturity persisted (${a2?.afterMaturity})`)
    } else {
      for (const [path, id] of [
        ['/api/month-adjusts', ids.adjust],
        ['/api/spendings', ids.bufSpend],
        ['/api/spendings', ids.cardSpend],
        ['/api/cards', ids.card],
        ['/api/balances', ids.balance],
        ['/api/living-items', ids.livingItem],
        ['/api/accounts', ids.acc2],
      ]) {
        if (!id) continue
        await cleanupStep(`DELETE ${path}/:id`, async () => {
          const d = await api('DELETE', `${path}/${id}`)
          ok(d.status === 204, `DELETE ${path}/:id → ${d.status}`)
        })
      }
      for (const [path, id] of [
        ['/api/plan-changes', ids.chg],
        ['/api/subscriptions', ids.sub],
        ['/api/phases', ids.phase],
        ['/api/events', ids.event],
        ['/api/checks', ids.check],
        ['/api/accounts', ids.account],
        ['/api/debts', ids.debt],
        ['/api/remainder-split', ids.split],
        ['/api/targets', ids.target],
        ['/api/phases', ids.racePhase],
        ['/api/spendings', ids.spend],
      ]) {
        if (!id) continue
        await cleanupStep(`DELETE ${path}/:id`, async () => {
          const d = await api('DELETE', `${path}/${id}`)
          ok(d.status === 204, `DELETE ${path}/:id → ${d.status}`)
        })
      }
      // after the marker phase is gone, so the restored open phase does not overlap it
      for (const p of ids.openPhases ?? []) {
        const { id, ...rest } = p
        await cleanupStep(`restore open phase ${p.label}`, async () => {
          const r = await api('PUT', `/api/phases/${id}`, rest)
          ok(r.status === 200 && r.json.to === null, `restore open phase ${p.label} → ${r.status}`)
        })
      }
      // Every remaining step on its own (review 21): one that throws never skips the next.
      await cleanupStep('marker check', async () => {
        const again = await api('GET', '/api/state')
        const left = Object.values(again.json ?? {})
          .flatMap((v) => (Array.isArray(v) ? v : []))
          .filter((x) => JSON.stringify(x).includes(MARK))
        ok(
          again.status === 200 && left.length === 0,
          `no marker rows left (${again.status}, ${left.length})`,
        )
      })
      await cleanupStep('settings restore', async () => {
        const s = await api('PUT', '/api/settings', ids.settings)
        ok(s.status === 200, `settings restored → ${s.status}`)
      })
      await cleanupStep('living restore', async () => {
        const l = await api('PUT', '/api/living', ids.living)
        ok(l.status === 200, `living restored → ${l.status}`)
      })
    }
  }
} catch (e) {
  threw(e)
  if (phase === 'create') await rollback()
}

console.log(failures() === 0 ? `\nALL PASS (${phase})` : `\n${failures()} FAILED (${phase})`)
process.exit(failures() === 0 ? 0 : 1)
