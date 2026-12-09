import { and, eq, inArray, sql } from 'drizzle-orm'

import type { Db } from '../db/client'
import * as t from '../db/schema'
import { m, type Msg } from '../messages'

/** Is a buffer use paid through `cardIds` (S-8)? */
export async function bufferUses(q: Db, uid: string, cardIds: string[]) {
  if (!cardIds.length) return false
  const [hit] = await q
    .select({ id: t.spending.id })
    .from(t.spending)
    .where(
      and(
        eq(t.spending.userId, uid),
        eq(t.spending.how, 'buffer'),
        inArray(t.spending.cardId, cardIds),
      ),
    )
    .limit(1)
  return !!hit
}

/**
 * Is `code` a currency the user can price (spec 013 S-23, A-35)? KRW and USD always; any other code needs a row in the
 * currency list. Every write holds the user's `data` lock, so a currency cannot go between this check and the write.
 */
export async function currencyProblem(
  q: Db,
  uid: string,
  code: string | undefined,
): Promise<Msg | null> {
  if (code === undefined || code === 'KRW' || code === 'USD') return null
  const [hit] = await q
    .select({ id: t.foreignCurrency.id })
    .from(t.foreignCurrency)
    .where(and(eq(t.foreignCurrency.userId, uid), eq(t.foreignCurrency.code, code)))
    .limit(1)
  return hit ? null : m('currencyUnknown', { code })
}

/** Does a subscription, a plan change or a spending use `code` (spec 013 A-35)? */
export async function currencyUsed(q: Db, uid: string, code: string): Promise<boolean> {
  const [s] = await q
    .select({ id: t.subscription.id })
    .from(t.subscription)
    .where(and(eq(t.subscription.userId, uid), eq(t.subscription.currency, code)))
    .limit(1)
  if (s) return true
  const [c] = await q
    .select({ id: t.planChange.id })
    .from(t.planChange)
    .where(and(eq(t.planChange.userId, uid), sql`${t.planChange.to}->>'currency' = ${code}`))
    .limit(1)
  if (c) return true
  const [p] = await q
    .select({ id: t.spending.id })
    .from(t.spending)
    .where(and(eq(t.spending.userId, uid), eq(t.spending.currency, code)))
    .limit(1)
  return !!p
}
