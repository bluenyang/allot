import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

import { bankAccount } from './accounts'
import { allocationKind, seq, userScoped, owner, ym } from './common'
import { livingItem, phase } from './plan'

/** Where the monthly pay goes. Names are the user's data, never code. */
export const allocationTarget = pgTable(
  'allocation_target',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    kind: allocationKind('kind').notNull(),
    note: text('note'),
    /** The account the target's money goes to (spec 013 S-5). */
    accountId: text('account_id'),
    /**
     * How its amount is found (spec 019 S-26; the kind is only its label, S-25): 'amount' = the phase's amount (고정),
     * 'outgo' = what leaves its account that month (나가는 만큼, `outgoPlan`), 'remainder' = the left over (여유 전부, the
     * remainder target). Migration 0058 set it from the kind (S-29); Savings and Investment keep 'amount' and take their items' sum.
     */
    amountMode: text('amount_mode')
      .$type<'amount' | 'outgo' | 'remainder'>()
      .notNull()
      .default('amount'),
    /** The icon the screens draw for it (spec 019 S-19): a kit icon name; null = the default of its kind. */
    icon: text('icon'),
    /**
     * The months a fixed target sends in (spec 019 S-16, rc2-7b): from `fromYm` (null = from the start) until the month
     * before `stopYm` (null = no end). Changing its sending account keeps its past months: the target stops at the change
     * month and regular transfers carry its amounts from there; the way back starts a target at the change month.
     */
    fromYm: ym('from_ym'),
    stopYm: ym('stop_ym'),
  },
  (t) => [
    userScoped(t.userId),
    unique('allocation_target_user_id_id').on(t.userId, t.id),
    check(
      'allocation_target_from_ym',
      sql`${t.fromYm} is null or ${t.fromYm} ~ '^[0-9]{4}-[0-9]{2}$'`,
    ),
    check(
      'allocation_target_stop_ym',
      sql`${t.stopYm} is null or ${t.stopYm} ~ '^[0-9]{4}-[0-9]{2}$'`,
    ),
    check(
      'allocation_target_amount_mode',
      sql`${t.amountMode} in ('amount', 'outgo', 'remainder')`,
    ),
    check(
      'allocation_target_icon_len',
      sql`${t.icon} is null or char_length(${t.icon}) between 1 and 40`,
    ),
    foreignKey({
      name: 'allocation_target_account_fk',
      columns: [t.userId, t.accountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }),
    // living, subscriptions and remainder exist at most once each, per user; saving and invest once per account since
    // spec 019 rc2-15b (S-25: a 저축 / 투자 target per item account), so they are not in this index any more
    // (named by the enum's first values only: 'saving' and 'invest' were added later, and the migrations run in one
    // transaction, where a value added in it cannot be used yet)
    uniqueIndex('allocation_target_single_kind')
      .on(t.userId, t.kind)
      .where(sql`${t.kind} in ('living', 'subscriptions', 'remainder')`),
  ],
)

/** Fixed amount per phase and target (fixed targets only; checked in the API). */
export const phaseAmount = pgTable(
  'phase_amount',
  {
    userId: owner(),
    phaseId: text('phase_id').notNull(),
    targetId: text('target_id').notNull(),
    amount: integer('amount').notNull(),
  },
  (t) => [
    userScoped(t.userId),
    primaryKey({ columns: [t.phaseId, t.targetId] }),
    foreignKey({
      name: 'phase_amount_phase_fk',
      columns: [t.userId, t.phaseId],
      foreignColumns: [phase.userId, phase.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'phase_amount_target_fk',
      columns: [t.userId, t.targetId],
      foreignColumns: [allocationTarget.userId, allocationTarget.id],
    }).onDelete('cascade'),
    check('phase_amount_nonneg', sql`${t.amount} >= 0`),
  ],
)

/** A living item's amount in one phase (spec 013 S-4); without one the item's own amount applies. */
export const livingPhaseAmount = pgTable(
  'living_phase_amount',
  {
    userId: owner(),
    phaseId: text('phase_id').notNull(),
    itemId: text('item_id').notNull(),
    amount: integer('amount').notNull(),
  },
  (t) => [
    userScoped(t.userId),
    primaryKey({ columns: [t.phaseId, t.itemId] }),
    foreignKey({
      name: 'living_phase_amount_phase_fk',
      columns: [t.userId, t.phaseId],
      foreignColumns: [phase.userId, phase.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'living_phase_amount_item_fk',
      columns: [t.userId, t.itemId],
      foreignColumns: [livingItem.userId, livingItem.id],
    }).onDelete('cascade'),
    check('living_phase_amount_nonneg', sql`${t.amount} >= 0`),
  ],
)

/** A Savings / Investment account's amount in one phase (amount split; spec 013 S-4). */
export const accountPhaseAmount = pgTable(
  'account_phase_amount',
  {
    userId: owner(),
    phaseId: text('phase_id').notNull(),
    accountId: text('account_id').notNull(),
    amount: integer('amount').notNull(),
  },
  (t) => [
    userScoped(t.userId),
    primaryKey({ columns: [t.phaseId, t.accountId] }),
    foreignKey({
      name: 'account_phase_amount_phase_fk',
      columns: [t.userId, t.phaseId],
      foreignColumns: [phase.userId, phase.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'account_phase_amount_account_fk',
      columns: [t.userId, t.accountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }).onDelete('cascade'),
    check('account_phase_amount_nonneg', sql`${t.amount} >= 0`),
  ],
)

/**
 * One month's amount of one target, in place of its phase amount for that month only (spec 013 S-14): fixed,
 * saving and invest targets (checked in the API). Deleting the target deletes it.
 */
export const monthAdjust = pgTable(
  'month_adjust',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    ym: ym('ym').notNull(),
    targetId: text('target_id').notNull(),
    amount: integer('amount').notNull(),
    reason: text('reason'),
  },
  (t) => [
    userScoped(t.userId),
    unique('month_adjust_user_id_id').on(t.userId, t.id),
    unique('month_adjust_user_ym_target').on(t.userId, t.ym, t.targetId),
    foreignKey({
      name: 'month_adjust_target_fk',
      columns: [t.userId, t.targetId],
      foreignColumns: [allocationTarget.userId, allocationTarget.id],
    }).onDelete('cascade'),
    check('month_adjust_amount_nonneg', sql`${t.amount} >= 0`),
    check('month_adjust_ym', sql`${t.ym} ~ '^[0-9]{4}-[0-9]{2}$'`),
  ],
)

/** How the remainder is split (the last item takes what is left). */
export const remainderSplit = pgTable(
  'remainder_split',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    code: text('code').notNull().default(''),
    ratio: numeric('ratio', { precision: 5, scale: 4, mode: 'number' }).notNull(),
  },
  (t) => [
    userScoped(t.userId),
    unique('remainder_split_user_id_id').on(t.userId, t.id),
    check('remainder_split_ratio_range', sql`${t.ratio} >= 0 and ${t.ratio} <= 1`),
  ],
)
