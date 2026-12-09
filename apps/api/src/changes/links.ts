import { and, eq, or } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'

import type { Db } from '../db/client'
import { type OwnedTable } from '../db/owned'
import * as t from '../db/schema'
import { type Recorder, type Row } from './recorder'

/**
 * Rows that point at this one without being deleted with it (the API unlinks them on a delete, spec 013 S-9, S-13):
 * reverting the insert of a row they point at is a conflict, like a child (review 1 F-11).
 */
export const LINKS = new Map<PgTable, [OwnedTable, PgColumn][]>([
  // a subscription paid from the account, or with the card, too (spec 018 S-8, S-12 "되돌리기": approved by the user on 2026-11-27)
  [
    t.bankAccount,
    [
      [t.card, t.card.accountId],
      [t.allocationTarget, t.allocationTarget.accountId],
      [t.scheduleItem, t.scheduleItem.accountId],
      [t.incomeItem, t.incomeItem.accountId],
      [t.subscription, t.subscription.accountId],
    ],
  ],
  // the settings' month basis card too (spec 018 S-3): the foreign key would refuse the delete with a less clear message
  [
    t.card,
    [
      [t.spending, t.spending.cardId],
      [t.settings, t.settings.monthBasisCardId],
      [t.subscription, t.subscription.cardId],
    ],
  ],
])

/** Tables that are gone; their logged changes cannot be reverted. */
export const GONE = new Set(['living'])

/** Rows that reference this one (the cascades the API otherwise handles itself). */
const CHILDREN = new Map<PgTable, [OwnedTable, PgColumn][]>([
  // what was really paid for it goes with it too (spec 020 D-1)
  [
    t.subscription,
    [
      [t.planChange, t.planChange.subId],
      [t.actualAmount, t.actualAmount.subId],
    ],
  ],
  [
    t.phase,
    [
      [t.phaseAmount, t.phaseAmount.phaseId],
      [t.livingPhaseAmount, t.livingPhaseAmount.phaseId],
      [t.accountPhaseAmount, t.accountPhaseAmount.phaseId],
    ],
  ],
  [
    t.allocationTarget,
    [
      [t.phaseAmount, t.phaseAmount.targetId],
      [t.monthAdjust, t.monthAdjust.targetId],
    ],
  ],
  [
    t.spending,
    [
      [t.spendingRound, t.spendingRound.spendingId],
      [t.actualAmount, t.actualAmount.spendingId],
    ],
  ],
  [t.livingItem, [[t.livingPhaseAmount, t.livingPhaseAmount.itemId]]],
  // an account's regular transfers go with it, either side (spec 019 S-9)
  [
    t.bankAccount,
    [
      [t.accountBalance, t.accountBalance.accountId],
      [t.accountPhaseAmount, t.accountPhaseAmount.accountId],
      [t.accountTransfer, t.accountTransfer.fromAccountId],
      [t.accountTransfer, t.accountTransfer.toAccountId],
    ],
  ],
  [t.incomeItem, [[t.incomeReceipt, t.incomeReceipt.itemId]]],
  // an outgo card's items go with it (spec 019 S-35)
  [t.outgoCard, [[t.outgoCardItem, t.outgoCardItem.cardId]]],
])

export const childrenOf = (table: PgTable) => CHILDREN.get(table) ?? []

/** Delete, with logs, the regular transfers that leave or reach account `id` (spec 019 S-9). */
export async function dropTransfers(q: Db, uid: string, id: string, rec: Recorder) {
  const tr = t.accountTransfer
  const rows = await q
    .delete(tr)
    .where(and(eq(tr.userId, uid), or(eq(tr.fromAccountId, id), eq(tr.toAccountId, id))))
    .returning()
  for (const r of rows) await rec.record(tr, { id: r.id }, 'delete', r as Row, null)
}
