import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  foreignKey,
  integer,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'

import { bankAccount } from './accounts'
import {
  currencyCode,
  spendHow,
  payBy,
  spendInterval,
  roundState,
  seq,
  userScoped,
  owner,
} from './common'

/**
 * A card (spec 013 S-13): the account its bill is paid from, and its billing day (null = the settings' one).
 * `usage_from` (spec 018 S-2): the first day of its usage period (null = a purchase is billed the month after).
 */
export const card = pgTable(
  'card',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    last4: text('last4').notNull().default(''),
    accountId: text('account_id'),
    billingDay: smallint('billing_day'),
    usageFrom: smallint('usage_from'),
    note: text('note'),
  },
  (t) => [
    userScoped(t.userId),
    unique('card_user_id_id').on(t.userId, t.id),
    foreignKey({
      name: 'card_account_fk',
      columns: [t.userId, t.accountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }),
    check('card_last4', sql`${t.last4} = '' or ${t.last4} ~ '^[0-9]{4}$'`),
    check('card_billing_day', sql`${t.billingDay} is null or ${t.billingDay} between 1 and 31`),
    check('card_usage_from', sql`${t.usageFrom} is null or ${t.usageFrom} between 1 and 31`),
  ],
)

/**
 * A monthly date of the user's own (spec 013 S-22, A-36): shown on the calendar and the schedule with the pay, transfer
 * and billing days (moved like them on a weekend or holiday). Not part of any sum.
 */
export const scheduleItem = pgTable(
  'schedule_item',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    day: smallint('day').notNull(),
    accountId: text('account_id'),
    /** in: money comes into the account · out: money goes out of it */
    direction: text('direction').$type<'in' | 'out'>().notNull(),
    note: text('note'),
    /** On a weekend or holiday: this date's own rule (spec 018 S-1), as the three dates of `settings` have theirs. */
    shift: text('shift').$type<'none' | 'before' | 'after'>().notNull().default('none'),
  },
  (t) => [
    userScoped(t.userId),
    unique('schedule_item_user_id_id').on(t.userId, t.id),
    foreignKey({
      name: 'schedule_item_account_fk',
      columns: [t.userId, t.accountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }),
    check('schedule_item_day', sql`${t.day} between 1 and 31`),
    check('schedule_item_direction', sql`${t.direction} in ('in', 'out')`),
    check('schedule_item_shift', sql`${t.shift} in ('none', 'before', 'after')`),
  ],
)

/**
 * A foreign currency other than USD (spec 013 S-23, A-35; USD keeps its rate in `settings`): the rate (KRW per unit) and
 * the buffer % used for subscriptions in that code, and whether the server refreshes the rate once a day.
 */
export const foreignCurrency = pgTable(
  'foreign_currency',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    code: text('code').notNull(),
    // 6 decimals: a small unit (e.g. VND, about 0.05 KRW) keeps its rate (review rc3-1 F-2, A-43)
    rate: numeric('rate', { precision: 14, scale: 6, mode: 'number' }).notNull(),
    buffer: numeric('buffer', { precision: 5, scale: 2, mode: 'number' }).notNull().default(0),
    auto: boolean('auto').notNull().default(false),
    /** Written by the server only: the last refresh, and why the last try failed (null after a success). */
    autoAt: timestamp('auto_at', { withTimezone: true, mode: 'string' }),
    autoError: text('auto_error'),
  },
  (t) => [
    userScoped(t.userId),
    unique('foreign_currency_user_id_id').on(t.userId, t.id),
    unique('foreign_currency_user_code').on(t.userId, t.code),
    check(
      'foreign_currency_code',
      sql`${t.code} ~ '^[A-Z]{3}$' and ${t.code} not in ('KRW', 'USD')`,
    ),
    check('foreign_currency_rate_pos', sql`${t.rate} > 0`),
    check('foreign_currency_buffer_range', sql`${t.buffer} >= 0 and ${t.buffer} <= 100`),
  ],
)

export const debt = pgTable(
  'debt',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    principal: integer('principal').notNull(),
    rate: text('rate').notNull().default(''),
    method: text('method').notNull().default(''),
    plan: text('plan').notNull().default(''),
  },
  (t) => [unique('debt_user_id_id').on(t.userId, t.id), userScoped(t.userId)],
)

/**
 * One-off spending (spec 011 S-2): one row per purchase, its rounds in `spending_round`.
 * `amount` is in `currency`; the rounds are always whole KRW. `fx_rate` and `fx_buffer` are the rate and the buffer % used for a USD amount (fixed when it is saved, S-3); both null for KRW.
 */
export const spending = pgTable(
  'spending',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    note: text('note'),
    category: text('category').notNull(),
    bought: date('bought', { mode: 'string' }).notNull(),
    amount: numeric('amount', { precision: 12, scale: 2, mode: 'number' }).notNull(),
    currency: currencyCode('currency').notNull(),
    // 6 decimals like the currency list (A-43); USD's settings rate stays numeric(8,2)
    fxRate: numeric('fx_rate', { precision: 14, scale: 6, mode: 'number' }),
    fxBuffer: numeric('fx_buffer', { precision: 5, scale: 2, mode: 'number' }),
    how: spendHow('how').notNull(),
    payBy: payBy('pay_by').notNull(),
    count: smallint('count').notNull(),
    fee: integer('fee').notNull().default(0),
    interval: spendInterval('interval'),
    cancelled: boolean('cancelled').notNull().default(false),
    /** The card it was paid with (spec 013 S-13); a buffer use needs one with a paying account. */
    cardId: text('card_id'),
    /** Buffer use: the first refill date (spec 013 S-8). */
    refillFrom: date('refill_from', { mode: 'string' }),
  },
  (t) => [
    userScoped(t.userId),
    unique('spending_user_id_id').on(t.userId, t.id),
    foreignKey({
      name: 'spending_card_fk',
      columns: [t.userId, t.cardId],
      foreignColumns: [card.userId, card.id],
    }),
    check('spending_amount_nonneg', sql`${t.amount} >= 0`),
    check('spending_fee_nonneg', sql`${t.fee} >= 0`),
    check('spending_count_range', sql`${t.count} between 1 and 60`),
    check('spending_currency_code', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
)

/** A round of a spending: when and how much (KRW) is billed or paid. Written with its spending, never alone. */
export const spendingRound = pgTable(
  'spending_round',
  {
    userId: owner(),
    spendingId: text('spending_id').notNull(),
    no: smallint('no').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    amount: integer('amount').notNull(),
    state: roundState('state').notNull(),
    edited: boolean('edited').notNull().default(false),
  },
  (t) => [
    userScoped(t.userId),
    primaryKey({ columns: [t.spendingId, t.no] }),
    foreignKey({
      name: 'spending_round_spending_fk',
      columns: [t.userId, t.spendingId],
      foreignColumns: [spending.userId, spending.id],
    }).onDelete('cascade'),
    check('spending_round_amount_nonneg', sql`${t.amount} >= 0`),
    check('spending_round_no_range', sql`${t.no} between 1 and 120`),
  ],
)
