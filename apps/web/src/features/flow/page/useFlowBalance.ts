import { addYm, monthEndBalance, needsHolidays, nextBill } from '@allot/core/calc'
import { accountLeft } from '@allot/core/money-flow'
import { computed } from 'vue'

import { offDays } from '../../../lib/holidays-lazy'
import { store } from '../../../lib/store'
import type { FlowCore } from './useFlowCore'

/**
 * Each account card's balance at the end of the month looked at (spec 026 R-2, D-2): `monthEndBalance`, the same count as
 * the account sheet's forecast from a record, from 0 without one. The unnamed pay account (no account of the user's: no
 * record can be written on it) counts from 0 too: its own 남음. The holidays are the ones the box's forecast uses.
 */
export function useFlowBalance(core: FlowCore) {
  const { f, ym, today } = core
  // the holidays from the first record (or the month looked at, or today) to the end of the month after next of the
  // later of the two: the next card bill is looked for that far (nextBill)
  const off = computed(() => {
    if (!needsHolidays(store.settings, store.schedules)) return new Set<string>()
    const lo = [`${ym.value}-01`, today].sort()[0]!
    const first = store.balances.reduce((m, b) => (b.date < m ? b.date : m), lo)
    const end = [ym.value, today.slice(0, 7)].sort()[1]!
    return (
      offDays(store.holidaySets, `${addYm(first.slice(0, 7), -2)}-01`, `${addYm(end, 3)}-01`) ??
      new Set<string>()
    )
  })
  /** card id (`ac:…`) → the balance at the month's end */
  const endBalance = computed(() => {
    const x = f.value
    const out = new Map<string, number>()
    for (const a of x.accounts) {
      const acc = a.accountId ? store.accounts.find((s) => s.id === a.accountId) : undefined
      out.set(a.id, acc ? monthEndBalance(acc, store, off.value, ym.value) : accountLeft(x, a))
    }
    return out
  })
  /** spec 027 R-2: each account's next card bill from today (null for one that pays no card) */
  const nextBills = computed(() => {
    const out = new Map<string, ReturnType<typeof nextBill>>()
    for (const a of store.accounts) out.set(a.id, nextBill(a, store, off.value, today))
    return out
  })
  return { endBalance, nextBills }
}
