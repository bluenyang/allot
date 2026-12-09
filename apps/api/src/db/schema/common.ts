import { sql } from 'drizzle-orm'
import { integer, pgEnum, pgPolicy, text, type PgColumn } from 'drizzle-orm/pg-core'

import { user } from '../auth-schema'

// App tables. Better Auth's tables live in ./auth-schema.ts.
// Every row has an owner (user_id). References between tables carry user_id too, so a row can
// only point at rows of the same user (foreign-key checks do not go through row-level security).
// Deleting a user does not delete their data (restrict).
// Ids are text: seed ids ('claude', 'p1', ...) are kept, new rows use crypto.randomUUID().
// `seq` keeps insertion order for lists.

/**
 * A currency code (ISO 4217, three capitals; spec 013 S-23). KRW is the base, USD's rate is in `settings`, any other
 * code needs a `foreign_currency` row (checked in the API). Was the enum `currency` ('KRW' | 'USD') up to 0.1.7-rc.2.
 */
export const currencyCode = (name: string) => text(name)
export const cycle = pgEnum('cycle', ['monthly', 'yearly'])
export const subStatus = pgEnum('sub_status', ['active', 'cancelled', 'company'])
export const payPath = pgEnum('pay_path', ['direct', 'google', 'apple', 'telecom'])
export const category = pgEnum('category', [
  'ai',
  'telecom',
  'content',
  'tool',
  'insurance',
  'life',
  'other',
])
export const spendHow = pgEnum('spend_how', ['lump', 'installment', 'split', 'buffer'])
export const payBy = pgEnum('pay_by', ['card', 'salary', 'subs'])
export const spendInterval = pgEnum('spend_interval', ['monthly', 'biweekly', 'custom'])
export const roundState = pgEnum('round_state', ['left', 'paid', 'merged'])
export const eventState = pgEnum('event_state', ['done', 'doing', 'todo'])
/**
 * living: sum of the living items · subscriptions: needed subscription transfer · fixed: per-phase amount · remainder: the rest ·
 * saving / invest: sum of that menu's items (accounts with that group; spec 013 S-3)
 */
export const allocationKind = pgEnum('allocation_kind', [
  'living',
  'subscriptions',
  'fixed',
  'remainder',
  'saving',
  'invest',
])

export const seq = () => integer('seq').generatedAlwaysAsIdentity()
/**
 * Row-level security for a user's table: a row is visible and writable only when its user_id is
 * the transaction's app.user_id (server/db/scope.ts). Every owned table gets exactly this policy;
 * its FORCE (the policy applies to the table owner too) is in a custom migration, because
 * Drizzle cannot express it. The server warns at start if a table with user_id lacks either.
 */
export const userScoped = (userId: PgColumn) =>
  pgPolicy('allot_owner', {
    for: 'all',
    using: sql`${userId} = current_setting('app.user_id', true)`,
    withCheck: sql`${userId} = current_setting('app.user_id', true)`,
  })

/** Owner of the row (Better Auth user.id). */
export const owner = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' })
export const ym = (name: string) => text(name)
