// 현황 (spec 019 S-13, S-14): the four numbers of the month and the meaning of each allocation kind, worked out from
// `monthMoney` only — nothing here computes money of its own. 들어옴 − 보냄 − 빠짐 = 여유:
//   in   = what comes in this month (income.total)
//   send = every target but the remainder (the month's transfers; the subscription target already carries the month's
//          spendings paid from the subscription account, calc distributionAt)
//   out  = the month's spendings paid from the salary account or a card (spend.remainder)
//   rest = the remainder (dist.remainder), so in − send − out = rest
//   left = 보내고 남음 = in − send = rest + out
// Pure: no store, no clock.
import type { Account, AllocationKind, AllocationTarget } from '../data/types'
import type { Tone } from '../components/ui/tone'
import { targetTone } from './calc'

export interface HomeMoney {
  income: { total: number }
  dist: { rows: { key: string; kind: AllocationKind; amount: number; along?: { card: number } }[]; remainder: number; alongCard?: number }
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
  const send = m.dist.rows.filter((r) => r.kind !== 'remainder').reduce((a, r) => a + r.amount, 0)
  const rest = m.dist.remainder
  // the card money a target carries (spec 019 S-23) is in `send`; `out` is the rest of the month's spendings
  const out = m.spend.remainder - (m.dist.alongCard ?? 0)
  return { in: m.income.total, send, out, rest, left: rest + out, subsSpend: m.spend.subs, short: rest < 0 }
}

/**
 * The meaning colour of a target's kind (kit: 생활 · 지출 · 저축 · 투자 · 여유) with no account: `targetTone`, the one
 * function 돈의 흐름 uses too. A fixed target is saved money unless its account is an investment item (`rowTone`).
 */
export const KIND_TONE = Object.fromEntries(
  (['living', 'subscriptions', 'fixed', 'saving', 'invest', 'remainder'] as const).map((k) => [k, targetTone({ kind: k }, [])]),
) as Record<AllocationKind, Tone>

/**
 * The meaning colour of a distribution row (review rc2-r1 F-1): `targetTone` of its target, so a fixed target linked to
 * an investment account is 투자 on 현황 as on 돈의 흐름.
 */
export function rowTone(row: { key: string; kind: AllocationKind }, targets: readonly Pick<AllocationTarget, 'id' | 'accountId'>[] = [], accounts: readonly Pick<Account, 'id' | 'group'>[] = []): Tone {
  return targetTone({ kind: row.kind, accountId: targets.find((x) => x.id === row.key)?.accountId ?? null }, accounts)
}
/** The kit icon of a target's kind (no first-letter tiles). */
export const KIND_ICON: Record<AllocationKind, string> = {
  living: 'wallet', subscriptions: 'landmark', fixed: 'piggy', saving: 'piggy', invest: 'trend', remainder: 'wallet',
}

export interface BarPart { tone: Tone; value: number }
/**
 * The ratio bar of the month (canvas NextHome): one part per meaning, in the kit's order — 생활, 지출 (the
 * subscription transfer and the month's spendings), 저축 (saving and fixed targets), 투자 (invest targets, and fixed ones
 * whose account is an investment item) — and 여유 when it is above zero. Parts with nothing are left out. Each row's tone
 * is `rowTone`, as on 돈의 흐름's bar (`flowAt(...).parts`).
 */
export function homeBar(m: HomeMoney, targets: readonly Pick<AllocationTarget, 'id' | 'accountId'>[] = [], accounts: readonly Pick<Account, 'id' | 'group'>[] = []): BarPart[] {
  // the card money a target carries (spec 019 S-23) stays in 지출 with the month's spendings
  const sum = (tone: Tone) => m.dist.rows.filter((r) => r.kind !== 'remainder' && rowTone(r, targets, accounts) === tone).reduce((a, r) => a + r.amount - (r.along?.card ?? 0), 0)
  const parts: BarPart[] = [
    { tone: 'living', value: sum('living') },
    { tone: 'spend', value: sum('spend') + m.spend.remainder },
    { tone: 'saving', value: sum('saving') },
    { tone: 'invest', value: sum('invest') },
    { tone: 'rest', value: Math.max(m.dist.remainder, 0) },
  ]
  return parts.filter((p) => p.value > 0)
}
