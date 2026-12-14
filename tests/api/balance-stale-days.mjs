// API check for spec 029 R-2, D-2 (0.2.1): the settings' balanceStaleDays — a whole number of days, 0 or more, stored and
// read back; left out of the body, the saved value stays (as every client before 0.2.1 sends it); anything else is
// refused with 400 and leaves the saved value.
//   BASE=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node tests/api/balance-stale-days.mjs
// A is the test account. Its settings are put back as they were in `finally`. Run it on the throwaway test server only.
// Exit code 0 only when every check passed.
import { arm, cleanupStep, disarm, failures, ok, threw } from './lib/check.mjs'

const BASE = process.env.BASE ?? 'http://localhost:15174'

let cookie = ''
async function A(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const set = res.headers.getSetCookie?.() ?? []
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ')
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: res.status, json }
}
const sa = await A('POST', '/api/auth/sign-in/email', {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
})
ok(sa.status === 200, `sign-in A ${sa.status}`)
if (failures()) process.exit(1)

const settings = async () => (await A('GET', '/api/state')).json.settings
const original = await settings()
ok(
  Number.isInteger(original.balanceStaleDays),
  `the state answers balanceStaleDays (${original.balanceStaleDays})`,
)
const { balanceStaleDays: _d, ...withoutDays } = original
arm()
try {
  for (const n of [12, 0, 400]) {
    const r = await A('PUT', '/api/settings', { ...original, balanceStaleDays: n })
    ok(
      r.status === 200 && r.json.balanceStaleDays === n,
      `${n} days → ${r.status}, answered ${r.json?.balanceStaleDays}`,
    )
    ok((await settings()).balanceStaleDays === n, `${n} reads back`)
  }
  // left out: the saved value stays (a body without the field, as every client before 0.2.1 sends)
  const kept = await A('PUT', '/api/settings', withoutDays)
  ok(kept.status === 200, `a body without balanceStaleDays → ${kept.status}`)
  ok((await settings()).balanceStaleDays === 400, 'left out, the saved 400 stays')
  for (const [label, v] of [
    ['−1', -1],
    ['1.5', 1.5],
    ['a string', '7'],
    ['null', null],
    ['past the integer limit', 2_147_483_648],
  ]) {
    const r = await A('PUT', '/api/settings', { ...original, balanceStaleDays: v })
    ok(r.status === 400, `${label} → ${r.status} (want 400)`)
  }
  ok((await settings()).balanceStaleDays === 400, 'a refused value leaves the saved one')
} catch (e) {
  threw(e)
} finally {
  disarm()
  await cleanupStep('put the settings back', async () => {
    const r = await A('PUT', '/api/settings', original)
    ok(r.status === 200, `settings put back → ${r.status}`)
    ok(
      (await settings()).balanceStaleDays === original.balanceStaleDays,
      'balanceStaleDays as it was',
    )
  })
}
console.log(failures() ? `FAILED: ${failures()} check(s)` : 'ALL PASS')
process.exit(failures() ? 1 : 0)
