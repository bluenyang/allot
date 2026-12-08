// Where the month's money ends up, for the bar 현황 and 자금 흐름 share (the user, 2026-12-08).

/**
 * Where the month's money ends up (user, 2026-12-08: the bar reads 지출 · 저축 · 여유, the same on 현황 and 자금 흐름, so
 * the spending 자금 흐름 draws out of the accounts shows on 현황 too):
 *   spend = 빠짐 (paid from the pay account or a card) + what each account the pay account sends to pays out this month
 *           (its outgo cards, up to what it got from the pay account)
 *   save  = the rest of 보냄: what stays in those accounts
 *   rest  = 여유
 * so spend + save + rest = in. Pure: reads the month's flow (`moneyFlow`) and its four numbers (the web's `homeFigures`).
 */
export interface WhereParts {
  spend: number
  save: number
  rest: number
}
export function whereParts(
  flow: {
    pay: string
    accounts: readonly {
      id: string
      pay: boolean
      out: readonly { kind: string; amount: number }[]
    }[]
    links: readonly { from: string; to: string; kind: string; amount: number }[]
  },
  fig: { send: number; out: number; rest: number },
): WhereParts {
  let spentVia = 0
  for (const a of flow.accounts) {
    if (a.pay) continue
    const fromPay = flow.links
      .filter((l) => l.to === a.id && l.from === flow.pay && l.kind !== 'rest')
      .reduce((s, l) => s + l.amount, 0)
    if (!fromPay) continue
    const outgo = a.out.filter((l) => l.kind === 'outgo').reduce((s, l) => s + l.amount, 0)
    spentVia += Math.min(fromPay, outgo)
  }
  spentVia = Math.min(spentVia, Math.max(fig.send, 0))
  return { spend: fig.out + spentVia, save: fig.send - spentVia, rest: fig.rest }
}
