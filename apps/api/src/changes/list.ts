import { and, desc, eq, gte, inArray, lt, or } from 'drizzle-orm'

import type { Db } from '../db/client'
import * as t from '../db/schema'

// ── Listing ──
/** A page cursor: the last set shown (its time and id; sets are ordered by both). */
export interface Cursor {
  at: string
  id: string
}

/** A period of the history (spec 013 S-18): `since` and `until` are ISO times, either may be left out. */
export interface Period {
  since?: string
  until?: string
}

export async function listSets(
  q: Db,
  uid: string,
  before: Cursor | undefined,
  limit: number,
  period: Period = {},
) {
  const cs = t.changeSet
  const mine = and(
    eq(cs.userId, uid),
    period.since ? gte(cs.at, period.since) : undefined,
    period.until ? lt(cs.at, period.until) : undefined,
  )!
  const where = before
    ? and(mine, or(lt(cs.at, before.at), and(eq(cs.at, before.at), lt(cs.id, before.id))))
    : mine
  const sets = await q.select().from(cs).where(where).orderBy(desc(cs.at), desc(cs.id)).limit(limit)
  return withLogs(q, uid, sets)
}

export async function getSet(q: Db, uid: string, id: string) {
  const sets = await q
    .select()
    .from(t.changeSet)
    .where(and(eq(t.changeSet.userId, uid), eq(t.changeSet.id, id)))
  return (await withLogs(q, uid, sets))[0] ?? null
}

async function withLogs(q: Db, uid: string, sets: (typeof t.changeSet.$inferSelect)[]) {
  if (!sets.length) return []
  const logs = await q
    .select()
    .from(t.changeLog)
    .where(
      and(
        eq(t.changeLog.userId, uid),
        inArray(
          t.changeLog.setId,
          sets.map((s) => s.id),
        ),
      ),
    )
    .orderBy(t.changeLog.id)
  return sets.map(({ userId: _u, ...s }) => ({
    ...s,
    changes: logs.filter((l) => l.setId === s.id).map(({ userId: _l, setId: _s, ...l }) => l),
  }))
}

// ── Retention (S-4) ──
/** Delete this user's sets older than `days` (their logs cascade). Not recorded as a set. */
export async function pruneSets(q: Db, uid: string, days: number) {
  const cut = new Date(Date.now() - days * 86_400_000).toISOString()
  const gone = await q
    .delete(t.changeSet)
    .where(and(eq(t.changeSet.userId, uid), lt(t.changeSet.at, cut)))
    .returning({ id: t.changeSet.id })
  return gone.length
}
