import { sql } from 'drizzle-orm'
import {
  bigint,
  check,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'

import { userScoped, owner } from './common'

// ── Change sets: one write request = one set, like a commit (spec 005 S-3) ──
/** system: the server itself (the daily rate refresh, spec 013 S-23). */
/** user · api_key (an AI with an API key) · system (the server itself) · oauth_app (an AI app connected with OAuth, spec 015 S-9) */
export const actorKind = pgEnum('actor_kind', ['user', 'api_key', 'system', 'oauth_app'])
export const changeOp = pgEnum('change_op', ['insert', 'update', 'delete'])

export const changeSet = pgTable(
  'change_set',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    at: timestamp('at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
    actorKind: actorKind('actor_kind').notNull(),
    actorId: text('actor_id').notNull(),
    method: text('method').notNull(),
    path: text('path').notNull(),
    /** This set undoes that one. */
    revertOf: text('revert_of'),
    /** That set undid this one. */
    revertedBy: text('reverted_by'),
    /** The key's name when an AI key made the set; stays when the key is deleted (spec 009 S-7). */
    actorLabel: text('actor_label'),
    /** The proposal this set applied (spec 009 S-3). */
    proposalId: text('proposal_id'),
  },
  (t) => [
    userScoped(t.userId),
    unique('change_set_user_id_id').on(t.userId, t.id),
    index('change_set_user_at').on(t.userId, t.at),
  ],
)

/** One row change. `before`/`after` are the whole row as the API reads it (null for insert/delete). */
export const changeLog = pgTable(
  'change_log',
  {
    userId: owner(),
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    setId: text('set_id').notNull(),
    tableName: text('table_name').notNull(),
    rowKey: jsonb('row_key').$type<Record<string, string>>().notNull(),
    op: changeOp('op').notNull(),
    before: jsonb('before').$type<Record<string, unknown>>(),
    after: jsonb('after').$type<Record<string, unknown>>(),
  },
  (t) => [
    userScoped(t.userId),
    foreignKey({
      name: 'change_log_set_fk',
      columns: [t.userId, t.setId],
      foreignColumns: [changeSet.userId, changeSet.id],
    }).onDelete('cascade'),
    index('change_log_set').on(t.setId),
  ],
)

// ── Proposals from an AI key (spec 009 S-3): a list of operations with the preview computed by applying
// them and rolling back, kept until it is confirmed, rejected or expired. No foreign keys to the key
// (a key may be revoked) or to the set it produced (the history is pruned by age). ──
export const mcpProposal = pgTable(
  'mcp_proposal',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    /** 'api_key': key_id/key_name are the API key's; 'oauth': the OAuth client's id and app name (spec 015 S-9). */
    sourceKind: text('source_kind').notNull().default('api_key'),
    keyId: text('key_id').notNull(),
    keyName: text('key_name').notNull(),
    /** Where it is confirmed: 'ui' (Pending changes) or 'chat' (the apply tool). Copied from the key. */
    confirm: text('confirm').notNull(),
    ops: jsonb('ops').$type<unknown[]>().notNull(),
    note: text('note'),
    /** SHA-256 of the user's data when it was proposed; a different one at apply time means stale. */
    baseHash: text('base_hash').notNull(),
    preview: jsonb('preview').$type<Record<string, unknown>>().notNull(),
    status: text('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'string' }).notNull(),
    decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'string' }),
    /** 'user' (on the screen) or 'key' (the apply tool). */
    decidedBy: text('decided_by'),
    changeSetId: text('change_set_id'),
    /** A proposal to revert that set (then `ops` is empty). */
    revertOf: text('revert_of'),
  },
  (t) => [
    userScoped(t.userId),
    unique('mcp_proposal_user_id_id').on(t.userId, t.id),
    index('mcp_proposal_user_status').on(t.userId, t.status),
    check('mcp_proposal_confirm', sql`${t.confirm} in ('ui', 'chat')`),
    check('mcp_proposal_source_kind', sql`${t.sourceKind} in ('api_key', 'oauth')`),
    check(
      'mcp_proposal_status',
      sql`${t.status} in ('pending', 'applied', 'rejected', 'expired', 'stale')`,
    ),
    check(
      'mcp_proposal_decided_by',
      sql`${t.decidedBy} is null or ${t.decidedBy} in ('user', 'key')`,
    ),
  ],
)

/**
 * What the user did with the bell's notices (spec 016 S-1): `read` — a notice id they read (src/lib/notices.ts), and
 * `maturity_kept` — a maturity card they answered 계속 보내기 (`accountId@YYYY-MM`, src/lib/goals.ts). Kept per account so
 * every device shows the same; screen state, so not in the change history. At most 2000 per kind (server/notice-marks.ts).
 */
export const noticeMark = pgTable(
  'notice_mark',
  {
    userId: owner(),
    kind: text('kind').$type<'read' | 'maturity_kept'>().notNull(),
    key: text('key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'string' })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    userScoped(t.userId),
    primaryKey({ columns: [t.userId, t.kind, t.key] }),
    check('notice_mark_kind', sql`${t.kind} in ('read', 'maturity_kept')`),
    index('notice_mark_user_kind_created').on(t.userId, t.kind, t.createdAt),
  ],
)
