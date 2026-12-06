// moneyFlow, step 7 (R-4): 나가는 만큼 per target. Moved verbatim out of `moneyFlow`.
import type { OutgoItemType } from '../data/types.ts'
import { modeOf, sendKind } from '../distribution/targets.ts'
import { rateOf } from '../subscriptions/fx.ts'
import { planAt } from '../subscriptions/plans.ts'
import type { MfBoxes } from './mf-boxes.ts'
import type { MfBuild } from './mf-build.ts'
import type { MfNeeded, MfNeededLine } from './money-flow-types.ts'

/** The lines each target's sending is made of. */
export function addNeeded(bld: MfBuild, bx: MfBoxes) {
  const { state, ym, ctx, spend, plan, has, pay, cards, s, rowOf } = bld
  const { placed, accountOfCard } = bx
  // ---------- R-4 나가는 만큼 ----------
  const needed: MfNeeded[] = []
  for (const t of state.targets) {
    const o = plan.byTarget[t.id]
    if (!o || !sendKind(t) || modeOf(t) !== 'outgo') continue
    const total = rowOf(t.id)
    const account = has(t.accountId) ? accountOfCard(t.accountId) : pay
    const lines: MfNeededLine[] = []
    const add = (l: MfNeededLine) => {
      const have = lines.find((x) => x.key === l.key)
      if (have) have.amount += l.amount
      else lines.push(l)
    }
    const whereOf = (type: OutgoItemType, id: string) => [...(placed.get(`${type}:${id}`) ?? [])][0]
    let fx = 0
    let round = 0
    for (const i of o.items) {
      if (i.kind === 'sub') {
        const w = i.cardId ? `bill:${i.cardId}` : whereOf('subscription', i.id)
        add({
          key: `o:${w ?? `sub:${i.id}`}`,
          kind: 'outgo',
          amount: i.amount,
          ...(w ? { outgo: w } : { name: i.name }),
        })
        const base = state.subscriptions.find((x) => x.id === i.id)
        const p = base ? planAt(base, state.planChanges, ym, ctx) : null
        if (p && p.currency !== 'KRW') fx += (i.amount * rateOf(p.currency, s).buffer) / 100
      } else if (i.kind === 'card')
        add({ key: `o:bill:${i.id}`, kind: 'outgo', amount: i.amount, outgo: `bill:${i.id}` })
      else if (i.kind === 'living') {
        const w = whereOf('living', i.id)
        add({
          key: `o:${w ?? `living:${i.id}`}`,
          kind: 'outgo',
          amount: i.amount,
          ...(w ? { outgo: w } : { name: i.name }),
        })
      } else if (i.kind === 'spendSubs') {
        // the spendings paid from the subscription account, by the card each is in
        const items = spend.items.filter((x) => x.from === 'subs')
        let left = i.amount
        for (const x of items) {
          const w = whereOf('spending', x.spending.id)
          const amount = Math.min(left, x.amount)
          left -= amount
          add({ key: `o:${w ?? 'spend'}`, kind: 'outgo', amount, ...(w ? { outgo: w } : {}) })
        }
        if (Math.abs(left) >= 0.5) add({ key: 'o:spend', kind: 'outgo', amount: left })
      } else if (i.kind === 'round') round += i.amount
      else if (i.kind === 'transfer')
        add({ key: `x:${i.id}`, kind: 'transfer', amount: i.amount, transferId: i.id })
      else if (i.kind === 'transferIn')
        add({ key: `xi:${i.id}`, kind: 'transferIn', amount: i.amount, transferId: i.id })
    }
    // the round item is the currency margin and the round-ups together (`transferAt`): the margin is each foreign
    // subscription's share × its buffer %, the rest the round-up
    if (round) {
      const f = Math.min(fx, round)
      if (Math.abs(f) >= 0.5) lines.push({ key: 'fx', kind: 'fx', amount: f })
      if (Math.abs(round - f) >= 0.5) lines.push({ key: 'round', kind: 'round', amount: round - f })
      else if (Math.abs(f) < 0.5) lines.push({ key: 'round', kind: 'round', amount: round })
    }
    const sum = lines.reduce((a, l) => a + l.amount, 0)
    // a month adjustment takes the place of its amount (spec 013 S-14), and outside its months a target sends nothing
    if (Math.abs(total - sum) >= 0.5)
      lines.push({ key: 'adjust', kind: 'adjust', amount: total - sum })
    const n: MfNeeded = { targetId: t.id, account, lines, total }
    needed.push(n)
    const c = cards.get(account)
    if (c && !c.needed) c.needed = n
  }
  return needed
}
