import { sql } from 'drizzle-orm'
import {
  check,
  date,
  foreignKey,
  integer,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

import { seq, userScoped, owner, ym } from './common'
import { subscription } from './plan'
import { spending } from './spending'

/**
 * What was really paid (spec 020 D-1): one row for a subscription's charge of one month (`subject` 'sub': `subId` and
 * `ym`, the month whose period holds the charge date), a lump-sum spending (`spend`: `spendingId`) or one round of an
 * installment, split or buffer use (`round`: `spendingId` and `roundNo`). `amount` is the KRW really charged (a foreign
 * charge too); `date` the day it was paid (shown only, any date); `source` who wrote it down. One row per key (the
 * partial unique indexes); the API writes a second one for the same key over the first (no refusal). Deleting the
 * subscription or spending deletes its rows (the API logs them first, as children; the cascade is the database's net).
 */
export const actualAmount = pgTable(
  'actual_amount',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    subject: text('subject').$type<'sub' | 'spend' | 'round'>().notNull(),
    subId: text('sub_id'),
    spendingId: text('spending_id'),
    roundNo: smallint('round_no'),
    ym: ym('ym'),
    amount: integer('amount').notNull(),
    date: date('date', { mode: 'string' }),
    source: text('source').$type<'receipt' | 'manual' | 'agent'>().notNull().default('manual'),
    note: text('note'),
  },
  (t) => [
    userScoped(t.userId),
    unique('actual_amount_user_id_id').on(t.userId, t.id),
    check('actual_amount_subject', sql`${t.subject} in ('sub', 'spend', 'round')`),
    check('actual_amount_source', sql`${t.source} in ('receipt', 'manual', 'agent')`),
    check('actual_amount_amount_nonneg', sql`${t.amount} >= 0`),
    // the columns of its subject, and only those
    check(
      'actual_amount_shape',
      sql`(${t.subject} = 'sub' and ${t.subId} is not null and ${t.ym} is not null and ${t.spendingId} is null and ${t.roundNo} is null)
    or (${t.subject} = 'spend' and ${t.spendingId} is not null and ${t.subId} is null and ${t.roundNo} is null and ${t.ym} is null)
    or (${t.subject} = 'round' and ${t.spendingId} is not null and ${t.roundNo} is not null and ${t.subId} is null and ${t.ym} is null)`,
    ),
    uniqueIndex('actual_amount_sub_key')
      .on(t.userId, t.subId, t.ym)
      .where(sql`${t.subject} = 'sub'`),
    uniqueIndex('actual_amount_spend_key')
      .on(t.userId, t.spendingId)
      .where(sql`${t.subject} = 'spend'`),
    uniqueIndex('actual_amount_round_key')
      .on(t.userId, t.spendingId, t.roundNo)
      .where(sql`${t.subject} = 'round'`),
    foreignKey({
      name: 'actual_amount_sub_fk',
      columns: [t.userId, t.subId],
      foreignColumns: [subscription.userId, subscription.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'actual_amount_spending_fk',
      columns: [t.userId, t.spendingId],
      foreignColumns: [spending.userId, spending.id],
    }).onDelete('cascade'),
  ],
)
