import { randomUUID } from 'node:crypto'

import { and, eq, ne, or } from 'drizzle-orm'
import type { z } from 'zod'

import { type Recorder } from '../changes'
import type { Db } from '../db/client'
import * as t from '../db/schema'
import { m, type Msg } from '../messages'
import { outgoItemInfo, type OutgoType } from '../outgo'
import * as v from '../validation'
import { type Row } from './errors'
import { deleteLogged, deleteChildren } from './helpers'

// ── Outgo cards (spec 019 S-35) ──

/** Delete, with logs, the outgo-card items that are row `id` of item type `type` (its row goes; no refusal, S-35). */
export async function dropOutgoItems(
  q: Db,
  rec: Recorder,
  uid: string,
  type: OutgoType,
  id: string,
) {
  const oi = t.outgoCardItem
  const rows = await q
    .delete(oi)
    .where(and(eq(oi.userId, uid), eq(oi.itemType, type), eq(oi.itemId, id)))
    .returning()
  for (const r of rows) await rec.record(oi, { id: r.id }, 'delete', r as Row, null)
}

/** Delete, with logs, the outgo cards attached to account `id` or showing it (a deposit card), and their items first. */
export async function dropOutgoCardsOf(
  q: Db,
  rec: Recorder,
  uid: string,
  where: { accountId?: string; income?: string },
) {
  const oc = t.outgoCard
  const cond = where.accountId
    ? or(eq(oc.sourceAccountId, where.accountId), eq(oc.depositAccountId, where.accountId))
    : eq(oc.sourceIncome, where.income!)
  const cards = await q
    .select({ id: oc.id })
    .from(oc)
    .where(and(eq(oc.userId, uid), cond))
  for (const c of cards) {
    await deleteChildren(q, rec, uid, oc, c.id)
    await deleteLogged(q, rec, oc, uid, { id: c.id })
  }
}

/**
 * The rules of an outgo card's write (spec 019 S-35): its income source is the salary or one of the user's incomes; each
 * item is one of the user's rows (else the same 'not found' as a bad reference), is in no other outgo card (the user's
 * rule: one item in one card), and — when it has its own paying account (a subscription's card or account, a card's
 * paying account, a card spending's card) — the card hangs off that account (an income card's account is the one the
 * salary comes into, where the incomes are split). `items` left out of an update: the saved ones are checked.
 */
export async function outgoProblem(
  q: Db,
  uid: string,
  x: z.infer<typeof v.outgoCard>,
  id?: string,
): Promise<Msg | null> {
  if (x.sourceIncome && x.sourceIncome !== 'salary') {
    const [inc] = await q
      .select({ id: t.incomeItem.id })
      .from(t.incomeItem)
      .where(and(eq(t.incomeItem.userId, uid), eq(t.incomeItem.id, x.sourceIncome)))
    if (!inc) return m('fkMissing')
  }
  const oi = t.outgoCardItem
  const items =
    x.items === undefined && id && x.kind !== 'deposit'
      ? (
          await q
            .select()
            .from(oi)
            .where(and(eq(oi.userId, uid), eq(oi.cardId, id)))
        ).map((r) => ({ type: r.itemType, id: r.itemId }))
      : v.outgoItemsOf(x)
  if (!items.length) return null
  const [s] = await q
    .select({ pay: t.settings.payAccountId })
    .from(t.settings)
    .where(eq(t.settings.userId, uid))
  const source = x.sourceAccountId ?? s?.pay ?? null
  for (const it of items) {
    const info = await outgoItemInfo(q, uid, it.type, it.id)
    if (!info) return m('fkMissing')
    const [taken] = await q
      .select({ name: t.outgoCard.name })
      .from(oi)
      .innerJoin(t.outgoCard, and(eq(t.outgoCard.userId, oi.userId), eq(t.outgoCard.id, oi.cardId)))
      .where(
        and(
          eq(oi.userId, uid),
          eq(oi.itemType, it.type),
          eq(oi.itemId, it.id),
          id ? ne(oi.cardId, id) : undefined,
        ),
      )
      .limit(1)
    if (taken) return m('outgoItemTaken', { name: info.name, card: taken.name })
    if (info.account && info.account !== source) {
      const [a] = await q
        .select({ name: t.bankAccount.name })
        .from(t.bankAccount)
        .where(and(eq(t.bankAccount.userId, uid), eq(t.bankAccount.id, info.account)))
      return m('outgoItemAccount', { name: info.name, account: a?.name ?? info.account })
    }
  }
  return null
}

/** Write an outgo card's items (spec 019 S-35): only what differs is written (and logged); left out of an update = kept. */
export async function writeOutgoItems(
  q: Db,
  rec: Recorder,
  uid: string,
  cardId: string,
  x: z.infer<typeof v.outgoCard>,
) {
  const oi = t.outgoCardItem
  const have = await q
    .select()
    .from(oi)
    .where(and(eq(oi.userId, uid), eq(oi.cardId, cardId)))
    .orderBy(oi.seq)
  if (x.items === undefined && x.kind !== 'deposit')
    return { items: have.map((r) => ({ type: r.itemType, id: r.itemId })) }
  const want = v.outgoItemsOf(x)
  const key = (type: string, id: string) => `${type}:${id}`
  const wanted = new Set(want.map((i) => key(i.type, i.id)))
  for (const old of have)
    if (!wanted.has(key(old.itemType, old.itemId)))
      await deleteLogged(q, rec, oi, uid, { id: old.id })
  for (const i of want) {
    if (have.some((h) => key(h.itemType, h.itemId) === key(i.type, i.id))) continue
    const [written] = await q
      .insert(oi)
      .values({ userId: uid, id: randomUUID(), cardId, itemType: i.type, itemId: i.id })
      .returning()
    await rec.record(oi, { id: written!.id }, 'insert', null, written as Row)
  }
  return { items: want }
}
