import { addYm, monthEndBalance, needsHolidays } from '@allot/core/calc'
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
  const { f, ym } = core
  const off = computed(() => {
    if (!needsHolidays(store.settings, store.schedules)) return new Set<string>()
    const first = store.balances.reduce((m, b) => (b.date < m ? b.date : m), `${ym.value}-01`)
    return (
      offDays(
        store.holidaySets,
        `${addYm(first.slice(0, 7), -2)}-01`,
        `${addYm(ym.value, 2)}-01`,
      ) ?? new Set<string>()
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
  return { endBalance }
}
