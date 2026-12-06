import { and, eq, inArray } from 'drizzle-orm'

import * as a from '../db/auth-schema'
import { db, type Db } from '../db/client'
import { allotScopeOf, appName, oauthOn, scopesCanWrite } from '../oauth'
import { type Source } from './types'

// ── Keys ──
interface LiveKey {
  id: string
  name: string
}

/** Is the key on, not expired and with the write scope? */
function keyCanWrite(k: {
  enabled: boolean | null
  expiresAt: Date | null
  permissions: string | null
}): boolean {
  if (k.enabled === false) return false
  if (k.expiresAt && k.expiresAt.getTime() <= Date.now()) return false
  let perms: { mcp?: string[] } = {}
  try {
    perms = JSON.parse(k.permissions ?? '{}') as typeof perms
  } catch {
    /* no scope */
  }
  return !!perms.mcp?.includes('write')
}

/** The key, when it can still be used to apply a proposal of `uid`: it exists, is on, has not expired and may write. */
async function liveKeys(uid: string, ids: string[]): Promise<Map<string, LiveKey>> {
  if (!ids.length) return new Map()
  const rows = await db
    .select()
    .from(a.apikey)
    .where(and(eq(a.apikey.referenceId, uid), inArray(a.apikey.id, ids)))
  const live = new Map<string, LiveKey>()
  for (const k of rows) if (keyCanWrite(k)) live.set(k.id, { id: k.id, name: k.name ?? '' })
  return live
}

/**
 * spec 015 S-9: the apps connected with OAuth whose connection can still apply a proposal of `uid`: external app
 * connections are on, and the user's consent for that app is there with a write permission.
 */
async function liveApps(
  q: Db,
  uid: string,
  ids: string[],
  lock = false,
  mayApply = false,
): Promise<Map<string, LiveKey>> {
  if (!ids.length || !oauthOn()) return new Map()
  const query = q
    .select({
      clientId: a.oauthConsent.clientId,
      scopes: a.oauthConsent.scopes,
      name: a.oauthClient.name,
    })
    .from(a.oauthConsent)
    .innerJoin(a.oauthClient, eq(a.oauthClient.clientId, a.oauthConsent.clientId))
    .where(and(eq(a.oauthConsent.userId, uid), inArray(a.oauthConsent.clientId, ids)))
  const rows = lock ? await query.for('share', { of: a.oauthConsent }) : await query
  const live = new Map<string, LiveKey>()
  // mayApply: the app applies a chat proposal itself, so its connection must still confirm in the chat (review 1 R1-1)
  for (const r of rows)
    if (mayApply ? allotScopeOf(r.scopes) === 'allot:apply' : scopesCanWrite(r.scopes))
      live.set(r.clientId, { id: r.clientId, name: appName(r) })
  return live
}

/** Which of these proposals can still be applied with what made them (key or app), as `source:id`. */
export async function liveSources(
  uid: string,
  rows: { keyId: string; sourceKind: string }[],
): Promise<Set<string>> {
  const ids = (s: Source) => [
    ...new Set(rows.filter((r) => r.sourceKind === s).map((r) => r.keyId)),
  ]
  const keys = await liveKeys(uid, ids('api_key'))
  const apps = await liveApps(db, uid, ids('oauth'))
  return new Set([
    ...[...keys.keys()].map((k) => `api_key:${k}`),
    ...[...apps.keys()].map((k) => `oauth:${k}`),
  ])
}
export const sourceKey = (r: { keyId: string; sourceKind: string }) => `${r.sourceKind}:${r.keyId}`

/** Is a verified key's owner active and not banned? Read in the transaction and locked (FOR SHARE) until it ends. */
export async function accountUsable(q: Db, uid: string): Promise<boolean> {
  const [u] = await q
    .select({ status: a.user.status, banned: a.user.banned, banExpires: a.user.banExpires })
    .from(a.user)
    .where(eq(a.user.id, uid))
    .for('share')
  if (!u || u.status !== 'active') return false
  return !(u.banned && (!u.banExpires || u.banExpires.getTime() > Date.now()))
}

/** The key of a proposal, when it can still apply it, read in the transaction and locked (FOR SHARE) until it ends. */
async function keyFor(q: Db, uid: string, keyId: string): Promise<LiveKey | null> {
  const [k] = await q
    .select()
    .from(a.apikey)
    .where(and(eq(a.apikey.referenceId, uid), eq(a.apikey.id, keyId)))
    .for('share')
  return k && keyCanWrite(k) ? { id: k.id, name: k.name ?? '' } : null
}

/** What made a proposal (its key, or its app's connection: spec 015 S-9), when it can still apply it; locked as keyFor. */
export async function sourceFor(
  q: Db,
  uid: string,
  p: { keyId: string; sourceKind: string },
  byApp = false,
): Promise<LiveKey | null> {
  if (p.sourceKind === 'oauth')
    return (await liveApps(q, uid, [p.keyId], true, byApp)).get(p.keyId) ?? null
  return keyFor(q, uid, p.keyId)
}
