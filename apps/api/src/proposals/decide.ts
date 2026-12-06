import { and, eq } from 'drizzle-orm'

import { lockAll, Recorder } from '../changes'
import * as t from '../db/schema'
import { asUser, lockFor } from '../db/scope'
import { m, text } from '../messages'
import { OpInvalid, parseOp, type Op } from '../ops'
import { hashState } from '../preview'
import { readState } from '../state'
import { accountUsable, sourceFor } from './keys'
import { madeBy } from './read'
import { AI_META, run } from './run'
import { ProposalError, actorOf, type Confirm, type Source } from './types'

// ── Decide ──
/** `confirm`: how the caller's key or connection confirms now (an app's token may have been narrowed since it proposed). */
export type Decider =
  | { kind: 'user' }
  | { kind: 'key'; keyId: string; source?: Source; confirm?: Confirm }

/**
 * Apply a proposal as one change set. The user's own confirmation on the screen works for either
 * method; the apply tool only for a key that confirms in the chat and only for its own proposals.
 * A proposal that expired or went stale is marked so and refused; one whose key is gone stays as it is.
 */
export async function applyProposal(
  uid: string,
  id: string,
  by: Decider,
): Promise<{ changeSetId: string | null }> {
  let failure: ProposalError | null = null
  const changeSetId = await asUser(uid, async (q) => {
    // Locks first. Whatever is checked is checked AFTER this wait, in this transaction (review 3): a key
    // revoked, an account banned or a proposal expired while it waited are seen, and their rows stay as read until commit.
    await lockAll(q, uid)
    await lockFor(q, 'proposal', uid)
    const [p] = await q
      .select()
      .from(t.mcpProposal)
      .where(and(eq(t.mcpProposal.userId, uid), eq(t.mcpProposal.id, id)))
      .for('update')
    if (!p || (by.kind === 'key' && !madeBy(p, { id: by.keyId, source: by.source ?? 'api_key' })))
      throw new ProposalError('not_found', m('proposalNotFound'))
    if (p.status !== 'pending')
      throw new ProposalError(
        'not_pending',
        m('proposalNotPending'),
        undefined,
        `${text('en', m('proposalNotPending'))} Its state is ${p.status}.`,
      )
    if (by.kind === 'key' && p.confirm !== 'chat')
      throw new ProposalError(
        'wrong_confirm',
        m('proposalUiOnly'),
        undefined,
        'This proposal is confirmed in the Allot screen (Pending changes), not by the AI. Ask the user to confirm it there.',
      )
    const decided = { decidedAt: new Date().toISOString() }
    if (!(await accountUsable(q, uid)))
      throw new ProposalError('key_unusable', m('proposalAccount'))
    // spec 015 A-9, review 1 R1-1: an app applies only while both its token and its connection confirm in the chat
    if (by.kind === 'key' && p.sourceKind === 'oauth' && by.confirm !== 'chat')
      throw new ProposalError(
        'wrong_confirm',
        m('proposalUiOnly'),
        undefined,
        'This connection now confirms proposals in the Allot screen (Pending changes), not in the chat. Ask the user to confirm it there.',
      )
    const key = await sourceFor(q, uid, p, by.kind === 'key')
    if (!key)
      throw new ProposalError(
        'key_unusable',
        m(p.sourceKind === 'oauth' ? 'proposalAppGone' : 'proposalKeyGone'),
      )
    // Expiry is checked last, after every wait for a lock above (the account and key rows can be held for a while),
    // and right before the proposal is applied.
    if (new Date(p.expiresAt).getTime() <= Date.now()) {
      await q
        .update(t.mcpProposal)
        .set({ status: 'expired', ...decided })
        .where(eq(t.mcpProposal.id, id))
      failure = new ProposalError('expired', m('proposalExpired'))
      return null
    }
    if (hashState(await readState(q, uid)) !== p.baseHash) {
      await q
        .update(t.mcpProposal)
        .set({ status: 'stale', ...decided })
        .where(eq(t.mcpProposal.id, id))
      failure = new ProposalError('stale', m('proposalStale'))
      return null
    }
    // Every operation is checked again, whatever passed when it was proposed.
    let ops: Op[] = []
    try {
      ops = p.revertOf ? [] : (p.ops as Op[]).map((o, i) => parseOp(o, i))
    } catch (e) {
      if (e instanceof OpInvalid)
        throw new ProposalError('invalid', m('invalidInput'), e.index, e.message)
      throw e
    }
    const rec = new Recorder(q, uid, actorOf(p.sourceKind as Source, p.keyId), {
      ...AI_META,
      revertOf: p.revertOf ?? undefined,
      actorLabel: key.name,
      proposalId: p.id,
    })
    await run(q, uid, rec, ops, p.revertOf)
    await q
      .update(t.mcpProposal)
      .set({ status: 'applied', decidedBy: by.kind, changeSetId: rec.id, ...decided })
      .where(eq(t.mcpProposal.id, id))
    return rec.id
  })
  if (failure) throw failure
  return { changeSetId }
}

/** The user turns a proposal down. */
export async function rejectProposal(uid: string, id: string): Promise<void> {
  await asUser(uid, async (q) => {
    await lockFor(q, 'proposal', uid)
    const [p] = await q
      .select()
      .from(t.mcpProposal)
      .where(and(eq(t.mcpProposal.userId, uid), eq(t.mcpProposal.id, id)))
      .for('update')
    if (!p) throw new ProposalError('not_found', m('proposalNotFound'))
    if (p.status !== 'pending') throw new ProposalError('not_pending', m('proposalNotPending'))
    await q
      .update(t.mcpProposal)
      .set({ status: 'rejected', decidedBy: 'user', decidedAt: new Date().toISOString() })
      .where(eq(t.mcpProposal.id, id))
  })
}
