// Outgo-card items and their paying accounts (spec 019 S-35), shared by the writes (ops.ts) and the revert (changes.ts).
import { and, eq } from 'drizzle-orm'

import type { Recorder } from './changes'
import type { Db } from './db/client'
import * as t from './db/schema'
import type { OUTGO_ITEM_TYPES } from './validation'

export type OutgoType = (typeof OUTGO_ITEM_TYPES)[number]

/** An item's name and the account it is paid from by its own way of paying (spec 019 S-35); null when it is not the user's. */
export async function outgoItemInfo(
  q: Db,
  uid: string,
  type: OutgoType,
  id: string,
): Promise<{ name: string; account: string | null } | null> {
  const cardAccount = async (cardId: string | null | undefined) => {
    if (!cardId) return null
    const [c] = await q
      .select({ accountId: t.card.accountId })
      .from(t.card)
      .where(and(eq(t.card.userId, uid), eq(t.card.id, cardId)))
    return c?.accountId ?? null
  }
  if (type === 'subscription') {
    const [s] = await q
      .select({
        name: t.subscription.name,
        cardId: t.subscription.cardId,
        accountId: t.subscription.accountId,
      })
      .from(t.subscription)
      .where(and(eq(t.subscription.userId, uid), eq(t.subscription.id, id)))
    return s
      ? { name: s.name, account: s.cardId ? await cardAccount(s.cardId) : (s.accountId ?? null) }
      : null
  }
  if (type === 'card') {
    const [c] = await q
      .select({ name: t.card.name, accountId: t.card.accountId })
      .from(t.card)
      .where(and(eq(t.card.userId, uid), eq(t.card.id, id)))
    return c ? { name: c.name, account: c.accountId ?? null } : null
  }
  if (type === 'spending') {
    const [s] = await q
      .select({ name: t.spending.name, payBy: t.spending.payBy, cardId: t.spending.cardId })
      .from(t.spending)
      .where(and(eq(t.spending.userId, uid), eq(t.spending.id, id)))
    return s
      ? { name: s.name, account: s.payBy === 'card' ? await cardAccount(s.cardId) : null }
      : null
  }
  const [l] = await q
    .select({ name: t.livingItem.name })
    .from(t.livingItem)
    .where(and(eq(t.livingItem.userId, uid), eq(t.livingItem.id, id)))
  return l ? { name: l.name, account: null } : null
}

/**
 * Take out of their cards, with logs in `rec` (like a delete: reverting the set puts them back), the outgo-card items that
 * no longer fit (rc2-15c, review rc2-r10 F-3): the item is gone, or it has its own paying account now and that is not the
 * account its card leaves (the card's account; an income card's is the account the salary comes into). Run after a write
 * or a revert that can change an item's paying account — a subscription's way of paying, a card's paying account, a card
 * spending's card, the salary's account — so a card never holds an item its own save would refuse. Refuses nothing.
 */
export async function dropUnfitOutgoItems(q: Db, uid: string, rec: Recorder): Promise<void> {
  const oi = t.outgoCardItem
  const oc = t.outgoCard
  const rows = await q
    .select({ item: oi, sourceAccountId: oc.sourceAccountId })
    .from(oi)
    .innerJoin(oc, and(eq(oc.userId, oi.userId), eq(oc.id, oi.cardId)))
    .where(eq(oi.userId, uid))
  if (!rows.length) return
  const [s] = await q
    .select({ pay: t.settings.payAccountId })
    .from(t.settings)
    .where(eq(t.settings.userId, uid))
  for (const { item, sourceAccountId } of rows) {
    const info = await outgoItemInfo(q, uid, item.itemType, item.itemId)
    const source = sourceAccountId ?? s?.pay ?? null
    if (info && (!info.account || info.account === source)) continue
    await q.delete(oi).where(and(eq(oi.userId, uid), eq(oi.id, item.id)))
    await rec.record(oi, { id: item.id }, 'delete', item as Record<string, unknown>, null)
  }
}
