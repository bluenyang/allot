// API check for spec 009 W-3 (V-4, V-5, V-6, V-7, V-8, V-9 at the function level): proposals, previews,
// the fingerprint, expiry, revoked keys, revert, isolation. Runs against the database of the dev stack
// with two fresh users and removes everything it made (the way the admin "delete user" does).
//   docker exec -w /app allot-dev-api-1 pnpm exec tsx tests/api/proposals.ts

import { eq, sql } from 'drizzle-orm'

import * as a from '../../apps/api/src/db/auth-schema'
import { sqlClient, db } from '../../apps/api/src/db/client'
import { OWNED } from '../../apps/api/src/db/owned'
import * as t from '../../apps/api/src/db/schema'
import { asUser } from '../../apps/api/src/db/scope'
import { failed, made, markFailed } from './proposals/context'
import { proposeApplyConfirm } from './proposals/propose-apply-confirm'
import { revertIsolation } from './proposals/revert-isolation'
import { staleExpiryLocks } from './proposals/stale-expiry-locks'

try {
  const S = {}
  await proposeApplyConfirm(S)
  await staleExpiryLocks(S)
  await revertIsolation(S)
} catch (e) {
  console.log(`FAIL ${(e as Error).stack}`)
  markFailed()
} finally {
  for (const uid of made) {
    await sqlClient`delete from apikey where reference_id = ${uid}`
    await asUser(uid, async (q) => {
      for (const table of [...OWNED].reverse()) await q.delete(table).where(eq(table.userId, uid))
      await q.delete(t.changeLog).where(eq(t.changeLog.userId, uid))
      await q.delete(t.changeSet).where(eq(t.changeSet.userId, uid))
    })
    await db.delete(a.user).where(eq(a.user.id, uid))
  }
  void sql
  await sqlClient.end()
}
process.exit(failed ? 1 : 0)
