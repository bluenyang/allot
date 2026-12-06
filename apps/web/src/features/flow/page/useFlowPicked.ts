import { computed, watch } from 'vue'

import { t } from '../../../i18n'
import { store } from '../../../lib/store'
import type { FlowCore } from './useFlowCore'
import type { FlowNames } from './useFlowNames'

/** The card picked on the map: what it is, its title, and the way to pick another. */
export function useFlowPicked(core: FlowCore, names: FlowNames) {
  const { f, pick, ym, thisYm, monthName } = core
  const { cardById, outgoById, incomeById, targetOf, accTitle, outgoTitle } = names
  watch(f, (x) => {
    const p = pick.value
    if (!p || p.startsWith('ph:') || p.startsWith('tg:')) return
    if (
      !x.accounts.some((a) => a.id === p) &&
      !x.outgo.some((o) => o.id === p) &&
      !x.incomes.some((i) => i.id === p)
    )
      pick.value = null
  })
  const pickedAccount = computed(() => (pick.value ? (cardById(pick.value) ?? null) : null))
  const pickedOutgo = computed(() => (pick.value ? (outgoById(pick.value) ?? null) : null))
  const pickedIncome = computed(() => (pick.value ? (incomeById(pick.value) ?? null) : null))
  const pickedPhase = computed(() =>
    pick.value?.startsWith('ph:')
      ? (store.phases.find((p) => `ph:${p.id}` === pick.value) ?? null)
      : null,
  )
  const pickedUnlinked = computed(() =>
    pick.value?.startsWith('tg:') ? (targetOf(pick.value.slice(3)) ?? null) : null,
  )
  const boxTitle = computed(() => {
    if (pickedAccount.value) return accTitle(pickedAccount.value)
    if (pickedOutgo.value) return outgoTitle(pickedOutgo.value)
    if (pickedIncome.value) return pickedIncome.value.name ?? t('flow.salary')
    if (pickedPhase.value) return pickedPhase.value.name
    if (pickedUnlinked.value) return pickedUnlinked.value.name
    return ym.value === thisYm ? t('flow.thisMonth') : t('mf.monthBox', { month: monthName.value })
  })
  const select = (id: string) => {
    pick.value = id
  }
  return {
    pickedAccount,
    pickedOutgo,
    pickedIncome,
    pickedPhase,
    pickedUnlinked,
    boxTitle,
    select,
  }
}
export type FlowPicked = ReturnType<typeof useFlowPicked>
