// Where the month's money ends up, for the bar 현황 and 자금 흐름 share (the user, 2026-12-08), and what is left in each
// account, the 남음 of the flow map's account cards: one calculation, so the bar and the cards add up the same.

interface FlowAccount {
  id: string
  pay: boolean
  left: number
  in: readonly { amount: number; apart?: boolean }[]
  out: readonly { amount: number; kept?: boolean; targetId?: string }[]
}
interface FlowLinks {
  links: readonly { from: string; to: string; kind: string; amount: number }[]
}

/**
 * What came into an account this month (the flow map's 들어옴): every line in, a transfer back into the pay account
 * included. The flow's own `inSum` leaves that transfer out (it is the pay account's money, not the month's income, and
 * the 여유 does not count it); the map and the bar count it, or the account that sent it would lose it into nowhere
 * (design review 2026-12-09).
 */
export const accountIn = (a: FlowAccount): number => a.in.reduce((s, l) => s + l.amount, 0)

/**
 * What a target keeps in the account rather than sending it to another (`kept`: a target whose account is the pay
 * account or none): it is sent nowhere, so it is not 이체; it stays in the account's 남음 (review #88 I-3, the user
 * 2026-12-09).
 */
export const accountKept = (a: FlowAccount): number =>
  a.out.filter((l) => l.kept).reduce((s, l) => s + l.amount, 0)

/**
 * What is left in an account at the month's end (the flow map's 남음): what came in (`accountIn`) less what it sent on
 * and paid out, with what its targets keep in it (`accountKept`); the pay account's is its 여유, what its targets keep
 * and what was transferred back into it, less the 여유 it sends on to another account.
 */
export function accountLeft(flow: FlowLinks, a: FlowAccount): number {
  return ownLeft(flow, a) + accountKept(a)
}

/**
 * Whether the account is short: what is left without what its targets keep (`ownLeft`) is below zero, though the money
 * kept may leave its 남음 above it. The card shows its 남음 in the warning colour then, as the bar draws the shortfall
 * (review #88 R-1, the user 2026-12-09).
 */
export const accountShort = (flow: FlowLinks, a: FlowAccount): boolean => ownLeft(flow, a) < 0

/** `accountLeft` without what targets keep in the account: below zero, the month is short by that much */
function ownLeft(flow: FlowLinks, a: FlowAccount): number {
  const apartIn = a.in.filter((l) => l.apart).reduce((s, l) => s + l.amount, 0)
  if (!a.pay) return a.left + apartIn
  const restSent = flow.links
    .filter((l) => l.kind === 'rest' && l.from === a.id && l.to !== a.id)
    .reduce((s, l) => s + l.amount, 0)
  return a.left + apartIn - restSent
}

/**
 * Where the month's money ends up (user, 2026-12-08: the bar reads 지출 · 저축 · 여유, the same on 현황 and 자금 흐름; the
 * user, 2026-12-09: by what is left in each account, as the flow map's cards show it):
 *   save  = what is left in the accounts kept for saving and investing (`saveIds`: their use is saving or invest), and
 *           what a saving or investing target (`saveTargets`) keeps in its account
 *   rest  = what is left in every other account (the pay account's 여유 included), and what other targets keep
 *   short = what an account is left below zero (review #88 I-2, the user 2026-12-09: a short month is never netted
 *           against what other accounts hold; the bar draws it past 들어옴)
 *   spend = 들어옴 (`income`) less what is left: what the accounts paid out to spending
 * so spend + save + rest = 들어옴 + short. Pure: reads the month's flow (`moneyFlow`).
 */
export interface WhereParts {
  spend: number
  save: number
  rest: number
  short: number
}
export function whereParts(
  flow: FlowLinks & { accounts: readonly FlowAccount[] },
  income: number,
  saveIds: ReadonlySet<string>,
  saveTargets: ReadonlySet<string>,
): WhereParts {
  let save = 0
  let rest = 0
  let short = 0
  for (const a of flow.accounts) {
    for (const l of a.out) {
      if (!l.kept) continue
      if (l.targetId !== undefined && saveTargets.has(l.targetId)) save += l.amount
      else rest += l.amount
    }
    const own = ownLeft(flow, a)
    if (own < 0) short -= own
    else if (saveIds.has(a.id)) save += own
    else rest += own
  }
  return { spend: income - save - rest + short, save, rest, short }
}
