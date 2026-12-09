// Where the month's money ends up, for the bar 현황 and 자금 흐름 share (the user, 2026-12-08), and what is left in each
// account, the 남음 of the flow map's account cards: one calculation, so the bar and the cards add up the same.

interface FlowAccount {
  id: string
  pay: boolean
  left: number
  in: readonly { amount: number; apart?: boolean }[]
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
 * What is left in an account at the month's end (the flow map's 남음): what came in (`accountIn`) less what it sent on
 * and paid out; the pay account's is its 여유 and what was transferred back into it, less the 여유 it sends on to
 * another account.
 */
export function accountLeft(flow: FlowLinks, a: FlowAccount): number {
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
 *   save  = what is left in the accounts kept for saving and investing (`saveIds`: their use is saving or invest)
 *   rest  = what is left in every other account (the pay account's 여유 included)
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
): WhereParts {
  let save = 0
  let rest = 0
  let short = 0
  for (const a of flow.accounts) {
    const own = accountLeft(flow, a)
    if (own < 0) short -= own
    else if (saveIds.has(a.id)) save += own
    else rest += own
  }
  return { spend: income - save - rest + short, save, rest, short }
}
