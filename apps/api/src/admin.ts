// Admin (spec 006 S-3, S-8). User management uses Better Auth's admin plugin; the rules it does
// not know are enforced here, in a before-hook on its paths:
//   - impersonation and remove-user are closed (remove-user would half-delete: sessions and
//     accounts first, then the user row fails on the data's restrict foreign keys)
//   - set-role and ban-user are closed: server/admin-routes.ts does them, checking "not the last
//     active admin" and "not yourself" in the same locked transaction as the change
//   - update-user may only change the name, or approve (status → active)
//   - create-user takes no extra data; new accounts are active and admitted by the admin
// The admin never reads another user's data tables: only `user` account columns and the
// login-method settings. Every admin action is logged as one line (actor, action, target).
import { APIError, getSessionFromCtx } from 'better-auth/api'
import { and, count, eq, inArray, or, sql } from 'drizzle-orm'

import * as a from './db/auth-schema'
import { db } from './db/client'
import { langOfCtx, text, type Lang, type MsgKey } from './messages'
import { oidcAccountKey } from './providers'

// set-role and ban-user live in server/admin-routes.ts, where the last-admin check and the change
// share one locked transaction (review 1, R3).
export const ADMIN_CLOSED_PATHS = [
  '/admin/impersonate-user',
  '/admin/stop-impersonating',
  '/admin/remove-user',
  '/admin/set-role',
  '/admin/ban-user',
]

const bad = (code: string, key: MsgKey, lang: Lang) =>
  APIError.from('BAD_REQUEST', { code, message: text(lang, key) })

type Ctx = { path: string; body?: unknown; context: unknown; headers?: Headers; request?: Request }
const bodyOf = (ctx: Ctx) => (ctx.body ?? {}) as Record<string, unknown>

/** Before-hook part for /admin/* paths. */
export async function guardAdminPath(ctx: Ctx) {
  if (!ctx.path.startsWith('/admin/')) return
  if (ADMIN_CLOSED_PATHS.includes(ctx.path))
    throw APIError.from('NOT_FOUND', { code: 'NOT_FOUND', message: 'Not found' })
  const b = bodyOf(ctx)
  const lang = langOfCtx(ctx)
  const me = (await getSessionFromCtx(ctx as never).catch(() => null))?.user.id
  // Not an admin: the plugin refuses with 403; checking anything first would tell them about the target.
  if (!me || !(await isActiveAdmin(me))) return
  switch (ctx.path) {
    case '/admin/update-user': {
      const data = (b.data ?? {}) as Record<string, unknown>
      const keys = Object.keys(data)
      if (!keys.length || keys.some((k) => k !== 'name' && k !== 'status'))
        throw bad('FIELD_NOT_ALLOWED', 'adminFieldsOnly', lang)
      if ('status' in data && data.status !== 'active')
        throw bad('FIELD_NOT_ALLOWED', 'adminStatusOnly', lang)
      if (
        'name' in data &&
        (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 100)
      )
        throw bad('BAD_NAME', 'badName', lang)
      break
    }
    case '/admin/create-user': {
      if (b.data !== undefined) throw bad('FIELD_NOT_ALLOWED', 'extraFields', lang)
      if (b.role !== undefined && b.role !== 'admin' && b.role !== 'user')
        throw bad('BAD_ROLE', 'badRole', lang)
      break
    }
  }
}

/** After-hook part: a reset password ends the user's sessions; every admin action is logged. */
export async function afterAdminPath(ctx: Ctx & { context: { returned?: unknown } }) {
  if (!ctx.path.startsWith('/admin/')) return
  const returned = ctx.context.returned
  if (
    returned instanceof Error ||
    (returned &&
      typeof returned === 'object' &&
      'status' in returned &&
      typeof (returned as { status: unknown }).status === 'number' &&
      (returned as { status: number }).status >= 400)
  )
    return
  const b = bodyOf(ctx)
  const target = typeof b.userId === 'string' ? b.userId : undefined
  if (ctx.path === '/admin/set-user-password' && target) {
    await db.delete(a.session).where(eq(a.session.userId, target))
  }
  if (
    [
      '/admin/list-users',
      '/admin/get-user',
      '/admin/list-user-sessions',
      '/admin/has-permission',
    ].includes(ctx.path)
  )
    return
  const me = (await getSessionFromCtx(ctx as never).catch(() => null))?.user.id ?? 'unknown'
  const createdId = (returned as { user?: { id?: unknown } } | undefined)?.user?.id
  logAdmin(
    me,
    ctx.path.slice('/admin/'.length),
    target ?? (typeof createdId === 'string' ? createdId : '-'),
  )
}

export function logAdmin(actor: string, action: string, target: string) {
  console.log(`admin: ${action} by ${actor} target ${target}`)
}

/**
 * Can the password login be off? Only if some active admin has a linked login on one of the
 * given external providers (spec 006 S-11), so an admin can still get in. An OIDC login counts
 * only if it belongs to `oidcIssuer`, the issuer that will be in use: OIDC account keys start
 * with their issuer, and a link made at another issuer does not sign in (review 1, R4).
 */
export async function adminCanSignInWithout(
  providers: string[],
  oidcIssuer?: string,
): Promise<boolean> {
  const others = providers.filter((p) => p !== 'oidc')
  const oidc = providers.includes('oidc') && oidcIssuer ? oidcAccountKey(oidcIssuer, '') : undefined
  const which = [
    ...(others.length ? [inArray(a.account.providerId, others)] : []),
    ...(oidc
      ? [and(eq(a.account.providerId, 'oidc'), sql`starts_with(${a.account.accountId}, ${oidc})`)]
      : []),
  ]
  if (!which.length) return false
  const rows = await db
    .select({ n: count() })
    .from(a.account)
    .innerJoin(a.user, eq(a.user.id, a.account.userId))
    .where(
      and(
        or(...which),
        eq(a.user.role, 'admin'),
        eq(a.user.banned, false),
        eq(a.user.status, 'active'),
      ),
    )
  return (rows[0]?.n ?? 0) > 0
}

/** Is the session user an active admin? (data from the database, not the session cache) */
export async function isActiveAdmin(id: string): Promise<boolean> {
  const [u] = await db
    .select({ role: a.user.role, banned: a.user.banned, status: a.user.status })
    .from(a.user)
    .where(eq(a.user.id, id))
  return u?.role === 'admin' && !u.banned && u.status === 'active'
}
