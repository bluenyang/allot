import { and, count, eq, getTableName, gt, lte } from 'drizzle-orm'

import type { Recorder } from '../changes'
import { Conflict, NotFound, revert, RuleBroken } from '../changes'
import { type Db } from '../db/client'
import * as t from '../db/schema'
import { m } from '../messages'
import {
  AI_LISTS,
  AI_SINGLES,
  applyOps,
  constraintMessage,
  OpRejected,
  Rejected,
  RESOURCES,
  SINGLES,
  type Op,
} from '../ops'
import { ProposalError } from './types'

// ── Expiry ──
/** A pending proposal past its time is expired (done whenever proposals are read or counted). */
export async function expireDue(q: Db, uid: string) {
  await q
    .update(t.mcpProposal)
    .set({ status: 'expired', decidedAt: new Date().toISOString() })
    .where(
      and(
        eq(t.mcpProposal.userId, uid),
        eq(t.mcpProposal.status, 'pending'),
        lte(t.mcpProposal.expiresAt, new Date().toISOString()),
      ),
    )
}

/** How many proposals wait for the user (shown as the badge). */
export async function pendingCount(q: Db, uid: string): Promise<number> {
  const [r] = await q
    .select({ n: count() })
    .from(t.mcpProposal)
    .where(
      and(
        eq(t.mcpProposal.userId, uid),
        eq(t.mcpProposal.status, 'pending'),
        gt(t.mcpProposal.expiresAt, new Date().toISOString()),
      ),
    )
  return r?.n ?? 0
}

// ── Making the operations real, for a preview and for an apply ──
export const AI_META = { method: 'MCP', path: '/api/mcp' }

/**
 * The tables an AI may revert: those of the resources it may change (spec 009 S-2) and their child tables.
 * A change set that touches any other table is refused whole.
 */
export const AI_REVERT_TABLES: ReadonlySet<string> = new Set(
  [
    ...AI_LISTS.map((r) => RESOURCES[r].table),
    ...AI_SINGLES.map((r) => (r === 'living' ? t.livingItem : SINGLES[r].table)),
    t.phaseAmount,
    t.spendingRound,
    t.livingPhaseAmount,
    t.accountPhaseAmount,
  ].map((x) => getTableName(x)),
)

/** Refuse a revert whose change set touches a table the AI may not change. A set that does not exist is left to revert() to report. */
async function checkRevertScope(q: Db, uid: string, setId: string) {
  const rows = await q
    .selectDistinct({ table: t.changeLog.tableName })
    .from(t.changeLog)
    .where(and(eq(t.changeLog.userId, uid), eq(t.changeLog.setId, setId)))
  if (rows.some((r) => !AI_REVERT_TABLES.has(r.table)))
    throw new ProposalError('rule', m('proposalRevertScope'))
}

/** Run the proposal's operations (or its revert) in `q`; what they break becomes a ProposalError. */
export async function run(q: Db, uid: string, rec: Recorder, ops: Op[], revertOf: string | null) {
  try {
    if (revertOf) {
      await checkRevertScope(q, uid, revertOf)
      await revert(q, uid, revertOf, rec)
    } else await applyOps(q, uid, rec, ops)
  } catch (e) {
    if (e instanceof OpRejected) throw new ProposalError('rule', e.ref, e.index)
    if (e instanceof Rejected || e instanceof RuleBroken) throw new ProposalError('rule', e.ref)
    if (e instanceof NotFound) throw new ProposalError('not_found', e.ref)
    if (e instanceof Conflict) throw new ProposalError('conflict', e.ref)
    const known = constraintMessage(e)
    if (known) throw new ProposalError('rule', known)
    throw e
  }
}

export class PreviewDone extends Error {}

export const stripRow = (r: Record<string, unknown> | null) => {
  if (!r) return null
  const { userId: _u, seq: _s, ...rest } = r
  return rest
}
