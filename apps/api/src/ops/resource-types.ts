import type { z } from 'zod'

import { type Recorder } from '../changes'
import type { Db } from '../db/client'
import type { OwnedTable } from '../db/owned'
import { type Msg } from '../messages'
import { type ListTable } from '../state'
import { type Row } from './errors'

// ── Resources ──
export interface ListResource {
  kind: 'list'
  table: ListTable
  schema: z.ZodType
  optional?: string[]
  /** Runs in the same transaction as the write, after the table lock; a message refuses it with 400. */
  check?: (q: Db, uid: string, input: never, id?: string) => Promise<Msg | null>
  /** The user's lock on this table is taken first, so checks cannot race. */
  lock?: boolean
  /** `optional` fields left out of an update keep their stored value instead of being cleared (spec 013 S-11). */
  keepOmitted?: boolean
  /** Locks a list of operations takes up front (in the global order), besides the table's own; a single write takes them where it needs them. */
  alsoLocks?: string[]
  /** The body as it is checked and written, from the saved row of an update (null for a create); runs before `check`. */
  prepare?: (input: never, before: Row | null) => unknown
  /** The row written for a body; `before` = the saved row of an update (null for a create). */
  toRow?: (input: never, before: Row | null) => Record<string, unknown>
  /** Same transaction, after the row is written; returns extra fields for the response (e.g. phase amounts). */
  afterWrite?: (
    q: Db,
    rec: Recorder,
    uid: string,
    id: string,
    input: never,
  ) => Promise<Record<string, unknown>>
  /** Same transaction (and lock) as the delete; a message refuses it with 400. */
  beforeDelete?: (q: Db, uid: string, id: string) => Promise<Msg | null>
  /** Same transaction, after beforeDelete and before the row goes: unlink rows that point at it (logged). */
  onDelete?: (q: Db, rec: Recorder, uid: string, id: string) => Promise<void>
  /**
   * The saved row with the same key as the body, for a table that keeps one row per key (spec 020 D-1): a create then
   * changes that row, and an update whose key is another row's changes that row and deletes its own — never a refusal.
   */
  sameKey?: (q: Db, uid: string, input: never) => Promise<string | null>
}

/** The one-row records of a user (no id; an update creates the row when there is none). */
export interface SingleResource {
  kind: 'single'
  table: OwnedTable
  schema: z.ZodType
  lockName: string
  /** The row to write from the body and the row there is now. */
  full: (input: never, before: Row | null) => Row
  /** Locks a write takes before its own (in the global order): the tables `afterWrite` changes. */
  alsoLocks?: string[]
  /** Same transaction, after the row is written: other rows that follow it (logged in the same change set). */
  afterWrite?: (q: Db, rec: Recorder, uid: string, written: Row) => Promise<void>
}

// saving and invest once per account since spec 019 rc2-15b (S-25: a 저축 / 투자 target per item account)
export const ONE_ONLY = {
  living: 'oneLiving',
  subscriptions: 'oneSubscriptions',
  remainder: 'oneRemainder',
} as const

export const list = <T extends ListTable, S extends z.ZodType>(
  table: T,
  schema: S,
  o: Omit<
    ListResource,
    'kind' | 'table' | 'schema' | 'prepare' | 'check' | 'toRow' | 'afterWrite' | 'sameKey'
  > & {
    prepare?: (input: z.infer<S>, before: Row | null) => z.infer<S>
    check?: (q: Db, uid: string, input: z.infer<S>, id?: string) => Promise<Msg | null>
    sameKey?: (q: Db, uid: string, input: z.infer<S>) => Promise<string | null>
    toRow?: (input: z.infer<S>, before: Row | null) => Record<string, unknown>
    afterWrite?: (
      q: Db,
      rec: Recorder,
      uid: string,
      id: string,
      input: z.infer<S>,
    ) => Promise<Record<string, unknown>>
  } = {},
): ListResource => ({ kind: 'list', table, schema, ...o }) as ListResource
