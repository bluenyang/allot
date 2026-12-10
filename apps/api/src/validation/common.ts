import { z } from 'zod'

/** A real calendar date (rejects 2031-02-30), YYYY-MM-DD. */
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'dateFormat')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`)
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
  }, 'dateInvalid')
export const ym = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'monthFormat')
// Bounds match the column types: integer, numeric(12,2), numeric(8,2) (the USD settings rate), numeric(14,6) (listed and spending rates, A-43), numeric(5,2).
export const INT_MAX = 2_147_483_647
export const won = z.number().int().min(0).max(INT_MAX, 'amountTooBig')
/** A balance, which may be below zero (an overdraft; spec 026 R-1): the integer column's range both ways. */
export const signedWon = z
  .number()
  .int()
  .min(-INT_MAX, 'amountTooSmall')
  .max(INT_MAX, 'amountTooBig')
export const day = z.number().int().min(1).max(31)
export const text = z.string().trim()
export const optText = z.string().trim().optional()

/** A currency code (spec 013 S-23, S-26): KRW, USD or a code in the user's list (that part is checked in the API). */
export const currency = z.string().regex(/^[A-Z]{3}$/, 'currencyCode')
export const cycle = z.enum(['monthly', 'yearly'])
export const subStatus = z.enum(['active', 'cancelled', 'company'])
export const payPath = z.enum(['direct', 'google', 'apple', 'telecom'])
export const category = z.enum(['ai', 'telecom', 'content', 'tool', 'insurance', 'life', 'other'])

/** What a monthly date does on a weekend or holiday (spec 007 S-10; one for each date since spec 018 S-1). */
export const dayShift = z.enum(['none', 'before', 'after'])

/** What a month is counted by, and which calendar month names a period (spec 018 S-3, S-12). */
export const monthBasis = z.enum(['calendar', 'card', 'pay'])
export const monthNaming = z.enum(['auto', 'start', 'end'])
