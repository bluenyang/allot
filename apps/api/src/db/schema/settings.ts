import type { HolidayRule } from '@allot/core/data/types'
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  foreignKey,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

import { bankAccount } from './accounts'
import { seq, userScoped, owner } from './common'
import { card } from './spending'

export const settings = pgTable(
  'settings',
  {
    userId: owner().primaryKey(),
    netPay: integer('net_pay').notNull(),
    fxRate: numeric('fx_rate', { precision: 8, scale: 2, mode: 'number' }).notNull(),
    fxBuffer: numeric('fx_buffer', { precision: 5, scale: 2, mode: 'number' }).notNull(),
    payDay: smallint('pay_day').notNull(),
    transferDay: smallint('transfer_day').notNull(),
    billingDay: smallint('billing_day').notNull(),
    subRound: integer('sub_round').notNull().default(10_000),
    /**
     * Monthly dates on a weekend or holiday: 'none' keeps them, 'before'/'after' move to a business day (spec 007 S-10).
     * One rule for each date (spec 018 S-1): the pay day, the transfer day and the card billing day (a card's own billing
     * day uses the billing rule). Up to 0.1.9 one column `day_shift` held the rule of all three; migration 0045 copied it
     * into these and 0046 dropped it.
     */
    payShift: text('pay_shift').$type<'none' | 'before' | 'after'>().notNull().default('none'),
    transferShift: text('transfer_shift')
      .$type<'none' | 'before' | 'after'>()
      .notNull()
      .default('none'),
    billingShift: text('billing_shift')
      .$type<'none' | 'before' | 'after'>()
      .notNull()
      .default('none'),
    /** How the Savings and Investment menus split their total (spec 013 S-3). */
    savingSplit: text('saving_split').$type<'amount' | 'ratio'>().notNull().default('amount'),
    investSplit: text('invest_split').$type<'amount' | 'ratio'>().notNull().default('ratio'),
    /** USD rate refreshed once a day from the public rate (spec 013 S-23); off = by hand, as before. */
    fxAuto: boolean('fx_auto').notNull().default(false),
    /** When the server last refreshed it, and why the last try failed (null after a success). Written by the server only. */
    fxAutoAt: timestamp('fx_auto_at', { withTimezone: true, mode: 'string' }),
    fxAutoError: text('fx_auto_error'),
    /**
     * What a "month" is (spec 018 S-3): 'calendar' = the 1st to the last day, 'card' = the usage period of the card
     * `month_basis_card_id` (calendar when there is no card or the card has no first day), 'pay' = from the actual pay
     * date to the day before the next one. The card id may stay while another basis is picked.
     */
    monthBasis: text('month_basis')
      .$type<'calendar' | 'card' | 'pay'>()
      .notNull()
      .default('calendar'),
    monthBasisCardId: text('month_basis_card_id'),
    /** Which calendar month a period is named after: where it starts, where it ends, or 'auto' (start when its first day is the 15th or earlier). */
    monthNaming: text('month_naming').$type<'auto' | 'start' | 'end'>().notNull().default('auto'),
    /**
     * The account the salary comes into (spec 019 S-10): one of the user's accounts, or null = the unnamed pay account, as
     * before. Deleting that account puts it back to null first (server/ops.ts), so this never refuses an account's delete.
     */
    payAccountId: text('pay_account_id'),
    /**
     * Days after an account's last balance record before the bell asks for a new one (spec 029 R-1, R-2, D-2); 0 turns off
     * both balance-record notices (R-1, R-3).
     */
    balanceStaleDays: integer('balance_stale_days').notNull().default(35),
  },
  (t) => [
    userScoped(t.userId),
    check('settings_saving_split', sql`${t.savingSplit} in ('amount', 'ratio')`),
    check('settings_invest_split', sql`${t.investSplit} in ('amount', 'ratio')`),
    check('settings_pay_shift', sql`${t.payShift} in ('none', 'before', 'after')`),
    check('settings_transfer_shift', sql`${t.transferShift} in ('none', 'before', 'after')`),
    check('settings_billing_shift', sql`${t.billingShift} in ('none', 'before', 'after')`),
    check('settings_month_basis', sql`${t.monthBasis} in ('calendar', 'card', 'pay')`),
    check('settings_month_naming', sql`${t.monthNaming} in ('auto', 'start', 'end')`),
    // The basis card is one of the user's own cards (the pattern of spending_card_fk). Deleting that card puts the basis
    // back first (server/ops.ts), so this never refuses a card delete.
    foreignKey({
      name: 'settings_month_basis_card_fk',
      columns: [t.userId, t.monthBasisCardId],
      foreignColumns: [card.userId, card.id],
    }),
    // one of the user's own accounts (spec 019 S-9), the pattern of the basis card
    foreignKey({
      name: 'settings_pay_account_fk',
      columns: [t.userId, t.payAccountId],
      foreignColumns: [bankAccount.userId, bankAccount.id],
    }),
  ],
)

/**
 * Display settings and theme, one row per user (spec 007 S-7, S-8). Text columns checked by zod,
 * so a new choice needs no enum migration. Null colours mean the default palette.
 */
export const preference = pgTable(
  'preference',
  {
    userId: owner().primaryKey(),
    themeMode: text('theme_mode').$type<'system' | 'light' | 'dark'>().notNull().default('light'),
    primary: text('primary'),
    accent: text('accent'),
    radius: text('radius').$type<'sharp' | 'base' | 'soft'>().notNull().default('base'),
    density: text('density').$type<'base' | 'compact'>().notNull().default('base'),
    dateFormat: text('date_format').$type<'iso' | 'dot' | 'us'>().notNull().default('iso'),
    amountUnit: text('amount_unit').$type<'won' | 'thousand' | 'man'>().notNull().default('won'),
    negative: text('negative').$type<'minus' | 'paren' | 'red'>().notNull().default('minus'),
    // Screen and message language (spec 008 S-9); null = follow the browser.
    language: text('language').$type<'ko' | 'en'>(),
    /** IANA time zone of "today" and "this month" on the screen, the server and MCP (spec 013 S-22). */
    timezone: text('timezone').notNull().default('Asia/Seoul'),
  },
  (t) => [userScoped(t.userId)],
)

/**
 * Holiday rule sets (spec 007 S-9). A built-in set ('kr') keeps its rules in code
 * (src/data/holidays-kr.ts) and only its on/off here; a user's own set keeps its rules (RRULE,
 * RDATE, EXDATE, substitute rule) in `rules`.
 */
export const holidaySet = pgTable(
  'holiday_set',
  {
    userId: owner(),
    id: text('id').primaryKey(),
    seq: seq(),
    name: text('name').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    builtin: text('builtin'),
    rules: jsonb('rules').$type<HolidayRule[]>().notNull().default([]),
  },
  (t) => [
    unique('holiday_set_user_id_id').on(t.userId, t.id),
    uniqueIndex('holiday_set_user_builtin')
      .on(t.userId, t.builtin)
      .where(sql`${t.builtin} is not null`),
    userScoped(t.userId),
  ],
)
