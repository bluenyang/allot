// Writes as operations (spec 009 S-1): one place for the rules of every write to a user's data.
// The screen's routes (server/routes.ts) apply one operation per request, an AI proposal applies a
// list of them in one transaction (server/proposals.ts): same validation, same locks, same overlap
// and kind rules, same change-set records. An operation is { resource, action, id?, data? };
// `data` is the resource's request body. Call everything here inside asUser(uid, …).
import { randomUUID } from 'node:crypto'

import type { AccountUse } from '@allot/core/data/types'
import { and, eq, getTableName, inArray, isNotNull, ne, or, sql } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import type { z } from 'zod'

import { childrenOf, keyOf, readRow, type Recorder, whereKey, type RowKey } from './changes'
import type { Db } from './db/client'
import type { OwnedTable } from './db/owned'
import * as t from './db/schema'
import { lockFor } from './db/scope'
import { m, issueMessage, MsgError, text, type Msg } from './messages'
import { dropUnfitOutgoItems, outgoItemInfo, type OutgoType } from './outgo'
import { out, type ListTable } from './state'
import * as v from './validation'

type Row = Record<string, unknown>

/** A rule the request breaks: the transaction rolls back and the client gets 400 with this message. */
export class Rejected extends MsgError {}

/** A rule one operation of a list breaks; `index` is its place in the list (0-based). */
export class OpRejected extends Rejected {
  constructor(
    public index: number,
    ref: Msg,
  ) {
    super(ref)
  }
}

/** The message for a database constraint error (a bad reference, a duplicate, a value out of range); null for any other error. */
export function constraintMessage(e: unknown): Msg | null {
  const err = e as { code?: string; cause?: { code?: string } }
  const code = err?.code ?? err?.cause?.code
  if (code === '23503') return m('fkMissing')
  if (code === '23505') return m('duplicate')
  if (['23514', '22P02', '22003', '22007', '22008'].includes(code ?? '')) return m('outOfRange')
  return null
}

/** Phases may not overlap (per user): [from, to] with an open end meaning "forever". */
export async function phaseOverlap(
  q: Db,
  uid: string,
  p: { from: string; to: string | null },
  exceptId?: string,
): Promise<Msg | null> {
  const mine = eq(t.phase.userId, uid)
  const others = await q
    .select()
    .from(t.phase)
    .where(exceptId ? and(mine, ne(t.phase.id, exceptId)) : mine)
  const end = (x: string | null) => x ?? '9999-12'
  const hit = others.find((o) => o.from <= end(p.to) && p.from <= end(o.to))
  return hit
    ? m('phaseOverlap', { label: hit.label, name: hit.name, from: hit.from, to: hit.to ?? '' })
    : null
}

/** Delete one row and log it (callers delete its children first, so cascades never fire unlogged). */
async function deleteLogged(q: Db, rec: Recorder, table: OwnedTable, uid: string, key: RowKey) {
  const [gone] = await q
    .delete(table)
    .where(whereKey(table, uid, key))
    .returning()
  if (gone) await rec.record(table, key, 'delete', gone as Row, null)
  return gone as Row | undefined
}

/** Delete, with logs, every row that references `id` in `table` (plan changes of a subscription, amounts of a phase or target). */
async function deleteChildren(q: Db, rec: Recorder, uid: string, table: PgTable, id: string) {
  for (const [child, fk] of childrenOf(table)) {
    const rows = await q
      .delete(child)
      .where(and(eq(child.userId, uid), eq(fk, id)))
      .returning()
    for (const r of rows as Row[]) await rec.record(child, keyOf(child, r), 'delete', r, null)
  }
}

/** Target kinds that may carry phase amounts and month adjustments (`validation.ts`). */
export const AMOUNT_KINDS = v.AMOUNT_KINDS

/**
 * Replace a phase's amounts; only fixed, saving and invest targets may carry one.
 * Target writes hold the user's allocation_target lock; taking it here means a target cannot
 * change kind between this check and the insert. Lock order is always phase → allocation_target
 * (target writes never take the phase lock), so the two cannot deadlock.
 */
async function writeAmounts(
  q: Db,
  rec: Recorder,
  uid: string,
  phaseId: string,
  amounts: Record<string, number>,
) {
  await lockFor(q, 'allocation_target', uid)
  const want = Object.fromEntries(Object.entries(amounts).filter(([, x]) => x !== 0))
  const ids = Object.keys(want)
  if (ids.length) {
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
    const ok = new Set(fixed.map((f) => f.id))
    const bad = ids.filter((i) => !ok.has(i))
    if (bad.length) throw new Rejected(m('amountsTargetsOnly'))
  }
  // Only what differs is written (and logged): removed, changed, added.
  const pa = t.phaseAmount
  const have = await q
    .select()
    .from(pa)
    .where(and(eq(pa.userId, uid), eq(pa.phaseId, phaseId)))
  for (const old of have) {
    const key = { phaseId, targetId: old.targetId }
    if (!(old.targetId in want)) await deleteLogged(q, rec, pa, uid, key)
    else if (want[old.targetId] !== old.amount) {
      const [written] = await q
        .update(pa)
        .set({ amount: want[old.targetId]! })
        .where(whereKey(pa, uid, key))
        .returning()
      await rec.record(pa, key, 'update', old, written as Row)
    }
  }
  for (const [targetId, amount] of Object.entries(want)) {
    if (have.some((h) => h.targetId === targetId)) continue
    const [written] = await q
      .insert(pa)
      .values({ userId: uid, phaseId, targetId, amount })
      .returning()
    await rec.record(pa, { phaseId, targetId }, 'insert', null, written as Row)
  }
  return { amounts: want }
}

/**
 * Replace the per-phase amounts of a living item or a Savings / Investment account (spec 013 S-4): only what
 * differs is written (and logged). `amounts` is phaseId → amount; 0 is kept (it means "nothing in that phase").
 */
async function writeItemAmounts(
  q: Db,
  rec: Recorder,
  uid: string,
  table: typeof t.livingPhaseAmount | typeof t.accountPhaseAmount,
  itemId: string,
  amounts: Record<string, number>,
) {
  const living = table === t.livingPhaseAmount
  const itemCol = living ? t.livingPhaseAmount.itemId : t.accountPhaseAmount.accountId
  const itemKey = living ? 'itemId' : 'accountId'
  const have = (await q
    .select()
    .from(table)
    .where(and(eq(table.userId, uid), eq(itemCol, itemId)))) as Row[]
  for (const old of have) {
    const phaseId = String(old.phaseId)
    const key = { phaseId, [itemKey]: itemId }
    if (!(phaseId in amounts)) await deleteLogged(q, rec, table, uid, key)
    else if (amounts[phaseId] !== old.amount) {
      const [written] = await q
        .update(table)
        .set({ amount: amounts[phaseId]! })
        .where(whereKey(table, uid, key))
        .returning()
      await rec.record(table, key, 'update', old, written as Row)
    }
  }
  for (const [phaseId, amount] of Object.entries(amounts)) {
    if (have.some((h) => h.phaseId === phaseId)) continue
    const [written] = await q
      .insert(table)
      .values({ userId: uid, phaseId, [itemKey]: itemId, amount } as never)
      .returning()
    await rec.record(table, { phaseId, [itemKey]: itemId }, 'insert', null, written as Row)
  }
  return { amounts: { ...amounts } }
}

/** Set `col` to null, with logs, in every row of `table` where it is `id` (a card's or a target's account, a spending's card, a subscription's card or account). */
async function unlink(
  q: Db,
  rec: Recorder,
  uid: string,
  table: OwnedTable & { id: PgColumn },
  col: PgColumn,
  id: string,
) {
  const rows = (await q
    .select()
    .from(table as never)
    .where(and(eq(table.userId, uid), eq(col, id)))) as Row[]
  for (const old of rows) {
    const key = { id: String(old.id) }
    const [written] = await q
      .update(table)
      .set({ [colName(table, col)]: null } as never)
      .where(whereKey(table, uid, key))
      .returning()
    await rec.record(table, key, 'update', old, written as Row)
  }
}
const colName = (table: PgTable, col: PgColumn) =>
  Object.entries(table as unknown as Record<string, unknown>).find(([, c]) => c === col)![0]

/**
 * The card `cardId` is going: the settings let go of it as the month basis card (spec 018 S-3, S-12), with a log, so the
 * foreign key never refuses a card's delete. A month counted by that card goes back to the calendar month; another
 * basis that only kept the card stays as it is. The settings lock is held, as for any write of that row.
 */
async function dropBasisCard(q: Db, rec: Recorder, uid: string, cardId: string) {
  await lockFor(q, 'settings', uid)
  const old = await readRow(q, t.settings, uid, {})
  if (!old || old.monthBasisCardId !== cardId) return
  const [written] = await q
    .update(t.settings)
    .set({
      monthBasisCardId: null,
      ...(old.monthBasis === 'card' ? { monthBasis: 'calendar' as const } : {}),
    })
    .where(whereKey(t.settings, uid, {}))
    .returning()
  await rec.record(t.settings, {}, 'update', old, written as Row)
}

/**
 * The account `accountId` is going: the settings let go of it as the account the salary comes into (spec 019 S-9), with
 * a log, so the foreign key never refuses an account's delete. The settings lock is held, as for any write of that row.
 */
async function dropPayAccount(q: Db, rec: Recorder, uid: string, accountId: string) {
  await lockFor(q, 'settings', uid)
  const old = await readRow(q, t.settings, uid, {})
  if (!old || old.payAccountId !== accountId) return
  const [written] = await q
    .update(t.settings)
    .set({ payAccountId: null })
    .where(whereKey(t.settings, uid, {}))
    .returning()
  await rec.record(t.settings, {}, 'update', old, written as Row)
}

// ── Outgo cards (spec 019 S-35) ──

/** Delete, with logs, the outgo-card items that are row `id` of item type `type` (its row goes; no refusal, S-35). */
async function dropOutgoItems(q: Db, rec: Recorder, uid: string, type: OutgoType, id: string) {
  const oi = t.outgoCardItem
  const rows = await q
    .delete(oi)
    .where(and(eq(oi.userId, uid), eq(oi.itemType, type), eq(oi.itemId, id)))
    .returning()
  for (const r of rows) await rec.record(oi, { id: r.id }, 'delete', r as Row, null)
}

/** Delete, with logs, the outgo cards attached to account `id` or showing it (a deposit card), and their items first. */
async function dropOutgoCardsOf(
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
async function outgoProblem(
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
async function writeOutgoItems(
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

/** Is a buffer use paid through `cardIds` (S-8)? */
async function bufferUses(q: Db, uid: string, cardIds: string[]) {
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
async function currencyProblem(q: Db, uid: string, code: string | undefined): Promise<Msg | null> {
  if (code === undefined || code === 'KRW' || code === 'USD') return null
  const [hit] = await q
    .select({ id: t.foreignCurrency.id })
    .from(t.foreignCurrency)
    .where(and(eq(t.foreignCurrency.userId, uid), eq(t.foreignCurrency.code, code)))
    .limit(1)
  return hit ? null : m('currencyUnknown', { code })
}

/** Does a subscription, a plan change or a spending use `code` (spec 013 A-35)? */
async function currencyUsed(q: Db, uid: string, code: string): Promise<boolean> {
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

/** The three coded living items as the old living row (spec 013 S-2): what /api/state answers as `living`. */
export async function livingOf(q: Db, uid: string) {
  const rows = await q
    .select()
    .from(t.livingItem)
    .where(and(eq(t.livingItem.userId, uid), isNotNull(t.livingItem.code)))
  const of = (c: string) => rows.find((r) => r.code === c)?.amount ?? 0
  return { food: of('food'), transit: of('transit'), allowance: of('allowance') }
}

const LIVING_NAMES = {
  ko: { food: '식비', transit: '교통', allowance: '용돈' },
  en: { food: 'Food', transit: 'Transport', allowance: 'Allowance' },
} as const

/**
 * PUT /api/living and the AI resource `living` (spec 013 S-2): the old three values are still accepted and
 * set the amounts of the three coded items; one that was deleted is made again, named in the user's language.
 */
async function applyLiving(
  q: Db,
  uid: string,
  rec: Recorder,
  input: { food: number; transit: number; allowance: number },
): Promise<OpResult> {
  await lockFor(q, 'living', uid)
  const li = t.livingItem
  const [pref] = await q
    .select({ language: t.preference.language })
    .from(t.preference)
    .where(eq(t.preference.userId, uid))
  const names = LIVING_NAMES[pref?.language === 'en' ? 'en' : 'ko']
  for (const code of ['food', 'transit', 'allowance'] as const) {
    const [old] = await q
      .select()
      .from(li)
      .where(and(eq(li.userId, uid), eq(li.code, code)))
      .for('update')
    if (old) {
      if (old.amount === input[code]) continue
      const [written] = await q
        .update(li)
        .set({ amount: input[code] })
        .where(whereKey(li, uid, { id: old.id }))
        .returning()
      await rec.record(li, { id: old.id }, 'update', old as Row, written as Row)
    } else {
      const [written] = await q
        .insert(li)
        .values({
          userId: uid,
          id: randomUUID(),
          name: names[code],
          kind: names[code],
          amount: input[code],
          code,
        })
        .returning()
      await rec.record(li, { id: written!.id }, 'insert', null, written as Row)
    }
  }
  return { found: true, row: await livingOf(q, uid) }
}

/**
 * Replace a spending's rounds with the given ones: only what differs is written (and logged).
 * A round is a row of its spending alone, so the spending's own lock (`data`) is all it needs.
 */
async function writeRounds(
  q: Db,
  rec: Recorder,
  uid: string,
  spendingId: string,
  rounds: z.infer<typeof v.spending>['rounds'],
) {
  const sr = t.spendingRound
  const have = await q
    .select()
    .from(sr)
    .where(and(eq(sr.userId, uid), eq(sr.spendingId, spendingId)))
  const want = new Map(rounds.map((r) => [r.no, r]))
  for (const old of have) {
    const key = { spendingId, no: String(old.no) }
    const next = want.get(old.no)
    if (!next) await deleteLogged(q, rec, sr, uid, key)
    else {
      const [written] = await q
        .update(sr)
        .set({ date: next.date, amount: next.amount, state: next.state, edited: next.edited })
        .where(whereKey(sr, uid, key))
        .returning()
      await rec.record(sr, key, 'update', old, written as Row)
    }
  }
  for (const r of rounds) {
    if (have.some((h) => h.no === r.no)) continue
    const [written] = await q
      .insert(sr)
      .values({ ...r, userId: uid, spendingId })
      .returning()
    await rec.record(sr, { spendingId, no: String(r.no) }, 'insert', null, written as Row)
  }
  return {
    rounds: [...rounds]
      .sort((a, b) => a.no - b.no)
      .map(({ no, date, amount, state, edited }) => ({ no, date, amount, state, edited })),
  }
}

// ── Actual amounts (spec 020 D-1) ──
type ActualBody = z.infer<typeof v.actual>

/** The key columns of an actual amount: those of its subject, the others null (the body's other fields are not stored). */
function actualKey(x: ActualBody) {
  if (x.subject === 'sub')
    return { subject: x.subject, subId: x.subId!, ym: x.ym!, spendingId: null, roundNo: null }
  if (x.subject === 'spend')
    return { subject: x.subject, spendingId: x.spendingId!, subId: null, ym: null, roundNo: null }
  return {
    subject: x.subject,
    spendingId: x.spendingId!,
    roundNo: x.roundNo!,
    subId: null,
    ym: null,
  }
}

/**
 * What an actual amount is for is one of the user's rows (plan 1, threat 1): the subscription, the spending, and for a
 * round a round of that spending with that number — else the same 'not found' as a bad reference.
 */
async function actualProblem(q: Db, uid: string, x: ActualBody): Promise<Msg | null> {
  if (x.subject === 'sub') {
    const [s] = await q
      .select({ id: t.subscription.id })
      .from(t.subscription)
      .where(and(eq(t.subscription.userId, uid), eq(t.subscription.id, x.subId!)))
    return s ? null : m('fkMissing')
  }
  const [sp] = await q
    .select({ id: t.spending.id })
    .from(t.spending)
    .where(and(eq(t.spending.userId, uid), eq(t.spending.id, x.spendingId!)))
  if (!sp) return m('fkMissing')
  if (x.subject === 'spend') return null
  const sr = t.spendingRound
  const [r] = await q
    .select({ no: sr.no })
    .from(sr)
    .where(and(eq(sr.userId, uid), eq(sr.spendingId, x.spendingId!), eq(sr.no, x.roundNo!)))
  return r ? null : m('fkMissing')
}

/** The saved actual amount with the body's key, if any (one row per key, D-1). */
async function actualSame(q: Db, uid: string, x: ActualBody): Promise<string | null> {
  const a = t.actualAmount
  const k = actualKey(x)
  const where =
    k.subject === 'sub'
      ? and(eq(a.subId, k.subId), eq(a.ym, k.ym))
      : k.subject === 'spend'
        ? eq(a.spendingId, k.spendingId)
        : and(eq(a.spendingId, k.spendingId), eq(a.roundNo, k.roundNo!))
  const [row] = await q
    .select({ id: a.id })
    .from(a)
    .where(and(eq(a.userId, uid), eq(a.subject, k.subject), where))
    .limit(1)
  return row?.id ?? null
}

// ── Resources ──
interface ListResource {
  kind: 'list'
  table: ListTable
  schema: z.ZodType
  optional?: string[]
  /** Runs in the same transaction as the write, after the table lock; a message refuses it with 400. */
  check?: (q: Db, uid: string, input: never, id?: string) => Promise<Msg | null>
  /** The user's lock on this table is taken first, so checks cannot race. */
  lock?: boolean
  /** `optional` fields left out of an update keep their stored value instead of being cleared (spec 013 S-11). */
  keepOmitted?: boolean
  /** Locks a list of operations takes up front (in the global order), besides the table's own; a single write takes them where it needs them. */
  alsoLocks?: string[]
  /** The body as it is checked and written, from the saved row of an update (null for a create); runs before `check`. */
  prepare?: (input: never, before: Row | null) => unknown
  /** The row written for a body; `before` = the saved row of an update (null for a create). */
  toRow?: (input: never, before: Row | null) => Record<string, unknown>
  /** Same transaction, after the row is written; returns extra fields for the response (e.g. phase amounts). */
  afterWrite?: (
    q: Db,
    rec: Recorder,
    uid: string,
    id: string,
    input: never,
  ) => Promise<Record<string, unknown>>
  /** Same transaction (and lock) as the delete; a message refuses it with 400. */
  beforeDelete?: (q: Db, uid: string, id: string) => Promise<Msg | null>
  /** Same transaction, after beforeDelete and before the row goes: unlink rows that point at it (logged). */
  onDelete?: (q: Db, rec: Recorder, uid: string, id: string) => Promise<void>
  /**
   * The saved row with the same key as the body, for a table that keeps one row per key (spec 020 D-1): a create then
   * changes that row, and an update whose key is another row's changes that row and deletes its own — never a refusal.
   */
  sameKey?: (q: Db, uid: string, input: never) => Promise<string | null>
}

/** The one-row records of a user (no id; an update creates the row when there is none). */
interface SingleResource {
  kind: 'single'
  table: OwnedTable
  schema: z.ZodType
  lockName: string
  /** The row to write from the body and the row there is now. */
  full: (input: never, before: Row | null) => Row
  /** Locks a write takes before its own (in the global order): the tables `afterWrite` changes. */
  alsoLocks?: string[]
  /** Same transaction, after the row is written: other rows that follow it (logged in the same change set). */
  afterWrite?: (q: Db, rec: Recorder, uid: string, written: Row) => Promise<void>
}

// saving and invest once per account since spec 019 rc2-15b (S-25: a 저축 / 투자 target per item account)
const ONE_ONLY = {
  living: 'oneLiving',
  subscriptions: 'oneSubscriptions',
  remainder: 'oneRemainder',
} as const

const list = <T extends ListTable, S extends z.ZodType>(
  table: T,
  schema: S,
  o: Omit<
    ListResource,
    'kind' | 'table' | 'schema' | 'prepare' | 'check' | 'toRow' | 'afterWrite' | 'sameKey'
  > & {
    prepare?: (input: z.infer<S>, before: Row | null) => z.infer<S>
    check?: (q: Db, uid: string, input: z.infer<S>, id?: string) => Promise<Msg | null>
    sameKey?: (q: Db, uid: string, input: z.infer<S>) => Promise<string | null>
    toRow?: (input: z.infer<S>, before: Row | null) => Record<string, unknown>
    afterWrite?: (
      q: Db,
      rec: Recorder,
      uid: string,
      id: string,
      input: z.infer<S>,
    ) => Promise<Record<string, unknown>>
  } = {},
): ListResource => ({ kind: 'list', table, schema, ...o }) as ListResource

export const RESOURCES = {
  subscriptions: list(t.subscription, v.subscription, {
    // `cardId` and `accountId` (spec 018 S-8) are not in `optional`: left out of an update they are not in the row that
    // is written, so the saved way of paying stays (a client in the 0.1.9 shape does not erase it); null clears one,
    // and one named with a value clears the other (`toRow`).
    optional: ['note'],
    // KRW, USD or a code in the currency list (spec 013 S-23).
    check: (q, uid, x) => currencyProblem(q, uid, x.currency),
    // KRW items carry no VAT (the same rule the editor applied before). A card or an account, never both (spec 018
    // S-12): a body with both is refused by the schema; one that names only one with a value clears the other, saved
    // or not (`payRow`, A-37), so the two are never both set.
    toRow: (s) => ({ ...v.payRow(s), vat: s.currency === 'KRW' ? 0 : s.vat, note: s.note || null }),
    // spec 019 S-35: it leaves the outgo card that holds it (no refusal)
    onDelete: (q, rec, uid, id) => dropOutgoItems(q, rec, uid, 'subscription', id),
  }),
  'plan-changes': list(t.planChange, v.planChange, {
    check: (q, uid, x) => currencyProblem(q, uid, x.to.currency),
  }),
  phases: list(t.phase, v.phase, {
    optional: ['note'],
    lock: true,
    alsoLocks: ['allocation_target'],
    check: (q, uid, p, id) => phaseOverlap(q, uid, p, id),
    toRow: ({ amounts: _a, ...p }) => ({ ...p, note: p.note || null }),
    afterWrite: (q, rec, uid, id, p) => writeAmounts(q, rec, uid, id, p.amounts),
  }),
  events: list(t.planEvent, v.planEvent),
  checks: list(t.checkItem, v.checkItem),
  accounts: list(t.bankAccount, v.account, {
    // `note` is not cleared when it is left out: a client in the 0.1.6 shape keeps it (S-11, review 1 F-7);
    // an empty one is still answered as absent, as before (review 2 F-1).
    optional: ['note'],
    keepOmitted: true,
    // spec 023 R-1: a body in the 0.1.10 shape names `group`, not `use` — saving or invest is that use; null keeps the
    // saved use unless it is saving or invest (then other: the account leaves the menu, as it did); a new account other.
    prepare: (x, before) => {
      if (x.use !== undefined || x.group === undefined) return x
      const saved = before?.use as AccountUse | undefined
      return {
        ...x,
        use: x.group ?? (saved && saved !== 'saving' && saved !== 'invest' ? saved : 'other'),
      }
    },
    toRow: ({ amounts: _a, group: _g, ...x }) => ({
      ...x,
      ...(x.note === undefined ? {} : { note: x.note || null }),
    }),
    // Only a Savings / Investment item carries a monthly amount, a ratio or per-phase amounts (S-9): the use it
    // will have after this write, also when the body leaves it out (review 1 F-8).
    check: async (q, uid, x, id) => {
      const carries =
        (x.amount ?? 0) !== 0 ||
        (x.ratio ?? null) !== null ||
        Object.keys(x.amounts ?? {}).length > 0
      if (!carries) return null
      let use: string | undefined = x.use
      if (use === undefined && id) {
        const [row] = await q
          .select({ use: t.bankAccount.use })
          .from(t.bankAccount)
          .where(and(eq(t.bankAccount.userId, uid), eq(t.bankAccount.id, id)))
        use = row?.use
      }
      return use === 'saving' || use === 'invest' ? null : m('groupOnly')
    },
    afterWrite: async (q, rec, uid, id, x) =>
      x.amounts ? writeItemAmounts(q, rec, uid, t.accountPhaseAmount, id, x.amounts) : {},
    // An account whose buffer pays a buffer use (through one of its cards) cannot go (S-9).
    beforeDelete: async (q, uid, id) => {
      const cards = await q
        .select({ id: t.card.id })
        .from(t.card)
        .where(and(eq(t.card.userId, uid), eq(t.card.accountId, id)))
      return (await bufferUses(
        q,
        uid,
        cards.map((c) => c.id),
      ))
        ? m('accountBufferInUse')
        : null
    },
    onDelete: async (q, rec, uid, id) => {
      await unlink(q, rec, uid, t.card, t.card.accountId, id)
      await unlink(q, rec, uid, t.allocationTarget, t.allocationTarget.accountId, id)
      await unlink(q, rec, uid, t.scheduleItem, t.scheduleItem.accountId, id)
      await unlink(q, rec, uid, t.incomeItem, t.incomeItem.accountId, id)
      // a subscription paid from it goes back to "not said" (spec 018 S-8, S-12)
      await unlink(q, rec, uid, t.subscription, t.subscription.accountId, id)
      // the salary's account goes back to the unnamed one (spec 019 S-9); its transfers go as its children
      await dropPayAccount(q, rec, uid, id)
      // spec 019 S-35: the outgo cards attached to it or showing it go with it (no refusal)
      await dropOutgoCardsOf(q, rec, uid, { accountId: id })
    },
    // a delete may write the settings row (the salary's account), so a list of operations takes that lock up front
    alsoLocks: ['settings'],
  }),
  // One month's amount of a target (spec 013 S-14): fixed, saving and invest targets only. The check holds the
  // allocation_target lock (as writeAmounts), so a target cannot change kind between the check and the write; a list of
  // operations takes it up front (alsoLocks, in the global order; review rc2-1 F-8).
  'month-adjusts': list(t.monthAdjust, v.monthAdjust, {
    optional: ['reason'],
    alsoLocks: ['allocation_target'],
    toRow: (x) => ({ ...x, reason: x.reason || null }),
    check: async (q, uid, x) => {
      await lockFor(q, 'allocation_target', uid)
      const [tg] = await q
        .select({ kind: t.allocationTarget.kind })
        .from(t.allocationTarget)
        .where(and(eq(t.allocationTarget.userId, uid), eq(t.allocationTarget.id, x.targetId)))
      return tg && !(AMOUNT_KINDS as readonly string[]).includes(tg.kind)
        ? m('amountsTargetsOnly')
        : null
    },
  }),
  balances: list(t.accountBalance, v.balance, {
    optional: ['note'],
    toRow: (x) => ({ ...x, note: x.note || null }),
  }),
  // spec 014 S-2–S-4: the incomes, the money received for them, and money that came in once
  incomes: list(t.incomeItem, v.income, {
    optional: ['note'],
    keepOmitted: true,
    toRow: (x) => ({
      ...x,
      month: x.cycle === 'yearly' ? (x.month ?? null) : null,
      ...(x.note === undefined ? {} : { note: x.note || null }),
    }),
    // spec 019 S-35: the outgo cards attached to its income card go with it (no refusal)
    onDelete: (q, rec, uid, id) => dropOutgoCardsOf(q, rec, uid, { income: id }),
  }),
  'income-receipts': list(t.incomeReceipt, v.incomeReceipt, {
    optional: ['note'],
    // `source` (spec 020 D-2) left out is not in the row: 'manual' for a new one, the saved one on an update
    toRow: ({ source, ...x }) => ({
      ...x,
      date: x.date ?? null,
      note: x.note || null,
      ...(source === undefined ? {} : { source }),
    }),
  }),
  // spec 020 D-1: what was really paid, one row per key; a second write for the same key changes the first (`sameKey`)
  actuals: list(t.actualAmount, v.actual, {
    optional: ['note'],
    toRow: (x) => ({
      ...actualKey(x),
      amount: x.amount,
      date: x.date ?? null,
      note: x.note || null,
      ...(x.source === undefined ? {} : { source: x.source }),
    }),
    check: (q, uid, x) => actualProblem(q, uid, x),
    sameKey: (q, uid, x) => actualSame(q, uid, x),
  }),
  'income-extras': list(t.incomeExtra, v.incomeExtra, {
    optional: ['note'],
    toRow: (x) => ({ ...x, note: x.note || null }),
  }),
  cards: list(t.card, v.card, {
    // `usageFrom` (spec 018 S-2) is not in `optional`: left out of an update it is not in the row that is written, so
    // the saved value stays (a client in the 0.1.9 shape does not erase it); null clears it; it is answered as null.
    optional: ['note'],
    toRow: (x) => ({ ...x, note: x.note || null }),
    // A card that a buffer use goes through keeps a paying account: clearing it is refused, moving it to another
    // account is not (the buffer use then uses that account's buffer). User, review 1 F-1: "비우기만 거부 (Recommended)".
    check: async (q, uid, x, id) =>
      id && x.accountId === null && (await bufferUses(q, uid, [id])) ? m('cardBufferInUse') : null,
    beforeDelete: async (q, uid, id) =>
      (await bufferUses(q, uid, [id])) ? m('cardBufferInUse') : null,
    // a delete may write the settings row (the month basis card), so a list of operations takes that lock up front
    alsoLocks: ['settings'],
    onDelete: async (q, rec, uid, id) => {
      await unlink(q, rec, uid, t.spending, t.spending.cardId, id)
      // a subscription paid with it goes back to "not said" (spec 018 S-8, S-12)
      await unlink(q, rec, uid, t.subscription, t.subscription.cardId, id)
      await dropBasisCard(q, rec, uid, id)
      // spec 019 S-35: it leaves the outgo card that holds it (no refusal)
      await dropOutgoItems(q, rec, uid, 'card', id)
    },
  }),
  'living-items': list(t.livingItem, v.livingItem, {
    optional: ['note'],
    toRow: ({ amounts: _a, ...x }) => ({ ...x, note: x.note || null }),
    afterWrite: (q, rec, uid, id, x) =>
      writeItemAmounts(q, rec, uid, t.livingPhaseAmount, id, x.amounts),
    // spec 019 S-35: it leaves the outgo card that holds it (no refusal)
    onDelete: (q, rec, uid, id) => dropOutgoItems(q, rec, uid, 'living', id),
  }),
  // Foreign currencies other than USD (spec 013 S-23, A-35): one row per code; a code that a subscription, a plan change
  // or a spending uses cannot go (delete) or be renamed (update). `auto` left out keeps the saved value.
  currencies: list(t.foreignCurrency, v.foreignCurrency, {
    optional: ['auto'],
    keepOmitted: true,
    check: async (q, uid, x, id) => {
      if (!id) return null
      const [old] = await q
        .select({ code: t.foreignCurrency.code })
        .from(t.foreignCurrency)
        .where(and(eq(t.foreignCurrency.userId, uid), eq(t.foreignCurrency.id, id)))
      return old && old.code !== x.code && (await currencyUsed(q, uid, old.code))
        ? m('currencyInUse', { code: old.code })
        : null
    },
    beforeDelete: async (q, uid, id) => {
      const [old] = await q
        .select({ code: t.foreignCurrency.code })
        .from(t.foreignCurrency)
        .where(and(eq(t.foreignCurrency.userId, uid), eq(t.foreignCurrency.id, id)))
      return old && (await currencyUsed(q, uid, old.code))
        ? m('currencyInUse', { code: old.code })
        : null
    },
  }),
  // Regular transfers between two accounts (spec 019 S-8, S-9): both accounts are the user's (the foreign keys refuse an
  // id that is not); `shift` and `stopYm` left out of an update keep the saved values (neither is in `optional`, so the
  // written row lacks the key); left out of a create they are 'none' and null, no end (review rc2-r2 F-4, rc2-f1 N-1).
  transfers: list(t.accountTransfer, v.transfer, {
    optional: ['note'],
    toRow: ({ stopYm, ...x }) => ({
      ...x,
      ...(stopYm === undefined ? {} : { stopYm }),
      note: x.note || null,
    }),
  }),
  // Outgo cards (spec 019 S-35): the rules are `outgoProblem`; the items are written after the card (`writeOutgoItems`). A
  // deposit card keeps no items, another kind no deposit account.
  'outgo-cards': list(t.outgoCard, v.outgoCard, {
    toRow: ({ items: _i, ...x }) => ({
      ...x,
      icon: x.icon ?? null,
      sourceAccountId: x.sourceAccountId ?? null,
      sourceIncome: x.sourceAccountId ? null : (x.sourceIncome ?? null),
      depositAccountId: x.kind === 'deposit' ? (x.depositAccountId ?? null) : null,
    }),
    check: (q, uid, x, id) => outgoProblem(q, uid, x, id),
    afterWrite: (q, rec, uid, id, x) => writeOutgoItems(q, rec, uid, id, x),
  }),
  // The user's own monthly dates (spec 013 S-22, A-36).
  schedules: list(t.scheduleItem, v.scheduleItem, {
    optional: ['note'],
    toRow: (x) => ({ ...x, note: x.note || null }),
  }),
  debts: list(t.debt, v.debt),
  'remainder-split': list(t.remainderSplit, v.remainderSplit),
  'holiday-sets': list(t.holidaySet, v.holidaySet),
  spendings: list(t.spending, v.spending, {
    optional: ['note'],
    // A card only on a card spending, a refill start only on a buffer use, also when the body leaves them out
    // and the stored ones would stay (review 1 F-5).
    toRow: ({ rounds: _r, ...x }) => ({
      ...x,
      note: x.note || null,
      ...(x.payBy === 'card' ? {} : { cardId: null }),
      ...(x.how === 'buffer' ? {} : { refillFrom: null }),
    }),
    // A buffer use is paid from its card's account (S-8): the card must have one. A card change on
    // update that leaves `cardId` out keeps the stored card, so check that one.
    check: async (q, uid, x, id) => {
      const unknown = await currencyProblem(q, uid, x.currency)
      if (unknown) return unknown
      if (x.how !== 'buffer') return null
      let cardId = x.cardId
      if (cardId === undefined && id) {
        const [row] = await q
          .select({ cardId: t.spending.cardId })
          .from(t.spending)
          .where(and(eq(t.spending.userId, uid), eq(t.spending.id, id)))
        cardId = row?.cardId ?? null
      }
      if (!cardId) return m('bufferNeedsCard')
      const [c] = await q
        .select({ accountId: t.card.accountId })
        .from(t.card)
        .where(and(eq(t.card.userId, uid), eq(t.card.id, cardId)))
      return c?.accountId ? null : m('bufferNeedsCard')
    },
    afterWrite: (q, rec, uid, id, x) => writeRounds(q, rec, uid, id, x.rounds),
    // spec 019 S-35: it leaves the outgo card that holds it (no refusal)
    onDelete: (q, rec, uid, id) => dropOutgoItems(q, rec, uid, 'spending', id),
  }),
  targets: list(t.allocationTarget, v.target, {
    optional: ['note'],
    lock: true,
    // spec 019 S-26: 여유 전부 is the remainder target; an old client moving the remainder target to another kind keeps
    // that meaning (rc2-12, `targetBody`)
    prepare: (x, before) => v.targetBody(x, before),
    // spec 019 S-26: the amount mode the body leaves out (`targetMode`); the dropped also-send keys are not columns
    toRow: (x, before) => {
      const { sendsCardBills: _c, sendsTransfers: _t, ...row } = x
      return { ...row, note: x.note || null, amountMode: v.targetMode(x, before) }
    },
    check: async (q, uid, x, id) => {
      const all = await q
        .select()
        .from(t.allocationTarget)
        .where(eq(t.allocationTarget.userId, uid))
      if (Object.hasOwn(ONE_ONLY, x.kind) && all.some((o) => o.kind === x.kind && o.id !== id)) {
        return m(ONE_ONLY[x.kind as keyof typeof ONE_ONLY])
      }
      // spec 019 S-30 (the user's rule): no target sends to the account the salary comes into — no money goes into the
      // account it comes from. A body that leaves accountId out keeps the saved link, so that is the one checked.
      const saved = all.find((o) => o.id === id)?.accountId
      // spec 019 S-34 (the user's rule "무조건 통장에 연결해야 함"): every target sends to an account — the body's, or the
      // saved one when the body leaves accountId out
      if (!(x.accountId === undefined ? saved : x.accountId)) return m('targetNeedsAccount')
      if (x.accountId || saved) {
        const [s] = await q
          .select({ pay: t.settings.payAccountId })
          .from(t.settings)
          .where(eq(t.settings.userId, uid))
        if (v.sendsToPayAccount(x.accountId, saved, s?.pay)) return m('targetOnPayAccount')
      }
      return null
    },
    // A target whose kind takes no phase amounts keeps none: only the remainder target (spec 019 S-25 — a living or
    // subscriptions target may be 고정 now, and changing a label keeps the amounts).
    afterWrite: async (q, rec, uid, id, x) => {
      if (!(AMOUNT_KINDS as readonly string[]).includes(x.kind))
        await deleteChildren(q, rec, uid, t.allocationTarget, id)
      return {}
    },
  }),
} satisfies Record<string, ListResource>

const single = <S extends z.ZodType>(
  table: OwnedTable,
  schema: S,
  lockName: string,
  full: (input: z.infer<S>, before: Row | null) => Row,
  o: Pick<SingleResource, 'alsoLocks' | 'afterWrite'> = {},
): SingleResource => ({ kind: 'single', table, schema, lockName, full, ...o }) as SingleResource

export const SINGLES = {
  // A key the body leaves out is not in the row, so its saved value stays; the old `dayShift` fills the three rules
  // (spec 018 S-1), also the ones the body sends back as they are saved (review 1 finding 1).
  // spec 019 S-30 (the user's rule): the account the salary comes into is no target's account — choosing one that targets
  // point to unlinks them in the same change set (one revert takes both back); the save is never refused for it
  settings: single(
    t.settings,
    v.settings,
    'settings',
    (input, before) => v.settingsRow(input, before),
    {
      alsoLocks: ['allocation_target'],
      afterWrite: async (q, rec, uid, written) => {
        const pay = written.payAccountId
        if (typeof pay === 'string')
          await unlink(q, rec, uid, t.allocationTarget, t.allocationTarget.accountId, pay)
      },
    },
  ),
  // A client that does not send the language keeps the saved one (spec 008 S-9).
  preferences: single(t.preference, v.preferences, 'preference', (input, before) => ({
    ...input,
    language:
      input.language === undefined
        ? ((before?.language as 'ko' | 'en' | null | undefined) ?? null)
        : input.language,
  })),
} satisfies Record<string, SingleResource>

/** The old living row, kept as an adapter over the three coded items (spec 013 S-2). */
interface LivingResource {
  kind: 'living'
  schema: typeof v.living
}
const LIVING: LivingResource = { kind: 'living', schema: v.living }

/** The request schema of a one-row record (the living adapter included). */
export const singleSchema = (name: SingleName): z.ZodType =>
  name === 'living' ? LIVING.schema : SINGLES[name].schema

export type ListName = keyof typeof RESOURCES
export type SingleName = keyof typeof SINGLES | 'living'
export const resourceOf = (
  name: string,
): ListResource | SingleResource | LivingResource | undefined =>
  Object.hasOwn(RESOURCES, name)
    ? RESOURCES[name as ListName]
    : name === 'living'
      ? LIVING
      : Object.hasOwn(SINGLES, name)
        ? SINGLES[name as keyof typeof SINGLES]
        : undefined

/** What an AI may change (spec 009 S-2, spec 013 S-10): not debts, holiday sets or display settings. */
export const AI_LISTS = [
  'subscriptions',
  'plan-changes',
  'phases',
  'targets',
  'remainder-split',
  'events',
  'checks',
  'spendings',
  'living-items',
  'accounts',
  'balances',
  'cards',
  'month-adjusts',
  'currencies',
  'schedules',
  'incomes',
  'income-receipts',
  'income-extras',
  'transfers',
  'outgo-cards',
  'actuals',
] as const
export const AI_SINGLES = ['settings', 'living'] as const
export type AiResource = (typeof AI_LISTS)[number] | (typeof AI_SINGLES)[number]
export const AI_RESOURCES: readonly string[] = [...AI_LISTS, ...AI_SINGLES]

// ── Operations ──
export interface Op {
  resource: string
  action: 'create' | 'update' | 'delete'
  id?: string
  data?: unknown
}

/** `row` is what the request answers with (absent for a delete); `found` is false when update/delete named no row. */
export interface OpResult {
  found: boolean
  row?: Row
}

/** The locks an operation needs, in the global order (data → phase → allocation_target → settings → living → preference). Every operation takes `data`. */
const LOCK_ORDER = ['data', 'phase', 'allocation_target', 'settings', 'living', 'preference']
function locksOf(op: Op): string[] {
  const r = resourceOf(op.resource)
  if (!r) return ['data']
  if (r.kind === 'living') return ['data', 'living']
  if (r.kind === 'single') return ['data', r.lockName, ...(r.alsoLocks ?? [])]
  const name = getTableName(r.table)
  return ['data', ...(r.lock ? [name] : []), ...(r.alsoLocks ?? [])]
}

/** Apply one validated operation (`data` already parsed with the resource's schema). Throws Rejected for a rule it breaks. */
export async function applyOp(q: Db, uid: string, rec: Recorder, op: Op): Promise<OpResult> {
  const r = resourceOf(op.resource)
  if (!r) throw new Error(`unknown resource: ${op.resource}`)
  await lockFor(q, 'data', uid) // first, before any other lock (spec 009 review 2)
  const res =
    r.kind === 'living'
      ? await applyLiving(q, uid, rec, op.data as never)
      : r.kind === 'single'
        ? await applySingle(q, uid, rec, r, op)
        : await applyList(q, uid, rec, r, op)
  // rc2-15c (review rc2-r10 F-3 b): a write that changes an item's paying account (a subscription's way of paying, a
  // card's paying account, a card spending's card, the salary's account) takes the item out of an outgo card it no longer
  // fits, logged in this set — never a refusal, and the card stays savable. The outgo-card write itself is checked.
  if (op.resource !== 'outgo-cards') await dropUnfitOutgoItems(q, uid, rec)
  return res
}

async function applyList(
  q: Db,
  uid: string,
  rec: Recorder,
  r: ListResource,
  op: Op,
): Promise<OpResult> {
  const table = r.table
  const owned = table as unknown as OwnedTable
  const name = getTableName(table)
  const toRow = r.toRow ?? ((x: never, _before: Row | null) => x as Record<string, unknown>)
  const shape = (row: unknown) => out(row as Record<string, unknown>, r.optional)
  if (r.lock) await lockFor(q, name, uid)

  if (op.action === 'delete') {
    const id = op.id!
    const problem = await r.beforeDelete?.(q, uid, id)
    if (problem) throw new Rejected(problem)
    if (!(await readRow(q, owned, uid, { id }))) return { found: false }
    await r.onDelete?.(q, rec, uid, id)
    await deleteChildren(q, rec, uid, table, id)
    await deleteLogged(q, rec, owned, uid, { id })
    return { found: true }
  }

  const input = (
    r.prepare
      ? r.prepare(
          op.data as never,
          op.action === 'update' ? await readRow(q, owned, uid, { id: op.id! }) : null,
        )
      : op.data
  ) as never
  const problem = await r.check?.(q, uid, input, op.action === 'update' ? op.id : undefined)
  if (problem) throw new Rejected(problem)

  // one row per key (spec 020 D-1): the body goes to the saved row with its key
  const same = r.sameKey ? await r.sameKey(q, uid, input) : null
  if (op.action === 'create' && !same) {
    const [written] = await q
      .insert(table)
      .values({ ...toRow(input, null), id: randomUUID(), userId: uid } as never)
      .returning()
    const id = (written as { id: string }).id
    await rec.record(table, { id }, 'insert', null, written as Row)
    const extra = r.afterWrite ? await r.afterWrite(q, rec, uid, id, input) : {}
    return { found: true, row: { ...shape(written), ...extra } }
  }
  if (op.action === 'update' && same && same !== op.id) {
    // the row named moves onto another row's key: that row takes the body, the one named goes
    if (!(await readRow(q, owned, uid, { id: op.id! }))) return { found: false }
    await deleteChildren(q, rec, uid, table, op.id!)
    await deleteLogged(q, rec, owned, uid, { id: op.id! })
  }

  const id = same ?? op.id!
  // Clear optional fields the client left out, so "deleting" a note sticks.
  const cleared = r.keepOmitted ? {} : Object.fromEntries((r.optional ?? []).map((k) => [k, null]))
  const before = await readRow(q, owned, uid, { id })
  if (!before) return { found: false }
  const [written] = await q
    .update(table)
    .set({ ...cleared, ...toRow(input, before) } as never)
    .where(and(eq(table.userId, uid), eq(table.id, id)))
    .returning()
  await rec.record(table, { id }, 'update', before, written as Row)
  const extra = r.afterWrite ? await r.afterWrite(q, rec, uid, id, input) : {}
  return { found: true, row: { ...shape(written), ...extra } }
}

async function applySingle(
  q: Db,
  uid: string,
  rec: Recorder,
  r: SingleResource,
  op: Op,
): Promise<OpResult> {
  // The row may not exist yet: lock first, so two first saves cannot both see "no row". The other tables it changes are
  // locked before it, in the global order (`LOCK_ORDER`).
  for (const name of LOCK_ORDER) if (r.alsoLocks?.includes(name)) await lockFor(q, name, uid)
  await lockFor(q, r.lockName, uid)
  const before = await readRow(q, r.table, uid, {})
  const full = r.full(op.data as never, before)
  const written = await q
    .insert(r.table)
    .values({ userId: uid, ...full } as never)
    .onConflictDoUpdate({ target: r.table.userId, set: full as never })
    .returning()
  await rec.record(r.table, {}, before ? 'update' : 'insert', before, written[0] as Row)
  await r.afterWrite?.(q, rec, uid, written[0] as Row)
  const { userId: _id, ...rest } = written[0] as Row
  return { found: true, row: rest }
}

// ── Lists of operations (an AI proposal) ──
/** An operation that is not valid: carries the reason, in English (it goes to an AI client). */
export class OpInvalid extends Error {
  constructor(
    public index: number,
    reason: string,
  ) {
    super(`change ${index + 1}: ${reason}`)
  }
}

/** Check an operation against its resource's schema and the shape rules (id for update/delete); returns it with `data` parsed. */
export function parseOp(raw: Op, index: number, allowed: readonly string[] = AI_RESOURCES): Op {
  const r = resourceOf(raw.resource)
  if (!r || !allowed.includes(raw.resource))
    throw new OpInvalid(index, `resource "${raw.resource}" cannot be changed`)
  if (r.kind === 'single' || r.kind === 'living') {
    if (raw.action !== 'update') throw new OpInvalid(index, `${raw.resource} can only be updated`)
    if (raw.id !== undefined) throw new OpInvalid(index, `${raw.resource} has no id`)
  } else {
    if (raw.action !== 'create' && !raw.id) throw new OpInvalid(index, `${raw.action} needs an id`)
    if (raw.action === 'create' && raw.id !== undefined)
      throw new OpInvalid(index, 'create takes no id (the server assigns it)')
  }
  if (raw.action === 'delete') {
    if (raw.data !== undefined) throw new OpInvalid(index, 'delete takes no data')
    return { resource: raw.resource, action: 'delete', id: raw.id }
  }
  if (raw.data === undefined) throw new OpInvalid(index, `${raw.action} needs data`)
  const parsed = r.schema.safeParse(raw.data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!
    const where = issue.path.length ? `${issue.path.join('.')}: ` : ''
    throw new OpInvalid(index, `${where}${issueMessage('en', issue)}`)
  }
  return {
    resource: raw.resource,
    action: raw.action,
    ...(raw.id !== undefined ? { id: raw.id } : {}),
    data: parsed.data,
  }
}

/**
 * Apply operations in order in the caller's transaction; the first problem throws and the caller's
 * transaction rolls everything back. Locks are taken first, all in one order, so two lists (or a
 * list and a screen write) cannot deadlock.
 */
export async function applyOps(q: Db, uid: string, rec: Recorder, ops: Op[]): Promise<OpResult[]> {
  const need = new Set(ops.flatMap(locksOf))
  for (const name of LOCK_ORDER) if (need.has(name)) await lockFor(q, name, uid)
  const results: OpResult[] = []
  for (const [i, op] of ops.entries()) {
    let res: OpResult
    try {
      res = await applyOp(q, uid, rec, op)
    } catch (e) {
      if (e instanceof Rejected) throw new OpRejected(i, e.ref)
      const known = constraintMessage(e)
      if (known) throw new OpRejected(i, known)
      throw e
    }
    if (!res.found) throw new OpRejected(i, m('itemNotFound'))
    results.push(res)
  }
  return results
}

/** The resources a screen's list of operations may change (`applyBatch`, spec 019 S-15, S-16). */
export const BATCH_RESOURCES: readonly string[] = ['targets', 'transfers', 'phases']

/** A reference to the row an earlier create of the same list made: `$new:<index of that operation>`. */
const NEW_REF = /^\$new:(\d+)$/

/**
 * Apply a screen's list of operations as one change set (spec 019 S-16: a target that becomes a regular transfer, and
 * back, is one change that one revert takes back; S-15: a new target with its phase amount). Like `applyOps`, in the
 * caller's transaction with the locks taken first; each operation is checked with its resource's schema just before it
 * runs, after the references in it are filled in: `$new:<n>` in its `id`, in a field of its data whose name ends in
 * `Id`, and as a key of its data's `amounts` names the row operation n created (n must come before it).
 */
export async function applyBatch(
  q: Db,
  uid: string,
  rec: Recorder,
  raws: Op[],
): Promise<OpResult[]> {
  const need = new Set(raws.flatMap(locksOf))
  for (const name of LOCK_ORDER) if (need.has(name)) await lockFor(q, name, uid)
  const made: (string | undefined)[] = []
  const results: OpResult[] = []
  for (const [i, raw] of raws.entries()) {
    const fill = (val: unknown) => {
      const ref = typeof val === 'string' ? NEW_REF.exec(val) : null
      if (!ref) return val
      const id = made[Number(ref[1])]
      if (Number(ref[1]) >= i || !id) throw new OpInvalid(i, `${val} names no create before it`)
      return id
    }
    let data = raw.data
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      data = Object.fromEntries(
        Object.entries(data as Record<string, unknown>).map(([k, val]) => [
          k,
          k.endsWith('Id')
            ? fill(val)
            : k === 'amounts' && val && typeof val === 'object' && !Array.isArray(val)
              ? Object.fromEntries(Object.entries(val).map(([key, x]) => [fill(key) as string, x]))
              : val,
        ]),
      )
    }
    const op = parseOp(
      {
        resource: raw.resource,
        action: raw.action,
        ...(raw.id !== undefined ? { id: fill(raw.id) as string } : {}),
        ...(data !== undefined ? { data } : {}),
      },
      i,
      BATCH_RESOURCES,
    )
    let res: OpResult
    try {
      res = await applyOp(q, uid, rec, op)
    } catch (e) {
      if (e instanceof Rejected) throw new OpRejected(i, e.ref)
      const known = constraintMessage(e)
      if (known) throw new OpRejected(i, known)
      throw e
    }
    if (!res.found) throw new OpRejected(i, m('itemNotFound'))
    made[i] = op.action === 'create' ? (res.row as { id?: string } | undefined)?.id : undefined
    results.push(res)
  }
  return results
}

/** A rejection as one English sentence for an AI client. */
export const rejectionText = (e: MsgError) => text('en', e.ref)
