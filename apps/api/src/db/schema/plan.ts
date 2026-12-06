import type { Plan } from '@allot/core/data/types'
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  foreignKey,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

import { bankAccount } from './accounts'
import {
  currencyCode,
  cycle,
  subStatus,
  payPath,
  category,
  eventState,
  seq,
  userScoped,
  owner,
  ym,
} from './common'
import { card } from './spending'

/** A living-cost item (spec 013 S-2); `code` marks the three moved from the old living row (food, transit, allowance). */
export const livingItem = pgTable(
  'living_item',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    kind: text('kind').notNull().default(''),
    payMethod: text('pay_method').notNull().default(''),
    amount: integer('amount').notNull().default(0),
    from: ym('from_month'),
    code: text('code').$type<'food' | 'transit' | 'allowance'>(),
    note: text('note'),
  },
  (t) => [
    userScoped(t.userId),
    unique('living_item_user_id_id').on(t.userId, t.id),
    uniqueIndex('living_item_user_code')
      .on(t.userId, t.code)
      .where(sql`${t.code} is not null`),
    check('living_item_amount_nonneg', sql`${t.amount} >= 0`),
    check('living_item_from_ym', sql`${t.from} is null or ${t.from} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check(
      'living_item_code',
      sql`${t.code} is null or ${t.code} in ('food', 'transit', 'allowance')`,
    ),
  ],
)

export const subscription = pgTable(
  'subscription',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    category: category('category').notNull(),
    plan: text('plan').notNull().default(''),
    amount: numeric('amount', { precision: 12, scale: 2, mode: 'number' }).notNull(),
    currency: currencyCode('currency').notNull(),
    vat: numeric('vat', { precision: 5, scale: 2, mode: 'number' }).notNull().default(0),
    cycle: cycle('cycle').notNull(),
    status: subStatus('status').notNull().default('active'),
    nextDate: date('next_date', { mode: 'string' }).notNull(),
    path: payPath('path').notNull().default('direct'),
    verified: boolean('verified').notNull().default(false),
    note: text('note'),
    /**
     * How it is paid (spec 018 S-8): one of the user's cards, one of their accounts, or neither (both null: not said, as
     * every subscription was before). The balance projection takes its charges out of the card's paying account on the
     * card's bill date, or out of the account on the charge date (S-9). `path` (direct, app store, telecom) is another thing.
     */
    cardId: text('card_id'),
    accountId: text('account_id'),
  },
  (t) => [
    userScoped(t.userId),
    unique('subscription_user_id_id').on(t.userId, t.id),
    check('subscription_amount_nonneg', sql`${t.amount} >= 0`),
    check('subscription_currency_code', sql`${t.currency} ~ '^[A-Z]{3}$'`),
    // One of the user's own cards or accounts (the pattern of spending_card_fk and card_account_fk). Deleting the card or
    // the account unlinks the subscription first (server/ops.ts), so these never refuse a delete.
    foreignKey({
      name: 'subscription_card_fk',
      columns: [t.userId, t.cardId],
      foreignColumns: [card.userId, card.id],
    }),
    foreignKey({
      name: 'subscription_account_fk',
      columns: [t.userId, t.accountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }),
    check('subscription_pay_one_of', sql`${t.cardId} is null or ${t.accountId} is null`),
  ],
)

export const planChange = pgTable(
  'plan_change',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    subId: text('sub_id').notNull(),
    effective: date('effective', { mode: 'string' }),
    to: jsonb('patch').$type<Partial<Plan>>().notNull(),
    note: text('note').notNull().default(''),
  },
  (t) => [
    userScoped(t.userId),
    unique('plan_change_user_id_id').on(t.userId, t.id),
    foreignKey({
      name: 'plan_change_sub_fk',
      columns: [t.userId, t.subId],
      foreignColumns: [subscription.userId, subscription.id],
    }).onDelete('cascade'),
    check('plan_change_patch_object', sql`jsonb_typeof(${t.to}) = 'object'`),
  ],
)

export const phase = pgTable(
  'phase',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    label: text('label').notNull(),
    name: text('name').notNull(),
    from: ym('from_month').notNull(),
    to: ym('to_month'),
    note: text('note'),
  },
  (t) => [
    userScoped(t.userId),
    unique('phase_user_id_id').on(t.userId, t.id),
    check('phase_from_ym', sql`${t.from} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check('phase_to_ym', sql`${t.to} is null or ${t.to} ~ '^[0-9]{4}-[0-9]{2}$'`),
  ],
)

export const planEvent = pgTable(
  'plan_event',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    when: text('when').notNull(), // YYYY-MM or YYYY-MM~MM
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    state: eventState('state').notNull().default('todo'),
  },
  (t) => [unique('plan_event_user_id_id').on(t.userId, t.id), userScoped(t.userId)],
)

export const checkItem = pgTable(
  'check_item',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    text: text('text').notNull(),
    done: boolean('done').notNull().default(false),
  },
  (t) => [unique('check_item_user_id_id').on(t.userId, t.id), userScoped(t.userId)],
)
