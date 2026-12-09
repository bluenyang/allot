// API check for spec 008 V-4 (authentication), V-5 (isolation) and V-6 (tools) of the MCP endpoint.
//   docker compose -f docker/compose.dev.yaml restart api      (the failure limit is in memory: start clean)
//   docker compose -f docker/compose.dev.yaml exec -T -e BASE=http://127.0.0.1:3000 api node tests/api/mcp.mjs auth
// Run it inside the api container of the dev stack (DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD). A is
// ADMIN_EMAIL; the other users are created here and deleted at the end. Keys for these checks are
// written straight into the `apikey` table in the form the plugin stores them (the way a key made
// on the screen looks in the database: SHA-256 base64url of the key); making keys through the
// screen's API is tests/api/api-keys.mjs. No raw key is printed or written anywhere.
//   isolation  V-5: users A and B each put marked data in; A's key calls all twelve read tools and nothing of B shows, and back.
//   tools      V-6: tools/list (twelve, read-only; get_income: spec 014 S-10), get_overview for this month and three months on against calc.ts,
//              get_budget and list_accounts against calc.ts (spec 013 S-10), an unknown tool and bad arguments, list_changes paging;
//              spec 013 rev 1: search against src/lib/search.ts, list_notifications against calc.ts, list_changes since/until,
//              the month adjustments and maturity schedule in get_budget (S-14, S-15, S-18..S-20).
//   write      spec 009 V-3…V-9 through the tools: scope, proposals, previews, apply, confirmation methods,
//              stale / expired / revoked, revert, isolation (a fresh user W; keys are made through the API);
//              spec 013 S-10: living items, accounts, cards, a balance record and a buffer use proposed, confirmed, read back and reverted;
//              spec 013 S-14: a month adjustment proposed, applied, read back in get_overview and get_budget (this month only), deleted.
//   auth       V-4: every refusal is the same 401, the per-address limit (21st failure → 429), the per-key
//              limit, a session or a key on the wrong path, GET, a big body, a foreign Origin.
//              Ends by exhausting the address limit: restart the api before the next mode.
// Exit 0 only if every check passed. The login rate limit (5/min) is respected: one sign-in per user.
import { arm, threw, disarm, cleanupStep, failures } from './lib/check.mjs'
import { authMode } from './mcp/auth.mjs'
import { mode, cleanups, sql, A, made } from './mcp/context.mjs'
import { isolationMode } from './mcp/isolation.mjs'
import { toolsMode } from './mcp/tools.mjs'
import { writeMode } from './mcp/write.mjs'

arm()
try {
  if (mode === 'write') await writeMode()
  else if (mode === 'auth') await authMode()
  else if (mode === 'isolation') await isolationMode()
  else await toolsMode()
} catch (e) {
  threw(e)
} finally {
  disarm() // the cleanup's own checks only report; each step runs even when one before it threw
  for (const f of cleanups) await cleanupStep('a registered cleanup', f)
  await cleanupStep("delete the 'v4' keys", async () => {
    await sql`delete from apikey where name = 'v4'`
  })
  for (const u of made) {
    await cleanupStep(`delete ${u.email}`, async () => {
      const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
      return r.status === 204 ? undefined : r.status
    })
  }
  await cleanupStep('close the database connection', async () => {
    await sql.end()
  })
}
console.log(failures() ? `${failures()} FAILED` : 'all checks passed')
process.exit(failures() ? 1 : 0)
