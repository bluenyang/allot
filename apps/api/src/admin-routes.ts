// Admin API (spec 006 S-3, S-5, S-8), behind the session check in app.ts and an active-admin check:
//   GET    /api/admin/providers       login methods: values, where each came from, problems
//                                     (client secrets only as { secretSet })
//   PUT    /api/admin/providers/:id   change what env does not set; the auth instance is rebuilt
//   POST   /api/admin/users/:id/role  { role }       — never the last active admin to 'user'
//   POST   /api/admin/users/:id/ban   { reason? }    — not yourself, never the last active admin
//   DELETE /api/admin/users/:id       { confirmEmail } — an account and all its data
//   GET    /api/admin/password-policy   { policy, stored } (spec 013 S-24; nothing stored = the default)
//   PUT    /api/admin/password-policy   the whole policy (S-26 ranges); turning the lockout off deletes the counts
//   GET    /api/admin/oauth           { enabled, source, locked, possible } (spec 015 S-10; env ALLOT_OAUTH_ENABLED locks it)
//   PUT    /api/admin/oauth           { enabled } — off refuses every OAuth token from that moment
//   GET    /api/admin/login-locks       emails locked now, with until (A-37)
//   DELETE /api/admin/login-locks/:email  unlock one
// Listing, creation, approval, unban, passwords and sessions go through Better Auth's admin
// plugin at /api/auth/admin/* (guarded in server/admin.ts).
import { Hono } from 'hono'

import { isActiveAdmin } from './admin'
import { uidOf } from './admin-routes/common'
import { policyRoutes } from './admin-routes/policies'
import { providerRoutes } from './admin-routes/providers'
import { userRoutes } from './admin-routes/users'
import type { AppEnv } from './app-env'
import { msg } from './messages'

export const adminRoutes = new Hono<AppEnv>()

// Checked against the database on every request, not the session's copy of the user.
adminRoutes.use('*', async (c, next) => {
  if (!(await isActiveAdmin(uidOf(c)))) return c.json({ error: msg(c, 'adminOnly') }, 403)
  await next()
})

adminRoutes.route('/', providerRoutes)
adminRoutes.route('/', policyRoutes)
adminRoutes.route('/', userRoutes)
