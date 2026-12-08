// Where the month's money ends up, for the bar 현황 and 자금 흐름 share (the user, 2026-12-08), and what is left in each
// account, the 남음 of the flow map's account cards: one calculation, so the bar and the cards add up the same.

interface FlowAccount {
  id: string
  pay: boolean
  left: number
}
interface FlowLinks {
  links: readonly { from: string; to: string; kind: string; amount: number }[]
}

/**
 * What is left in an account at the month's end (the flow map's 남음): what came in less what it sent on and paid out
 * (`left`); the pay account's is its 여유 less the 여유 it sends on to another account.
 */
export function accountLeft(flow: FlowLinks, a: FlowAccount): number {
  if (!a.pay) return a.left
  const restSent = flow.links
    .filter((l) => l.kind === 'rest' && l.from === a.id && l.to !== a.id)
    .reduce((s, l) => s + l.amount, 0)
  return a.left - restSent
}

/**
 * Where the month's money ends up (user, 2026-12-08: the bar reads 지출 · 저축 · 여유, the same on 현황 and 자금 흐름; the
 * user, 2026-12-09: by what is left in each account, as the flow map's cards show it):
 *   save  = what is left in the accounts kept for saving and investing (`saveIds`: their use is saving or invest)
 *   rest  = what is left in every other account (the pay account's 여유 included)
 *   spend = the rest of 들어옴 (`income`): what the accounts paid out to spending
 * so spend + save + rest = 들어옴. Pure: reads the month's flow (`moneyFlow`).
 */
export interface WhereParts {
  spend: number
  save: number
  rest: number
}
export function whereParts(
  flow: FlowLinks & { accounts: readonly FlowAccount[] },
  income: number,
  saveIds: ReadonlySet<string>,
): WhereParts {
  let save = 0
  let rest = 0
  for (const a of flow.accounts) {
    const left = accountLeft(flow, a)
    if (saveIds.has(a.id)) save += left
    else rest += left
  }
  return { spend: income - save - rest, save, rest }
}
