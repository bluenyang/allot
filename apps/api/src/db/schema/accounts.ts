import { sql } from 'drizzle-orm'
import {
  check,
  date,
  foreignKey,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  unique,
} from 'drizzle-orm/pg-core'

import { seq, userScoped, owner, ym } from './common'

/**
 * A bank account (spec 013 S-5). With `use` saving or invest (spec 023 R-1; up to 0.1.10 its `group`) it is also an item of the Savings or Investment menu:
 * its monthly `amount` (amount split; per phase in account_phase_amount) or `ratio` (ratio split) goes
 * to it from `from_month` on, until `stop_from` (that month and later get nothing). `buffer` is money kept
 * in the account; `goal` and `annual_limit` are optional; `goal_ack` is the goal the user chose to keep
 * sending past (S-7).
 */
export const bankAccount = pgTable(
  'bank_account',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    role: text('role').notNull().default(''),
    inflow: text('inflow').notNull().default(''),
    outflow: text('outflow').notNull().default(''),
    bank: text('bank').notNull().default(''),
    last4: text('last4').notNull().default(''),
    kind: text('kind').notNull().default(''),
    rate: text('rate').notNull().default(''),
    term: text('term').notNull().default(''),
    buffer: integer('buffer').notNull().default(0),
    goal: integer('goal'),
    annualLimit: integer('annual_limit'),
    /**
     * What the account is for (spec 023 R-1): living, subs, saving, invest or other — the one value the money flow, the
     * Savings and Investment menus, 현황 and the MCP tools read. The pay account shows as 'pay' whatever it holds.
     */
    use: text('use')
      .$type<'living' | 'subs' | 'saving' | 'invest' | 'other'>()
      .notNull()
      .default('other'),
    amount: integer('amount').notNull().default(0),
    ratio: numeric('ratio', { precision: 5, scale: 4, mode: 'number' }),
    from: ym('from_month'),
    stopFrom: ym('stop_from'),
    goalAck: integer('goal_ack'),
    note: text('note'),
    /** Where the money goes at maturity (free text; spec 013 S-15). */
    afterMaturity: text('after_maturity').notNull().default(''),
    /** The icon the screens draw for it (spec 019 S-19): a kit icon name; null = the default of its kind. */
    icon: text('icon'),
    /** Its tag colour on the flow map (spec 027 R-3, D-3): one of TAG_COLORS; null = none. */
    color: text('color'),
  },
  (t) => [
    unique('bank_account_user_id_id').on(t.userId, t.id),
    check(
      'bank_account_color',
      sql`${t.color} is null or ${t.color} in ('rose', 'plum', 'sky', 'lime', 'yellow', 'olive', 'brown', 'slate')`,
    ),
    check(
      'bank_account_icon_len',
      sql`${t.icon} is null or char_length(${t.icon}) between 1 and 40`,
    ),
    userScoped(t.userId),
    check('bank_account_last4', sql`${t.last4} = '' or ${t.last4} ~ '^[0-9]{4}$'`),
    check('bank_account_use', sql`${t.use} in ('living', 'subs', 'saving', 'invest', 'other')`),
    check(
      'bank_account_amounts_nonneg',
      sql`${t.buffer} >= 0 and ${t.amount} >= 0 and (${t.goal} is null or ${t.goal} >= 0) and (${t.annualLimit} is null or ${t.annualLimit} >= 0)`,
    ),
    check(
      'bank_account_ratio_range',
      sql`${t.ratio} is null or (${t.ratio} >= 0 and ${t.ratio} <= 1)`,
    ),
    check('bank_account_from_ym', sql`${t.from} is null or ${t.from} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check(
      'bank_account_stop_ym',
      sql`${t.stopFrom} is null or ${t.stopFrom} ~ '^[0-9]{4}-[0-9]{2}$'`,
    ),
  ],
)

/**
 * A balance written down on a date (spec 013 S-6): the projection starts from the last one. `deposit` is money put in at
 * once that day (a maturity payout, …): the yearly contribution counts it (review 1 F-12, user: "잔액 기록에 '넣은 돈' 표시").
 * The balance may be below zero (an overdraft; spec 026 R-1); the deposit may not.
 */
export const accountBalance = pgTable(
  'account_balance',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    accountId: text('account_id').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    amount: integer('amount').notNull(),
    deposit: integer('deposit'),
    note: text('note'),
  },
  (t) => [
    userScoped(t.userId),
    unique('account_balance_user_id_id').on(t.userId, t.id),
    check('account_balance_deposit_nonneg', sql`${t.deposit} is null or ${t.deposit} >= 0`),
    foreignKey({
      name: 'account_balance_account_fk',
      columns: [t.userId, t.accountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }).onDelete('cascade'),
  ],
)

/**
 * A regular transfer between two of the user's accounts (spec 019 S-8, S-9): `amount` leaves `from_account_id` and
 * comes into `to_account_id` on day `day` of every month from `from_ym` on, until `stop_ym` (that month and later:
 * nothing; null = no end). A day past a month's end is its last day; `shift` is the weekend and holiday rule (the three
 * values of the dates of `settings`). Money moving between accounts: it is not part of the left over or the
 * distribution. Deleting either account deletes the transfer (the API does it first, logged; the cascade is a backstop).
 */
export const accountTransfer = pgTable(
  'account_transfer',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    fromAccountId: text('from_account_id').notNull(),
    toAccountId: text('to_account_id').notNull(),
    amount: integer('amount').notNull(),
    day: smallint('day').notNull(),
    fromYm: ym('from_ym').notNull(),
    stopYm: ym('stop_ym'),
    shift: text('shift').$type<'none' | 'before' | 'after'>().notNull().default('none'),
    note: text('note'),
    /** The icon the money flow draws for it (spec 019 S-24, the S-19 rule): a kit icon name; null = the receiving account's, else the default. */
    icon: text('icon'),
  },
  (t) => [
    userScoped(t.userId),
    unique('account_transfer_user_id_id').on(t.userId, t.id),
    check(
      'account_transfer_icon_len',
      sql`${t.icon} is null or char_length(${t.icon}) between 1 and 40`,
    ),
    foreignKey({
      name: 'account_transfer_from_fk',
      columns: [t.userId, t.fromAccountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'account_transfer_to_fk',
      columns: [t.userId, t.toAccountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }).onDelete('cascade'),
    check('account_transfer_amount_pos', sql`${t.amount} >= 1`),
    check('account_transfer_day', sql`${t.day} between 1 and 31`),
    check('account_transfer_accounts', sql`${t.fromAccountId} <> ${t.toAccountId}`),
    check('account_transfer_from_ym', sql`${t.fromYm} ~ '^[0-9]{4}-[0-9]{2}$'`),
    check(
      'account_transfer_stop_ym',
      sql`${t.stopYm} is null or (${t.stopYm} ~ '^[0-9]{4}-[0-9]{2}$' and ${t.stopYm} > ${t.fromYm})`,
    ),
    check('account_transfer_shift', sql`${t.shift} in ('none', 'before', 'after')`),
  ],
)

/**
 * An outgo card of the money flow (spec 019 S-35, the user's model 2026-12-01): not an account but a bundle of what goes
 * out, attached to an income card or an account (allotment) card. 'regular' (정기지출: subscriptions, living items) and
 * 'general' (일반지출: spendings, credit cards) hold items (`outgo_card_item`); 'deposit' (예적금) names one account and
 * shows what goes into it that month. Its source is exactly one of `source_account_id` (an account) and `source_income`
 * ('salary' or an income item's id). The API deletes a card whose account or income goes (logged) before the row does.
 */
export const outgoCard = pgTable(
  'outgo_card',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    kind: text('kind').$type<'regular' | 'general' | 'deposit'>().notNull(),
    name: text('name').notNull(),
    icon: text('icon'),
    /** Its tag colour on the flow map (spec 027 R-3, D-3): one of TAG_COLORS; null = none. */
    color: text('color'),
    sourceAccountId: text('source_account_id'),
    sourceIncome: text('source_income'),
    depositAccountId: text('deposit_account_id'),
  },
  (t) => [
    userScoped(t.userId),
    unique('outgo_card_user_id_id').on(t.userId, t.id),
    check('outgo_card_kind', sql`${t.kind} in ('regular', 'general', 'deposit')`),
    check('outgo_card_icon_len', sql`${t.icon} is null or char_length(${t.icon}) between 1 and 40`),
    check(
      'outgo_card_color',
      sql`${t.color} is null or ${t.color} in ('rose', 'plum', 'sky', 'lime', 'yellow', 'olive', 'brown', 'slate')`,
    ),
    check(
      'outgo_card_one_source',
      sql`(${t.sourceAccountId} is null) <> (${t.sourceIncome} is null)`,
    ),
    check('outgo_card_deposit', sql`(${t.kind} = 'deposit') = (${t.depositAccountId} is not null)`),
    foreignKey({
      name: 'outgo_card_source_fk',
      columns: [t.userId, t.sourceAccountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }),
    foreignKey({
      name: 'outgo_card_deposit_fk',
      columns: [t.userId, t.depositAccountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }),
  ],
)

/**
 * One item of an outgo card (spec 019 S-35): a subscription, a living item, a spending or a credit card, by type and id.
 * One item is in one card only (the user's rule): unique per user, type and id. The API removes an item whose row goes.
 */
export const outgoCardItem = pgTable(
  'outgo_card_item',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    cardId: text('card_id').notNull(),
    itemType: text('item_type').$type<'subscription' | 'living' | 'spending' | 'card'>().notNull(),
    itemId: text('item_id').notNull(),
  },
  (t) => [
    userScoped(t.userId),
    unique('outgo_card_item_one_card').on(t.userId, t.itemType, t.itemId),
    check(
      'outgo_card_item_type',
      sql`${t.itemType} in ('subscription', 'living', 'spending', 'card')`,
    ),
    foreignKey({
      name: 'outgo_card_item_card_fk',
      columns: [t.userId, t.cardId],
      foreignColumns: [outgoCard.userId, outgoCard.id],
    }).onDelete('cascade'),
  ],
)
