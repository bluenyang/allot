// API check for spec 019 S-32…S-37 (0.1.10-rc.2, W-20, the user's model of the money flow 2026-12-01: income, allotment
// and outgo cards). Fake data only; U is made here and deleted at the end.
//   node tests/api/w20.mjs api|cards|targets   (any test server: :15174, or the disposable stack; api = both parts)
//   bash scripts/test-server/disposable.sh <log> node tests/api/w20.mjs migration   (writes the database directly)
//   cards      /api/outgo-cards: create, read in /api/state, update, delete, one change set each that reverts; a deposit
//              card keeps no items; the user's two rules — an item already in another card (400 outgoItemTaken) and an
//              item with its own paying account in a card of another account (400 outgoItemAccount) — refused with
//              nothing saved, on POST, PUT and an MCP proposal; deleting a subscription / living item / spending / card
//              takes it out of its card, deleting an account or an income deletes the cards attached to it (never
//              refused); the MCP get_allocation lists the cards with their items' names
//   targets    a target with no account is refused (400 targetNeedsAccount) on POST, on PUT that clears it and in a
//              batch; a body that leaves accountId out keeps the saved one; other writes are taken as before
//   migration  0063 on data as it was before W-20 (see the part's own comment)
// Exit 0 only if every check passed.

import { ok, failures, arm, threw, disarm, cleanupStep } from './lib/check.mjs'
import { cardsPart } from './w20/cards.mjs'
import { part, sql, PASS, made, A, U } from './w20/context.mjs'
import { migration } from './w20/migration.mjs'
import { targetsPart } from './w20/targets.mjs'

let mainErr = null
try {
  const sa = await A.signIn(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD)
  ok(sa.status === 200, `admin sign-in ${sa.status}`)
  if (failures()) process.exit(1)
  arm()
  const email = `w20-u-${Date.now()}@example.com`
  const cu = await A('POST', '/api/auth/admin/create-user', {
    email,
    password: PASS,
    name: 'W20 u',
    role: 'user',
  })
  ok(cu.status === 200, `create u → ${cu.status}`)
  made.push({ id: cu.json.user.id, email })
  ok((await U.signIn(email, PASS)).status === 200, 'u signs in')
  if (part === 'migration') await migration()
  else {
    if (part !== 'targets') await cardsPart()
    if (part !== 'cards') await targetsPart()
  }
} catch (e) {
  mainErr = e
  threw(e)
} finally {
  disarm()
  for (const u of made)
    await cleanupStep(`delete ${u.email}`, async () => {
      const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
      ok(r.status === 204, `cleanup: delete ${u.email} → ${r.status}`)
    })
  await sql?.end()
}
console.log(failures() ? `${failures()} FAILED` : 'all checks passed')
process.exit(failures() || mainErr ? 1 : 0)
