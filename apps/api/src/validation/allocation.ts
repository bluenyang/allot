import { z } from 'zod'

import { ym, text, optText } from './common'
import { icon } from './plan'

export const remainderSplit = z.object({
  name: text.min(1),
  code: z.string(),
  ratio: z.number().min(0).max(1),
})

export const target = z.object({
  name: text.min(1, 'nameReq'),
  // spec 019 S-25: the label (생활·구독·저축·투자, 기타 = fixed; the remainder target shows as 기타)
  kind: z.enum(['living', 'subscriptions', 'fixed', 'remainder', 'saving', 'invest']),
  note: optText,
  // Optional: a client that does not send it keeps the stored link (spec 013 S-5).
  accountId: text.min(1).nullable().optional(),
  // spec 019 S-26: how its amount is found — 'amount' 고정, 'outgo' 나가는 만큼, 'remainder' 여유 전부 (the remainder
  // target: such a target is saved as kind 'remainder', `targetBody` below). Left out: the saved mode while the kind
  // stays, else the mode the kind meant up to rc.2 (`targetMode` below), so an old client keeps its meaning.
  amountMode: z.enum(['amount', 'outgo', 'remainder']).optional(),
  // spec 019 S-19, S-22: left out = the saved icon, null = none
  icon: icon.nullable().optional(),
  // spec 019 S-16 (rc2-7b): the months a target sends in; left out = the saved ones, null = no bound. A stop month
  // on or before the start month is not refused: the target then sends nothing.
  fromYm: ym.nullable().optional(),
  stopYm: ym.nullable().optional(),
  // spec 019 S-23 up to W-18: what it also sent to its account. Still taken (an old client sends them) and not kept:
  // a 나가는 만큼 target sends what leaves its account (S-26)
  sendsCardBills: z.boolean().optional(),
  sendsTransfers: z.boolean().optional(),
})

/**
 * The target body as it is written (spec 019 S-26, S-29), from the saved row of an update (null for a create): 여유 전부
 * is the remainder target, so a body with amountMode 'remainder' is saved as kind remainder — a new target, or a mode
 * change of a target that is not the remainder target. One exception keeps an old client's meaning (rc2-12): the saved
 * target IS the remainder target and the body names another kind while amountMode is still the 'remainder' that
 * `/api/state` answered — a client up to rc.1 that sends back what it read with only its kind changed. Before W-18 that
 * body moved the target to that kind, so it still does, with the mode the kind meant up to rc.2 (`targetMode`).
 */
export function targetBody<
  X extends { kind: string; amountMode?: 'amount' | 'outgo' | 'remainder' },
>(x: X, before: Record<string, unknown> | null): X {
  if (x.amountMode !== 'remainder' || x.kind === 'remainder') return x
  if (before?.kind === 'remainder') {
    const { amountMode: _left, ...rest } = x
    return rest as X
  }
  return { ...x, kind: 'remainder' }
}

/**
 * Would a target body send to the account the salary comes into (spec 019 S-30, the user's rule: no money into the
 * account it comes from)? `accountId` left out (undefined) keeps the saved link `saved`, so that is the one compared.
 */
export function sendsToPayAccount(
  accountId: string | null | undefined,
  saved: string | null | undefined,
  payAccountId: string | null | undefined,
): boolean {
  const a = accountId === undefined ? (saved ?? null) : accountId
  return !!a && a === payAccountId
}

/**
 * Target kinds that may carry phase amounts and month adjustments: every kind but the remainder (spec 013 S-3; spec 019
 * S-25: a living or subscriptions target may be 고정, so its label no longer keeps it from an amount).
 */
export const AMOUNT_KINDS = ['fixed', 'saving', 'invest', 'living', 'subscriptions'] as const

/**
 * The amount mode a target body is saved with (spec 019 S-26, S-29): the one it names; else, while its kind stays, the
 * saved one; else the mode its kind meant up to rc.2 — living and subscriptions 'outgo', the remainder 'remainder', the
 * others 'amount' (migration 0058's mapping). The remainder target is always 'remainder'.
 */
export function targetMode(
  x: { kind: string; amountMode?: 'amount' | 'outgo' | 'remainder' },
  before: Record<string, unknown> | null,
): 'amount' | 'outgo' | 'remainder' {
  if (x.kind === 'remainder') return 'remainder'
  if (x.amountMode && x.amountMode !== 'remainder') return x.amountMode
  const saved = before?.amountMode
  if (before && before.kind === x.kind && (saved === 'amount' || saved === 'outgo')) return saved
  return x.kind === 'living' || x.kind === 'subscriptions' ? 'outgo' : 'amount'
}
