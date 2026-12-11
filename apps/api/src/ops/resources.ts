import type { AccountUse } from '@allot/core/data/types'
import { and, eq } from 'drizzle-orm'

import * as t from '../db/schema'
import { lockFor } from '../db/scope'
import { m } from '../messages'
import * as v from '../validation'
import { AMOUNT_KINDS, writeAmounts, writeItemAmounts } from './amounts'
import { bufferUses, currencyProblem, currencyUsed } from './checks'
import { phaseOverlap, deleteChildren, unlink, dropBasisCard, dropPayAccount } from './helpers'
import { dropOutgoItems, dropOutgoCardsOf, outgoProblem, writeOutgoItems } from './outgo'
import { ONE_ONLY, list, type ListResource } from './resource-types'
import { writeRounds, actualKey, actualProblem, actualSame } from './spending'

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
      color: x.color ?? null,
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
