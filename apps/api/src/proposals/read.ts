import { and, desc, eq, lt, ne, or } from 'drizzle-orm'

import * as t from '../db/schema'
import { asUser } from '../db/scope'
import { m } from '../messages'
import { liveSources, sourceKey } from './keys'
import { expireDue } from './run'
import { ProposalError, view, type ProposalStatus, type Source, type ProposalView } from './types'

// ── Read ──
/** What to list: one status, every status, or `handled` (everything but pending), newest first, a page at a time. */
export interface ListOptions {
  status?: ProposalStatus | 'handled'
  limit?: number
  before?: { at: string; id: string }
}

export async function listProposals(uid: string, o: ListOptions = {}): Promise<ProposalView[]> {
  const limit = Math.min(Math.max(o.limit ?? 100, 1), 100)
  const rows = await asUser(uid, async (q) => {
    await expireDue(q, uid)
    const p = t.mcpProposal
    const filters = [eq(p.userId, uid)]
    if (o.status === 'handled') filters.push(ne(p.status, 'pending'))
    else if (o.status) filters.push(eq(p.status, o.status))
    if (o.before)
      filters.push(
        or(lt(p.createdAt, o.before.at), and(eq(p.createdAt, o.before.at), lt(p.id, o.before.id)))!,
      )
    return q
      .select()
      .from(p)
      .where(and(...filters))
      .orderBy(desc(p.createdAt), desc(p.id))
      .limit(limit)
  })
  const live = await liveSources(uid, rows)
  return rows.map((r) => view(r, live.has(sourceKey(r))))
}

/** What a proposal was made with: a key, or an app connected with OAuth (spec 015 S-9). */
export interface MadeBy {
  id: string
  source: Source
}
export const madeBy = (p: { keyId: string; sourceKind: string }, by: MadeBy) =>
  p.keyId === by.id && p.sourceKind === by.source

/** One proposal; with `byKey`, only if that key (or app) made it (an AI sees its own proposals only). */
export async function getProposal(uid: string, id: string, byKey?: MadeBy): Promise<ProposalView> {
  const row = await asUser(uid, async (q) => {
    await expireDue(q, uid)
    const [r] = await q
      .select()
      .from(t.mcpProposal)
      .where(and(eq(t.mcpProposal.userId, uid), eq(t.mcpProposal.id, id)))
    return r
  })
  if (!row || (byKey && !madeBy(row, byKey)))
    throw new ProposalError('not_found', m('proposalNotFound'))
  const live = await liveSources(uid, [row])
  return view(row, live.has(sourceKey(row)))
}
