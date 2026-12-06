import { randomUUID } from 'node:crypto'

import { and, eq, getTableName, type SQL } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'

import type { Db } from '../db/client'
import { OWNED, type OwnedTable } from '../db/owned'
import * as t from '../db/schema'
import { plain, same, stillAsLogged } from '../row-compare'

export type RowKey = Record<string, string>
export { same, stillAsLogged }
export type Row = Record<string, unknown>

/** Who made a set: the user, an AI key, the server itself (the daily rate refresh, spec 013 S-23) or an app connected with OAuth (spec 015 S-9). */
export interface Actor {
  kind: 'user' | 'api_key' | 'system' | 'oauth_app'
  id: string
}

/** One row change as the recorder saw it. */
export interface Collected {
  table: string
  key: RowKey
  op: 'insert' | 'update' | 'delete'
  before: Row | null
  after: Row | null
}

/**
 * Collects one request's row changes into one change set (created on the first change).
 * With `collect` (a preview, spec 009 S-3) nothing is stored: the changes are pushed to that list.
 */
export class Recorder {
  private setId: string | null = null
  constructor(
    private q: Db,
    private uid: string,
    private actor: Actor,
    private meta: {
      method: string
      path: string
      revertOf?: string
      actorLabel?: string
      proposalId?: string
    },
    private collect?: Collected[],
  ) {}

  get id() {
    return this.setId
  }

  async record(
    table: PgTable,
    key: RowKey,
    op: 'insert' | 'update' | 'delete',
    before: Row | null,
    after: Row | null,
  ) {
    if (op === 'update' && same(before, after)) return
    if (this.collect) {
      this.setId ??= 'preview'
      this.collect.push({
        table: getTableName(table),
        key,
        op,
        before: before ? plain(before) : null,
        after: after ? plain(after) : null,
      })
      return
    }
    if (!this.setId) {
      this.setId = randomUUID()
      await this.q.insert(t.changeSet).values({
        userId: this.uid,
        id: this.setId,
        actorKind: this.actor.kind,
        actorId: this.actor.id,
        method: this.meta.method,
        path: this.meta.path,
        revertOf: this.meta.revertOf ?? null,
        actorLabel: this.meta.actorLabel ?? null,
        proposalId: this.meta.proposalId ?? null,
      })
    }
    await this.q.insert(t.changeLog).values({
      userId: this.uid,
      setId: this.setId,
      tableName: getTableName(table),
      rowKey: key,
      op,
      before: before ? plain(before) : null,
      after: after ? plain(after) : null,
    })
  }
}

// ── Row keys ──
export const byName = new Map<string, OwnedTable>(OWNED.map((x) => [getTableName(x), x]))
const col = (table: PgTable, k: string) => (table as unknown as Record<string, PgColumn>)[k]!

/**
 * The key of a row in its table, without the owner (the owner is the user doing the request):
 * id, or phaseId+targetId (phase_amount), or nothing for the one-per-user rows (settings, living, preference).
 * So history keeps pointing at the right row when data moves to another account.
 */
export function keyOf(table: PgTable, row: Row): RowKey {
  if (table === t.phaseAmount)
    return { phaseId: String(row.phaseId), targetId: String(row.targetId) }
  if (table === t.livingPhaseAmount)
    return { phaseId: String(row.phaseId), itemId: String(row.itemId) }
  if (table === t.accountPhaseAmount)
    return { phaseId: String(row.phaseId), accountId: String(row.accountId) }
  if (table === t.spendingRound) return { spendingId: String(row.spendingId), no: String(row.no) }
  if (table === t.settings || table === t.preference) return {}
  return { id: String(row.id) }
}

export function whereKey(table: OwnedTable, uid: string, key: RowKey): SQL {
  // userId in a key is the owner, which is always `uid` here (keys written before 0.1.1 shipped had it).
  const rest = Object.entries(key).filter(([k]) => k !== 'userId')
  return and(eq(table.userId, uid), ...rest.map(([k, v]) => eq(col(table, k), v)))!
}

export async function readRow(
  q: Db,
  table: OwnedTable,
  uid: string,
  key: RowKey,
): Promise<Row | null> {
  const [row] = await q
    .select()
    .from(table as never)
    .where(whereKey(table, uid, key))
    .for('update')
  return (row as Row | undefined) ?? null
}
