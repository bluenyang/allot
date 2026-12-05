// Idempotent FAKE data for the test account on a throwaway server (:15174, or the disposable API of disposable.sh on :15184; lib.mjs refuses any other), so the E2E
// find what they assume: settings and living costs, one target of each kind (each with an account), a subscription with a
// plan change, a phase covering the current month with an amount for the fixed target, a check item.
// Every row is made up and named "Seed ..."; a row is created only if it is missing, so a second
// run changes nothing. It never changes or removes a row it did not create (settings and living
// costs are written only while they are still zero; the Seed phase gets the Seed Fixed target's amount when it has none;
// the living item 0063 made from the old Seed Fixed target goes; a living, subscriptions or remainder target with no
// account gets the seed's account of its kind).
//   BASE=http://127.0.0.1:15174 ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/test-server/seed.mjs
import { connect, rowName } from './lib.mjs'

const { api, state } = await connect()
const st = await state()
let bad = 0
let made = 0
const report = (what, r, want) => {
  const ok = want.includes(r.status)
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${what} -> ${r.status}${ok ? '' : ` ${JSON.stringify(r.json)}`}`,
  )
  if (!ok) bad++
  return r
}
const create = async (what, path, body) => {
  made++
  return report(`create ${what}`, await api('POST', path, body), [201])
}
const has = (list, name) => (list ?? []).some((x) => rowName(x) === name)

const now = new Date()
const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
const next = new Date(now.getFullYear(), now.getMonth() + 1, 5)
const nextDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-05`

// settings and living costs: only while the account has none
if (!st.settings || st.settings.netPay === 0) {
  made++
  report(
    'set settings',
    await api('PUT', '/api/settings', {
      netPay: 3_000_000,
      fxRate: 1400,
      fxBuffer: 3,
      payDay: 25,
      transferDay: 25,
      billingDay: 10,
      subRound: 1000,
    }),
    [200],
  )
}
if (!st.living || (st.living.food === 0 && st.living.transit === 0 && st.living.allowance === 0)) {
  made++
  report(
    'set living costs',
    await api('PUT', '/api/living', { food: 300_000, transit: 60_000, allowance: 200_000 }),
    [200],
  )
}

// targets: one of each kind (the remainder is unique), the fixed one by name; each sends to an account of its own
// (spec 019 S-34: a target is linked to an account), made here when it is missing
const targets = [...(st.targets ?? [])]
const accounts = [...(st.accounts ?? [])]
const accountFor = async (name) => {
  const have = accounts.find((a) => rowName(a) === name)
  if (have) return have.id
  const r = await create(`account ${name}`, '/api/accounts', {
    name,
    role: '',
    inflow: '',
    outflow: '',
  })
  if (r.json?.id) accounts.push(r.json)
  return r.json?.id
}
for (const [kind, name] of [
  ['living', 'Seed Living'],
  ['subscriptions', 'Seed Subscriptions'],
  ['remainder', 'Seed Remainder'],
  ['fixed', 'Seed Fixed'],
]) {
  const exists = kind === 'fixed' ? has(targets, name) : targets.some((t) => t.kind === kind)
  if (exists) continue
  const accountId = await accountFor(`${name} account`)
  const r = await create(`target ${name}`, '/api/targets', { name, kind, accountId })
  if (r.json?.id) targets.push({ ...r.json, kind, name })
}

// rc2-15d: the account's living, subscriptions and remainder targets that have no account (left so by 0063, S-34's dashed
// cards) get the seed's account of their kind, so the E2E that borrow them and put them back (makeW18Data, makeW20Data)
// can save them (S-34: a target sends to an account). Only the account link changes.
for (const t of (st.targets ?? []).filter(
  (x) => !x.accountId && ['living', 'subscriptions', 'remainder'].includes(x.kind),
)) {
  const accountId = await accountFor(`Seed ${t.kind[0].toUpperCase()}${t.kind.slice(1)} account`)
  made++
  const { id, ...body } = t
  report(
    `link the ${t.kind} target ${rowName(t)} to an account`,
    await api('PUT', `/api/targets/${id}`, { ...body, accountId }),
    [200],
  )
}

// rc2-15d: migration 0063 moved the old Seed Fixed target (no account) into a living item 'Seed Fixed' in the pay account's
// regular card; the target above sends that money now, so the copy would count it twice (the living sum, 이 달 지출). The
// copy goes, with a card that held only it. Only rows named after the seed's own target; nothing else is touched.
for (const it of (st.livingItems ?? []).filter((x) => rowName(x) === 'Seed Fixed')) {
  for (const c of (st.outgoCards ?? []).filter((c) =>
    c.items?.some((i) => i.type === 'living' && i.id === it.id),
  )) {
    if (c.items.length === 1) {
      made++
      report(
        `delete the outgo card ${rowName(c)} that held only the moved Seed Fixed`,
        await api('DELETE', `/api/outgo-cards/${c.id}`),
        [204],
      )
    }
  }
  made++
  report(
    'delete the living item Seed Fixed that migration 0063 made from the old seed target',
    await api('DELETE', `/api/living-items/${it.id}`),
    [204],
  )
}

// a subscription and a plan change for it
let sub = (st.subscriptions ?? []).find((x) => rowName(x) === 'Seed Service')
if (!sub) {
  const r = await create('subscription Seed Service', '/api/subscriptions', {
    name: 'Seed Service',
    category: 'tool',
    plan: 'Seed plan',
    amount: 10_000,
    currency: 'KRW',
    vat: 0,
    cycle: 'monthly',
    status: 'active',
    nextDate,
    path: 'direct',
    verified: false,
  })
  sub = r.json
}
if (sub?.id && !has(st.planChanges, 'Seed plan change')) {
  await create('plan change Seed plan change', '/api/plan-changes', {
    subId: sub.id,
    effective: nextDate,
    to: { amount: 12_000 },
    note: 'Seed plan change',
  })
}

// a phase covering the current month (open-ended), with an amount for the fixed target
const covers = (p) => p.from <= ym && (p.to === null || p.to >= ym)
const fixed = targets.find((t) => t.name === 'Seed Fixed' && t.kind === 'fixed')
if (!(st.phases ?? []).some(covers)) {
  await create('phase Seed phase', '/api/phases', {
    label: 'Seed',
    name: 'Seed phase',
    from: '2000-01',
    to: null,
    amounts: fixed?.id ? { [fixed.id]: 100_000 } : {},
  })
} else {
  // rc2-15d: the seed's own phase with no amount for the Seed Fixed target (made again after migration 0063 moved the
  // old one, whose amount went with it) gets it, so the fixed target has money this month again
  const seedPhase = (st.phases ?? []).find((p) => covers(p) && rowName(p) === 'Seed phase')
  if (seedPhase && fixed?.id && seedPhase.amounts?.[fixed.id] === undefined) {
    made++
    const { id, ...body } = seedPhase
    report(
      'give the Seed Fixed target its amount in Seed phase',
      await api('PUT', `/api/phases/${id}`, {
        ...body,
        amounts: { ...(seedPhase.amounts ?? {}), [fixed.id]: 100_000 },
      }),
      [200],
    )
  }
}

// a check item
if (!has(st.checks, 'Seed check item'))
  await create('check Seed check item', '/api/checks', { text: 'Seed check item', done: false })

console.log(`${made} row(s) written`)
process.exit(bad ? 1 : 0)
