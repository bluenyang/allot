import {
  barKeyOf,
  BAR_KEYS,
  groupOf,
  sendKind,
  targetTone,
  type BarKey,
  type CardBill,
  type Outgo,
} from '@allot/core/calc'
// 현황 (spec 019 S-13, S-14): the four numbers of the month and the meaning of each allocation kind, worked out from
// `monthMoney` only — nothing here computes money of its own. 들어옴 − 보냄 − 빠짐 = 여유:
//   in   = what comes in this month (income.total)
//   send = every target but the remainder (the month's transfers; the subscription target already carries the month's
//          spendings paid from the subscription account, calc distributionAt)
//          and the regular transfers out of the salary account (dist.payOutSent, spec 019 S-31, rc2-13c)
//   out  = the month's spendings paid from the salary account or a card (spend.remainder), and the subscriptions paid
//          from the salary account that no target sends (dist.payOut − dist.payOutSent, spec 019 S-31)
//   rest = the remainder (dist.remainder), so in − send − out = rest
//   left = 보내고 남음 = in − send = rest + out
// Pure: no store, no clock.
import type { Account, AllocationKind, AllocationTarget, Spending } from '@allot/core/data/types'

import type { Tone } from '../components/ui/tone'
import { drawName, targetDefault } from './icon-pick'

export interface HomeMoney {
  income: { total: number }
  dist: {
    rows: { key: string; kind: AllocationKind; amount: number; along?: { card: number } }[]
    remainder: number
    alongCard?: number
    payOut?: number
    payOutSent?: number
    payOutLiving?: number
  }
  spend: { remainder: number; subs: number }
}

export interface HomeFigures {
  in: number
  send: number
  out: number
  rest: number
  /** 보내고 남음: what the month's transfers leave of what came in */
  left: number
  /** the month's spendings paid from the subscription account, added to the subscription transfer (S-14) */
  subsSpend: number
  /** 여유 below zero: the warning colour and the to-do '여유 부족' */
  short: boolean
}

export function homeFigures(m: HomeMoney): HomeFigures {
  // and the regular transfers out of the pay account: money sent (spec 019 S-31, rc2-13c)
  const send =
    m.dist.rows.filter((r) => r.kind !== 'remainder').reduce((a, r) => a + r.amount, 0) +
    (m.dist.payOutSent ?? 0)
  const rest = m.dist.remainder
  // the card money a target carries (spec 019 S-23) is in `send`; `out` is the rest of the month's spendings
  // and the subscriptions paid from the pay account that no target sends (spec 019 S-31: off the left over too)
  const out =
    m.spend.remainder - (m.dist.alongCard ?? 0) + (m.dist.payOut ?? 0) - (m.dist.payOutSent ?? 0)
  return {
    in: m.income.total,
    send,
    out,
    rest,
    left: rest + out,
    subsSpend: m.spend.subs,
    short: rest < 0,
  }
}

/**
 * The month's spendings `out` (빠짐) is made of (rc2-11 item 1): the rounds off the left over (`from: 'remainder'`) but
 * the card rounds and refills a 나가는 만큼 target sends — those of a card whose bill this month has a carrier of a sending
 * label (`outgoPlan(...).cards`, the same rule as its `card` part and `distributionAt`'s `alongCard`). Their sum is `out`;
 * the KPI's count and the box's list read them, so the count, the list and the amount are the same spendings.
 */
export function outItems<
  T extends Pick<Outgo, 'from' | 'accountId'> & { spending: Pick<Spending, 'cardId'> },
>(
  items: readonly T[],
  bills: readonly Pick<CardBill, 'cardId' | 'accountId' | 'carrier'>[],
  targets: readonly Pick<AllocationTarget, 'id' | 'kind'>[],
): T[] {
  const sends = (id: string | undefined) => !!id && targets.some((t) => t.id === id && sendKind(t))
  const carried = bills.filter((b) => sends(b.carrier))
  return items.filter(
    (o) =>
      o.from === 'remainder' &&
      !carried.some((b) => o.spending.cardId === b.cardId && o.accountId === b.accountId),
  )
}

/** The meaning colour of each label (`targetTone` = calc `LABEL_TONE`), the one function 돈의 흐름 uses too. */
export const KIND_TONE = Object.fromEntries(
  (['living', 'subscriptions', 'fixed', 'saving', 'invest', 'remainder'] as const).map((k) => [
    k,
    targetTone({ kind: k }),
  ]),
) as Record<AllocationKind, Tone>

/**
 * The meaning colour of a distribution row (review rc2-r1 F-1: the same function as 돈의 흐름's cards): its label's
 * (rc2-10 item 3, spec 019 S-25 — a 기타 target is 기타 whatever its account).
 */
export function rowTone(
  row: { key: string; kind: AllocationKind },
  _targets?: readonly Pick<AllocationTarget, 'id' | 'accountId'>[],
  _accounts?: readonly Pick<Account, 'id' | 'use'>[],
): Tone {
  return targetTone({ kind: row.kind })
}
/** The kit icon of a label with nothing else to go by (no first-letter tiles): `targetDefault`, as on 돈의 흐름 (rc2-10 item 4). */
export const KIND_ICON = Object.fromEntries(
  (['living', 'subscriptions', 'fixed', 'saving', 'invest', 'remainder'] as const).map((k) => [
    k,
    drawName(targetDefault({ kind: k })),
  ]),
) as Record<AllocationKind, string>

export interface BarPart {
  key: BarKey
  value: number
}
/**
 * The ratio bar of the month (canvas NextHome; rc2-10 item 3): one part per label in the order of `BAR_KEYS` — 생활, 구독,
 * 저축, 투자, 기타 (what the targets of that label get, the card money a target sends in it), 지출 (the month's spendings no
 * target sends) and 여유 when it is above zero. Parts with nothing are left out. The same parts as 돈의 흐름's bar
 * (`flowAt(...).parts`).
 */
export function homeBar(m: HomeMoney): BarPart[] {
  // the regular transfers out of the pay account are sent money (기타, the send colour); its subscriptions are 지출 (S-31, rc2-13c);
  // the living items of its outgo cards are spending in the living colour (spec 019 S-35), as on 돈의 흐름's bar
  const living = m.dist.payOutLiving ?? 0
  const v: Record<BarKey, number> = {
    living,
    subscriptions: 0,
    saving: 0,
    invest: 0,
    other: m.dist.payOutSent ?? 0,
    spend:
      m.spend.remainder -
      (m.dist.alongCard ?? 0) +
      (m.dist.payOut ?? 0) -
      (m.dist.payOutSent ?? 0) -
      living,
    rest: Math.max(m.dist.remainder, 0),
  }
  for (const r of m.dist.rows)
    if (r.kind !== 'remainder' && r.amount > 0) v[barKeyOf(r.kind)] += r.amount
  return BAR_KEYS.map((key) => ({ key, value: v[key] })).filter((p) => p.value > 0)
}

/**
 * The flow's accounts kept for saving and investing (their use is saving or invest, as the 저축 · 투자 menus read it):
 * what is left in them is 저축 on the month's bar, what is left in any other is 여유 (`whereParts`, user 2026-12-09).
 */
export const keptIds = (
  flow: { accounts: readonly { id: string; accountId: string | null }[] },
  accounts: readonly { id: string; use?: Account['use'] }[],
): ReadonlySet<string> =>
  new Set(
    flow.accounts
      .filter((a) => groupOf(accounts.find((x) => x.id === a.accountId)) !== null)
      .map((a) => a.id),
  )
