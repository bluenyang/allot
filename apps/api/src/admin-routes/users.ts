import { and, count, eq, ne, sql } from 'drizzle-orm'
import { Hono, type Context } from 'hono'

import { logAdmin } from '../admin'
import type { AppEnv } from '../app-env'
import { body } from '../body'
import { forgetUserKey } from '../crypto/keys'
import * as a from '../db/auth-schema'
import { db, type Db } from '../db/client'
import { OWNED } from '../db/owned'
import * as t from '../db/schema'
import { lockFor, setUser } from '../db/scope'
import { m, msg, MsgError, type Msg } from '../messages'
import * as v from '../validation'
import { uidOf } from './common'

export const userRoutes = new Hono<AppEnv>()

// ── Changes that can take away an admin: role, ban, delete (review 1, R3) ──
// The check ("not the last active admin", "not yourself") and the change run in one transaction
// under one advisory lock, so two admins demoting each other at the same moment cannot both pass.
// Better Auth's set-role and ban-user are closed (server/admin.ts) so these are the only ways.

class Refused extends MsgError {
  constructor(
    public status: 400 | 404 | 409,
    ref: Msg,
    public path?: string,
  ) {
    super(ref)
  }
}

/** Run `fn` with the admin lock held, in one transaction. */
function underAdminLock<R>(fn: (q: Db) => Promise<R>): Promise<R> {
  return db.transaction(async (tx) => {
    const q = tx as unknown as Db
    await q.execute(sql`select pg_advisory_xact_lock(hashtext('allot:admins'))`)
    return fn(q)
  })
}

async function targetOf(q: Db, id: string) {
  const [u] = await q
    .select({
      id: a.user.id,
      email: a.user.email,
      role: a.user.role,
      banned: a.user.banned,
      status: a.user.status,
    })
    .from(a.user)
    .where(eq(a.user.id, id))
  if (!u) throw new Refused(404, m('userMissing'))
  return u
}

/** Refuse when `u` is an active admin and no other active admin would remain. */
async function keepAnAdmin(
  q: Db,
  u: { id: string; role: string; banned: boolean; status: string },
  why: 'lastAdminDemote' | 'lastAdminBan' | 'lastAdminDelete',
) {
  if (u.role !== 'admin' || u.banned || u.status !== 'active') return
  const [r] = await q
    .select({ n: count() })
    .from(a.user)
    .where(
      and(
        eq(a.user.role, 'admin'),
        eq(a.user.banned, false),
        eq(a.user.status, 'active'),
        ne(a.user.id, u.id),
      ),
    )
  if ((r?.n ?? 0) === 0) throw new Refused(409, m(why))
}

const refusal = (c: Context<AppEnv>, e: unknown) => {
  if (e instanceof Refused)
    return c.json({ error: msg(c, e.ref), ...(e.path ? { path: e.path } : {}) }, e.status)
  throw e
}

userRoutes.post('/users/:id/role', body(v.userRole), async (c) => {
  const target = c.req.param('id')
  const { role } = c.req.valid('json')
  try {
    await underAdminLock(async (q) => {
      const u = await targetOf(q, target)
      if (u.role === role) return
      if (role === 'user') await keepAnAdmin(q, u, 'lastAdminDemote')
      await q.update(a.user).set({ role, updatedAt: new Date() }).where(eq(a.user.id, target))
    })
  } catch (e) {
    return refusal(c, e)
  }
  logAdmin(uidOf(c), `set-role ${role}`, target)
  return c.json({ ok: true })
})

userRoutes.post('/users/:id/ban', body(v.userBan), async (c) => {
  const target = c.req.param('id')
  const me = uidOf(c)
  if (target === me) return c.json({ error: msg(c, 'selfBan') }, 409)
  try {
    await underAdminLock(async (q) => {
      const u = await targetOf(q, target)
      await keepAnAdmin(q, u, 'lastAdminBan')
      await q
        .update(a.user)
        .set({
          banned: true,
          banReason: c.req.valid('json').reason ?? null,
          banExpires: null,
          updatedAt: new Date(),
        })
        .where(eq(a.user.id, target))
      await q.delete(a.session).where(eq(a.session.userId, target)) // signed out everywhere, now
    })
  } catch (e) {
    return refusal(c, e)
  }
  logAdmin(me, 'ban-user', target)
  return c.json({ ok: true })
})

userRoutes.delete('/users/:id', body(v.userDelete), async (c) => {
  const target = c.req.param('id')
  const me = uidOf(c)
  if (target === me) return c.json({ error: msg(c, 'selfDelete') }, 409)
  try {
    await underAdminLock(async (q) => {
      const u = await targetOf(q, target)
      await keepAnAdmin(q, u, 'lastAdminDelete')
      if (c.req.valid('json').confirmEmail.toLowerCase() !== u.email.toLowerCase()) {
        throw new Refused(400, m('confirmEmail'), 'confirmEmail')
      }
      // Every row of the user (children first), then the account; sessions and logins cascade.
      await setUser(q, target)
      await lockFor(q, 'data', target) // a proposal cannot apply while the data goes
      for (const table of [...OWNED].reverse())
        await q.delete(table).where(eq(table.userId, target))
      await q.delete(t.changeLog).where(eq(t.changeLog.userId, target))
      await q.delete(t.changeSet).where(eq(t.changeSet.userId, target))
      await q.delete(t.userKey).where(eq(t.userKey.userId, target))
      await q.delete(a.apikey).where(eq(a.apikey.referenceId, target))
      await q.delete(a.user).where(eq(a.user.id, target))
    })
  } catch (e) {
    return refusal(c, e)
  }
  forgetUserKey(target)
  logAdmin(me, 'delete-user', target)
  return c.body(null, 204)
})
