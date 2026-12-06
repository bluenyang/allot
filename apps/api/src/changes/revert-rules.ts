import { roundsProblem } from '@allot/core/spending-rules'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'

import type { Db } from '../db/client'
import * as t from '../db/schema'
import { m } from '../messages'
import { outgoItemInfo, type OutgoType } from '../outgo'
import { AMOUNT_KINDS } from '../validation'
import { RuleBroken } from './errors'
import { LINKS, childrenOf } from './links'
import { whereKey, readRow, type Recorder, type RowKey, type Row } from './recorder'

/** The outgo-card item type of a table's rows (spec 019 S-35). */
const OUTGO_TYPE = new Map<PgTable, string>([
  [t.subscription, 'subscription'],
  [t.livingItem, 'living'],
  [t.spending, 'spending'],
  [t.card, 'card'],
])

/**
 * Row `id` of `table` is going in a revert (spec 019 S-35): its outgo-card items go, and so do the outgo cards attached to
 * it or showing it (an account) or attached to it (an income), their items first — each logged in `rec`.
 */
export async function dropOutgoOf(
  q: Db,
  uid: string,
  table: PgTable,
  id: string | undefined,
  rec: Recorder,
) {
  if (!id) return
  const oi = t.outgoCardItem
  const oc = t.outgoCard
  const type = OUTGO_TYPE.get(table)
  if (type) {
    const rows = await q
      .delete(oi)
      .where(and(eq(oi.userId, uid), eq(oi.itemType, type as never), eq(oi.itemId, id)))
      .returning()
    for (const r of rows) await rec.record(oi, { id: r.id }, 'delete', r as Row, null)
    return
  }
  const cond =
    table === t.bankAccount
      ? or(eq(oc.sourceAccountId, id), eq(oc.depositAccountId, id))
      : table === t.incomeItem
        ? eq(oc.sourceIncome, id)
        : null
  if (!cond) return
  const cards = await q
    .select()
    .from(oc)
    .where(and(eq(oc.userId, uid), cond))
  for (const c of cards) {
    const items = await q
      .delete(oi)
      .where(and(eq(oi.userId, uid), eq(oi.cardId, c.id)))
      .returning()
    for (const r of items) await rec.record(oi, { id: r.id }, 'delete', r as Row, null)
    await q.delete(oc).where(and(eq(oc.userId, uid), eq(oc.id, c.id)))
    await rec.record(oc, { id: c.id }, 'delete', c as Row, null)
  }
}

/**
 * Whether a logged outgo card or item can come back now (spec 019 S-35, rc2-15b): a card while the account it hangs off
 * and the deposit account (or the income) exist; an item while the item itself exists (rc2-15c), its card exists and no
 * other card holds that item.
 */
export async function outgoComesBack(
  q: Db,
  uid: string,
  table: PgTable,
  row: Row,
): Promise<boolean> {
  const accountOk = async (id: unknown) => {
    if (typeof id !== 'string') return true
    const [a] = await q
      .select({ id: t.bankAccount.id })
      .from(t.bankAccount)
      .where(and(eq(t.bankAccount.userId, uid), eq(t.bankAccount.id, id)))
    return !!a
  }
  if (table === t.outgoCard) {
    if (!(await accountOk(row.sourceAccountId)) || !(await accountOk(row.depositAccountId)))
      return false
    const inc = row.sourceIncome
    if (typeof inc === 'string' && inc !== 'salary') {
      const [i] = await q
        .select({ id: t.incomeItem.id })
        .from(t.incomeItem)
        .where(and(eq(t.incomeItem.userId, uid), eq(t.incomeItem.id, inc)))
      if (!i) return false
    }
    return true
  }
  const oi = t.outgoCardItem
  if (!(await outgoItemInfo(q, uid, row.itemType as OutgoType, String(row.itemId)))) return false
  const [card] = await q
    .select({ id: t.outgoCard.id })
    .from(t.outgoCard)
    .where(and(eq(t.outgoCard.userId, uid), eq(t.outgoCard.id, String(row.cardId))))
  if (!card) return false
  const [held] = await q
    .select({ id: oi.id })
    .from(oi)
    .where(
      and(
        eq(oi.userId, uid),
        eq(oi.itemType, row.itemType as never),
        eq(oi.itemId, String(row.itemId)),
      ),
    )
    .limit(1)
  return !held
}

/** Whether both accounts of a logged regular transfer exist now (its `fromAccountId` and `toAccountId`). */
export async function bothAccounts(q: Db, uid: string, row: Row) {
  const ids = [row.fromAccountId, row.toAccountId].filter((x): x is string => typeof x === 'string')
  if (ids.length !== 2) return false
  const found = await q
    .select({ id: t.bankAccount.id })
    .from(t.bankAccount)
    .where(and(eq(t.bankAccount.userId, uid), inArray(t.bankAccount.id, ids)))
  return new Set(found.map((r) => r.id)).size === new Set(ids).size
}

/** The settings let go of account `id` as the salary's account (spec 019 S-9), logged; as an account's delete does. */
/** The targets that point to the account the salary comes into lose that link (spec 019 S-30), with logs. */
export async function unlinkPayTargets(q: Db, uid: string, rec: Recorder) {
  const settings = await readRow(q, t.settings, uid, {})
  const pay = settings?.payAccountId
  if (typeof pay !== 'string') return
  const rows = await q
    .select()
    .from(t.allocationTarget)
    .where(and(eq(t.allocationTarget.userId, uid), eq(t.allocationTarget.accountId, pay)))
  for (const old of rows as Row[]) {
    const key = { id: String(old.id) }
    const [written] = await q
      .update(t.allocationTarget)
      .set({ accountId: null })
      .where(whereKey(t.allocationTarget, uid, key))
      .returning()
    await rec.record(t.allocationTarget, key, 'update', old, written as Row)
  }
}

export async function dropPayAccountOf(q: Db, uid: string, id: string, rec: Recorder) {
  const current = await readRow(q, t.settings, uid, {})
  if (!current || current.payAccountId !== id) return
  const [written] = await q
    .update(t.settings)
    .set({ payAccountId: null })
    .where(whereKey(t.settings, uid, {}))
    .returning()
  await rec.record(t.settings, {}, 'update', current, written as Row)
}

export async function hasChildren(q: Db, uid: string, table: PgTable, key: RowKey) {
  for (const [child, fk] of [...childrenOf(table), ...(LINKS.get(table) ?? [])]) {
    if (child === t.accountTransfer) continue // they go with the account (dropTransfers), never a conflict
    const [hit] = await q
      .select({ n: sql<number>`1` })
      .from(child as never)
      .where(and(eq(child.userId, uid), eq(fk, key.id!)))
      .limit(1)
    if (hit) return true
  }
  return false
}

/**
 * The buffer uses (spec 013 S-8) whose card is gone or has no paying account, as a save refuses them, and their names. A
 * save keeps them valid, but rc.1 had no revert check, so data may already hold such a row.
 */
export async function looseBuffers(q: Db, uid: string): Promise<Map<string, string>> {
  const buffers = await q
    .select({ id: t.spending.id, name: t.spending.name, cardId: t.spending.cardId })
    .from(t.spending)
    .where(and(eq(t.spending.userId, uid), eq(t.spending.how, 'buffer')))
  if (!buffers.length) return new Map()
  const cards = await q
    .select({ id: t.card.id, accountId: t.card.accountId })
    .from(t.card)
    .where(eq(t.card.userId, uid))
  return new Map(
    buffers
      .filter((s) => !cards.find((c) => c.id === s.cardId)?.accountId)
      .map((s) => [s.id, s.name]),
  )
}

/**
 * The currency codes a subscription, a plan change or a spending uses that cannot be priced: not KRW or USD and not in the
 * currency list (spec 013 S-23). A save never makes one; a revert could (A-40).
 */
export async function unpricedCodes(q: Db, uid: string): Promise<Set<string>> {
  const used = new Set<string>()
  for (const r of await q
    .selectDistinct({ c: t.subscription.currency })
    .from(t.subscription)
    .where(eq(t.subscription.userId, uid)))
    used.add(r.c)
  for (const r of await q
    .selectDistinct({ c: t.spending.currency })
    .from(t.spending)
    .where(eq(t.spending.userId, uid)))
    used.add(r.c)
  for (const r of await q
    .selectDistinct({ c: sql<string | null>`${t.planChange.to}->>'currency'` })
    .from(t.planChange)
    .where(eq(t.planChange.userId, uid))) {
    if (r.c) used.add(r.c)
  }
  used.delete('KRW')
  used.delete('USD')
  if (!used.size) return used
  const listed = await q
    .select({ code: t.foreignCurrency.code })
    .from(t.foreignCurrency)
    .where(eq(t.foreignCurrency.userId, uid))
  for (const l of listed) used.delete(l.code)
  return used
}

/**
 * The API's own rules, over the user's whole data (the database checks the rest). `looseBefore` are the buffer uses that
 * had no paying card before the revert: only a buffer use the revert leaves without one refuses it. `unpricedBefore` are
 * the currency codes that could not be priced before it, the same way (A-40).
 */
export async function checkRules(
  q: Db,
  uid: string,
  looseBefore: ReadonlyMap<string, string>,
  unpricedBefore: ReadonlySet<string>,
) {
  // Every currency in use stays priced, as a save keeps it (spec 013 S-23, A-40, user: "거부 (Recommended)").
  for (const code of await unpricedCodes(q, uid)) {
    if (!unpricedBefore.has(code)) throw new RuleBroken(m('revertCurrency', { code }))
  }
  const phases = await q.select().from(t.phase).where(eq(t.phase.userId, uid))
  const end = (x: string | null) => x ?? '9999-12'
  for (const [i, a] of phases.entries()) {
    const b = phases.slice(i + 1).find((o) => o.from <= end(a.to) && a.from <= end(o.to))
    if (b)
      throw new RuleBroken(
        m('revertOverlap', { a: `${a.label} ${a.name}`, b: `${b.label} ${b.name}` }),
      )
  }
  const amounts = await q
    .select({ targetId: t.phaseAmount.targetId })
    .from(t.phaseAmount)
    .where(eq(t.phaseAmount.userId, uid))
  if (amounts.length) {
    const ids = [...new Set(amounts.map((a) => a.targetId))]
    const fixed = await q
      .select({ id: t.allocationTarget.id })
      .from(t.allocationTarget)
      .where(
        and(
          eq(t.allocationTarget.userId, uid),
          inArray(t.allocationTarget.id, ids),
          inArray(t.allocationTarget.kind, [...AMOUNT_KINDS]),
        ),
      )
    if (fixed.length !== ids.length) throw new RuleBroken(m('revertAmounts'))
  }
  // A month adjustment keeps a fixed, saving or invest target, as a save does (spec 013 S-14, S-26; review rc2-1 F-8,
  // user: "거부하도록 고침 (Recommended)").
  const adjusts = await q
    .select({ targetId: t.monthAdjust.targetId })
    .from(t.monthAdjust)
    .where(eq(t.monthAdjust.userId, uid))
  if (adjusts.length) {
    const ids = [...new Set(adjusts.map((a) => a.targetId))]
    const ok = await q
      .select({ id: t.allocationTarget.id })
      .from(t.allocationTarget)
      .where(
        and(
          eq(t.allocationTarget.userId, uid),
          inArray(t.allocationTarget.id, ids),
          inArray(t.allocationTarget.kind, [...AMOUNT_KINDS]),
        ),
      )
    if (ok.length !== ids.length) throw new RuleBroken(m('revertAdjusts'))
  }
  // Spendings: the same rule a save keeps for the rounds against count and how (src/lib/spending-rules.ts).
  const spendings = await q.select().from(t.spending).where(eq(t.spending.userId, uid))
  if (spendings.length) {
    const rounds = await q
      .select()
      .from(t.spendingRound)
      .where(eq(t.spendingRound.userId, uid))
      .orderBy(t.spendingRound.no)
    for (const s of spendings) {
      if (
        roundsProblem({
          how: s.how,
          count: s.count,
          rounds: rounds.filter((r) => r.spendingId === s.id),
        })
      ) {
        throw new RuleBroken(m('revertSpending', { name: s.name }))
      }
    }
    // A buffer use keeps a card with a paying account (spec 013 S-8, S-9; review 2 F-6, user: "거부하도록 고침 (Recommended)"):
    // refused when the revert makes one newly invalid, not for one that was so already (review rc2-1 F-7).
    for (const [sid, name] of await looseBuffers(q, uid)) {
      if (!looseBefore.has(sid)) throw new RuleBroken(m('revertBuffer', { name }))
    }
  }
}
