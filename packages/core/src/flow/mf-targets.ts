// moneyFlow, step 2: the targets, out of the pay account. Moved verbatim out of `moneyFlow`.
import type { Account } from '../data/types.ts'
import { groupAt } from '../distribution/groups.ts'
import type { MfBuild } from './mf-build.ts'

/** What each target sends out of the pay account. */
export function sendTargets(bld: MfBuild) {
  const { state, ym, accounts, has, payId, pay, onPay, transferDate, cards, card, move, rowOf } =
    bld
  // ---------- the targets, out of the pay account ----------
  for (const t of state.targets) {
    if (t.kind === 'remainder') continue
    const amount = rowOf(t.id)
    if (!amount) continue
    if (t.kind === 'saving' || t.kind === 'invest') {
      const g = groupAt(
        t.kind,
        accounts,
        state.phases,
        state.targets,
        state.settings,
        ym,
        state.monthAdjusts ?? [],
      )
      const gt = state.targets.filter((x) => x.kind === t.kind)
      const covers = (a: Account) => (gt.find((x) => x.accountId === a.id) ?? g.target)?.id === t.id
      let placed = 0
      for (const r of g.rows) {
        if (!covers(r.account) || !r.amount) continue
        placed += r.amount
        if (r.account.id === payId)
          cards.get(pay)!.out.push({
            key: `g:${t.id}:${r.account.id}`,
            kind: 'group',
            amount: r.amount,
            targetId: t.id,
            date: transferDate,
            kept: true,
          })
        else
          move(pay, card(r.account.id).id, {
            key: `g:${t.id}:${r.account.id}`,
            kind: 'group',
            amount: r.amount,
            targetId: t.id,
            date: transferDate,
          })
      }
      // an adjustment whose items send nothing that month: the target gets it itself (`groupAt`)
      const rest = amount - placed
      if (Math.abs(rest) >= 0.5) {
        if (has(t.accountId) && !onPay(t.accountId))
          move(pay, card(t.accountId).id, {
            key: `t:${t.id}`,
            kind: 'target',
            amount: rest,
            targetId: t.id,
            date: transferDate,
          })
        else
          cards.get(pay)!.out.push({
            key: `t:${t.id}`,
            kind: 'target',
            amount: rest,
            targetId: t.id,
            date: transferDate,
            kept: true,
          })
      }
      continue
    }
    if (has(t.accountId) && !onPay(t.accountId))
      move(pay, card(t.accountId).id, {
        key: `t:${t.id}`,
        kind: 'target',
        amount,
        targetId: t.id,
        date: transferDate,
      })
    else
      cards.get(pay)!.out.push({
        key: `t:${t.id}`,
        kind: 'target',
        amount,
        targetId: t.id,
        date: transferDate,
        kept: true,
      })
  }
}
