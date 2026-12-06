import type { Db } from '../db/client'
import { lockFor } from '../db/scope'
import { MsgError, type Msg } from '../messages'
import { type RowKey } from './recorder'

// ── Revert ──
// These carry a message to be worded in the request's language (server/messages.ts).
export class Conflict extends MsgError {
  constructor(
    ref: Msg,
    public table: string,
    public key: RowKey,
  ) {
    super(ref)
  }
}
export class NotFound extends MsgError {}
export class RuleBroken extends MsgError {}

/**
 * Every lock the write paths take, in their order (data → phase → allocation_target → settings → living →
 * preference), so a revert, a preview or an apply cannot race them (a missing settings/living row cannot be
 * locked by FOR UPDATE; the advisory lock covers it). `data` comes first: every writer of user data takes it.
 */
export async function lockAll(q: Db, uid: string) {
  for (const name of ['data', 'phase', 'allocation_target', 'settings', 'living', 'preference'])
    await lockFor(q, name, uid)
}
