import { sql } from 'drizzle-orm'
import { boolean, check, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

import { user } from '../auth-schema'
import { userScoped } from './common'

// ── Data keys for envelope encryption (spec 006 S-5, server/crypto/) ──
/** One data key per user, wrapped by the master key whose id is `kid`. */
export const userKey = pgTable(
  'user_key',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'restrict' }),
    dekId: text('dek_id').notNull(),
    kid: text('kid').notNull(),
    wrapped: text('wrapped').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [userScoped(t.userId)],
)

/** Data keys that belong to no user (provider client secrets). Not user data: no row-level security. */
export const systemKey = pgTable('system_key', {
  id: text('id').primaryKey(),
  dekId: text('dek_id').notNull(),
  kid: text('kid').notNull(),
  wrapped: text('wrapped').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// ── Login methods (spec 006 S-1). Global settings, not user data: no user_id, no row-level
// security. Read when the auth instance is built; written only through the admin API.
// Env values win over these (server/auth-config.ts). ──
export const authProvider = pgTable(
  'auth_provider',
  {
    /** password | oidc | github | google */
    id: text('id').primaryKey(),
    enabled: boolean('enabled'),
    /** closed | approval | rules */
    signup: text('signup'),
    /** { emails?, groups?, orgs?, domains? } */
    rules: jsonb('rules').$type<Record<string, string[]>>(),
    /** { name?, clientId?, discoveryUrl?, scopes?, groupsClaim? } */
    options: jsonb('options').$type<Record<string, unknown>>(),
    /** Sealed with the system data key (server/crypto/keys.ts), never returned by the API. */
    clientSecretEnc: text('client_secret_enc'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: text('updated_by'),
  },
  (t) => [
    check('auth_provider_id', sql`${t.id} in ('password', 'oidc', 'github', 'google')`),
    check(
      'auth_provider_signup',
      sql`${t.signup} is null or ${t.signup} in ('closed', 'approval', 'rules')`,
    ),
  ],
)

// ── Server-wide settings (spec 008 S-3): one row per setting; no user_id, so no row-level security
// (like auth_provider). Env values win over these (server/api-key-policy.ts). ──
export const appSetting = pgTable(
  'app_setting',
  {
    /** api_keys | password | oauth */
    id: text('id').primaryKey(),
    /** api_keys: { noExpiry: boolean } · password: { minLength, lockout: { enabled, attempts, minutes } } (spec 013 S-24) · oauth: { enabled } (spec 015 S-10) */
    value: jsonb('value').$type<Record<string, unknown>>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: text('updated_by'),
  },
  (t) => [check('app_setting_id', sql`${t.id} in ('api_keys', 'password', 'oauth')`)],
)

/**
 * Failed password sign-ins per email (spec 013 S-24, A-37): only counted while the admin's lockout is on. Keyed by the
 * email as typed (lower case), also for an email with no account, so the answer never tells whether one exists.
 * A server table (no user_id, no row-level security), like app_setting.
 */
export const loginFailure = pgTable('login_failure', {
  email: text('email').primaryKey(),
  count: integer('count').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true, mode: 'string' }),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'string' }).notNull().defaultNow(),
})
