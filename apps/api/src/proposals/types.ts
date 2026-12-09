import type * as t from '../db/schema'
import { text, type Msg } from '../messages'

/** Operations in one proposal, and proposals waiting per user. */
export const MAX_OPS = 20
export const MAX_PENDING = 20
/** How long a proposal can be confirmed (spec 009 S-3): longer on the screen, short in the chat. */
export const TTL_MS = { ui: 24 * 3_600_000, chat: 15 * 60_000 } as const

export type Confirm = 'ui' | 'chat'
export type ProposalStatus = 'pending' | 'applied' | 'rejected' | 'expired' | 'stale'
export type ProposalCode =
  | 'not_found'
  | 'not_pending'
  | 'expired'
  | 'stale'
  | 'key_unusable'
  | 'wrong_confirm'
  | 'too_many'
  | 'invalid'
  | 'rule'
  | 'conflict'

/** Why a proposal could not be made, applied or rejected. `ref` is worded in the language of whoever asked. */
export class ProposalError extends Error {
  constructor(
    public code: ProposalCode,
    public ref: Msg,
    public index?: number,
    public detail?: string,
  ) {
    super(detail ?? text('en', ref))
  }
  /** HTTP status for the screen API. */
  get status() {
    return this.code === 'not_found'
      ? 404
      : this.code === 'invalid' || this.code === 'rule'
        ? 400
        : 409
  }
}

/** The sentence for a ProposalError in `lang` (the screen's) — the MCP tools use English, with the detail an AI needs. */
export function proposalText(e: ProposalError, lang: 'ko' | 'en'): string {
  if (e.detail && lang === 'en') return e.detail
  const at = e.index === undefined ? '' : text(lang, 'proposalAt', { n: e.index + 1 })
  return at + text(lang, e.ref)
}

/**
 * What a proposal is made with, as the MCP endpoint knows it: an API key, or an app connected with OAuth (spec 015
 * S-9; then `id` is the OAuth client id and `name` the app's name). The proposal keeps both in key_id / key_name.
 */
export interface KeyInfo {
  id: string
  name: string
  confirm: Confirm
  source?: Source
}
export type Source = 'api_key' | 'oauth'
export const sourceOf = (k: { source?: Source }): Source => k.source ?? 'api_key'
/** Who a change set is by, for what a proposal does. */
export const actorOf = (source: Source, id: string) => ({
  kind: source === 'oauth' ? ('oauth_app' as const) : ('api_key' as const),
  id,
})

export interface ProposalView {
  id: string
  /** spec 015 S-9: 'api_key', or 'oauth' for an app connected with OAuth */
  source: Source
  keyId: string
  keyName: string
  confirm: Confirm
  ops: unknown[]
  note: string | null
  status: ProposalStatus
  createdAt: string
  expiresAt: string
  decidedAt: string | null
  decidedBy: 'user' | 'key' | null
  changeSetId: string | null
  revertOf: string | null
  preview: Record<string, unknown>
  /** Can the key (or the app's connection) still be used to apply it (not revoked, expired, nor without write scope)? */
  keyUsable: boolean
}

export const view = (p: typeof t.mcpProposal.$inferSelect, keyUsable: boolean): ProposalView => ({
  id: p.id,
  source: p.sourceKind as Source,
  keyId: p.keyId,
  keyName: p.keyName,
  confirm: p.confirm as Confirm,
  ops: p.ops,
  note: p.note,
  status: p.status as ProposalStatus,
  createdAt: p.createdAt,
  expiresAt: p.expiresAt,
  decidedAt: p.decidedAt,
  decidedBy: p.decidedBy as 'user' | 'key' | null,
  changeSetId: p.changeSetId,
  revertOf: p.revertOf,
  preview: p.preview,
  keyUsable,
})
