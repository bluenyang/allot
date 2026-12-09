import { CALENDAR, type MonthCtx } from '../calendar/month-context.ts'
import type {
  Account,
  AllocationTarget,
  Living,
  LivingItem,
  MonthAdjust,
  Phase,
  PlanChange,
  Priced,
  Subscription,
} from '../data/types.ts'
import type { PaidThrough } from '../spending/outgo.ts'
import { transferAt } from '../subscriptions/plans.ts'
import { groupAt, livingAt } from './groups.ts'
import { phaseAt } from './phases.ts'
import { modeOf, sendKind, targetLive } from './targets.ts'
import type { AllocRow, Distribution, Payout, TargetOutgo } from './types.ts'

/**
 * The month's pay split over the user's targets, in their order (spec 013 S-3; spec 019 S-25, S-26 — the label does not
 * decide the amount, its mode does): 고정 = the phase's amount for that target, 나가는 만큼 = what leaves its account that
 * month (`parts`, `outgoPlan`), 여유 전부 = pay minus everything else, Savings / Investment = their items' sum.
 * A target of a sending kind gets nothing outside its months or while its account is stopped; a month adjustment takes the
 * place of its amount — of a 나가는 만큼 one all but the card money, which stays on top.
 * Zero rows are hidden, except the remainder. `ym` is a month's name: the phases, the adjustments and the items' from
 * and stop months are compared as names (spec 018 S-4); `ctx` only places the plan changes of the subscription transfer.
 * `paid` is what the month's spendings send through each paying account (`spendingIn().byAccount`): with the
 * subscriptions target's account it makes `payouts`.
 * `parts` is what each 나가는 만큼 target gets, by target id (`outgoPlan().byTarget`; `monthMoney` works it out). Without
 * it (a caller with only the lists) a 나가는 만큼 target gets what its kind got up to rc.2: the living sum, the
 * subscription transfer, or `outgo[id]`. The card part is money already off the remainder (`spendRemainder`), so the
 * remainder does not take it off again.
 */
export function distributionAt(
  ym: string,
  netPay: number,
  phases: Phase[],
  targets: AllocationTarget[],
  living: Living | LivingItem[],
  subs: Subscription[],
  changes: PlanChange[],
  s: Priced,
  spendRemainder = 0,
  spendSubs = 0,
  accounts: Account[] = [],
  adjusts: MonthAdjust[] = [],
  ctx: MonthCtx = CALENDAR,
  paid: readonly PaidThrough[] = [],
  outgo: Readonly<Record<string, number>> = {},
  parts?: Readonly<Record<string, Pick<TargetOutgo, 'own' | 'card' | 'cover'>>>,
  payOut = 0,
  payOutSent = 0,
  payOutLiving = 0,
): Distribution {
  const phase = phaseAt(phases, ym)
  // one month's amount of a target, in place of its phase amount (spec 013 S-14)
  const adjustOf = (t: AllocationTarget) => adjusts.find((a) => a.ym === ym && a.targetId === t.id)
  const livingSum = Array.isArray(living)
    ? livingAt(living, phases, ym).sum
    : living.food + living.transit + living.allowance
  const subsTransfer = transferAt(subs, changes, s, ym, spendSubs, ctx).transfer
  const legacy = (t: AllocationTarget) =>
    t.kind === 'living' ? livingSum : t.kind === 'subscriptions' ? subsTransfer : (outgo[t.id] ?? 0)
  const carries = (t: AllocationTarget) =>
    sendKind(t) && modeOf(t) === 'outgo' && targetLive(t, accounts, ym)
  const cardOf = (t: AllocationTarget) => (carries(t) ? (parts?.[t.id]?.card ?? 0) : 0)
  // the card money a transfer into its account pays (review rc2-r6 F-1): not off the left over, not in the target's amount
  const coverOf = (t: AllocationTarget) => (carries(t) ? (parts?.[t.id]?.cover ?? 0) : 0)
  const baseOf = (t: AllocationTarget) => {
    // a 저축 / 투자 target sends the items it covers (spec 019 S-25, rc2-15b; one target: every item of the menu)
    if (t.kind === 'saving' || t.kind === 'invest')
      return groupAt(t.kind, accounts, phases, targets, s, ym, adjusts).byTarget[t.id] ?? 0
    if (!sendKind(t) || !targetLive(t, accounts, ym)) return 0
    const adj = adjustOf(t)
    if (adj) return adj.amount
    if (modeOf(t) === 'amount') return phase?.amounts[t.id] ?? 0
    return parts ? (parts[t.id]?.own ?? 0) : legacy(t)
  }
  const amountOf = (t: AllocationTarget) => baseOf(t) + cardOf(t)
  const alongCard = targets.reduce((sum, t) => sum + cardOf(t) + coverOf(t), 0)
  const remainderTarget = targets.find((t) => t.kind === 'remainder') ?? null
  const others = targets
    .filter((t) => t.kind !== 'remainder')
    .reduce((sum, t) => sum + amountOf(t), 0)
  // S-31: what leaves the pay account and no target sends (`outgoPlan().payOut`) is off the left over too
  const remainder = netPay - others - spendRemainder + alongCard - payOut
  const rows: AllocRow[] = targets
    .map((t) => {
      const card = cardOf(t)
      const cover = coverOf(t)
      return {
        key: t.id,
        name: t.name,
        kind: t.kind,
        amount: t.kind === 'remainder' ? remainder : amountOf(t),
        detail: t.note || '', // the user's own note; the screens show how the amount is worked out when it is empty (src/lib/labels.ts)
        ...(card || cover ? { along: { base: baseOf(t), card, ...(cover ? { cover } : {}) } } : {}),
      }
    })
    .filter((r) => r.amount !== 0 || r.kind === 'remainder')
  // the paying accounts (spec 018 S-6), in the order of the account list so every month lists them alike (an account
  // that is not in the list comes after, in the order found: the subscriptions target's, then the cards')
  const payouts: Payout[] = []
  const payout = (accountId: string) => {
    let p = payouts.find((x) => x.accountId === accountId)
    if (!p) payouts.push((p = { accountId, subscriptions: 0, card: 0, refill: 0, total: 0 }))
    return p
  }
  for (const t of targets)
    if (t.kind === 'subscriptions' && t.accountId) payout(t.accountId).subscriptions += subsTransfer
  for (const x of paid) {
    const p = payout(x.accountId)
    p.card += x.card
    p.refill += x.refill
  }
  for (const p of payouts) p.total = p.subscriptions + p.card + p.refill
  const place = (p: Payout) => {
    const i = accounts.findIndex((a) => a.id === p.accountId)
    return i < 0 ? accounts.length : i
  }
  payouts.sort((a, b) => place(a) - place(b))
  return {
    phase,
    rows,
    remainder,
    remainderTarget,
    living: targets.some((t) => t.kind === 'living') ? livingSum : 0,
    subscriptions: targets.some((t) => t.kind === 'subscriptions') ? subsTransfer : 0,
    payouts: payouts.filter((p) => p.total !== 0),
    // only when a target carries some, so a month without it is the same object as up to rc.2
    ...(alongCard ? { alongCard } : {}),
    ...(payOut ? { payOut } : {}),
    ...(payOutSent ? { payOutSent } : {}),
    ...(payOutLiving ? { payOutLiving } : {}),
  }
}
