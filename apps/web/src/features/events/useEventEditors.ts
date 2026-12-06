import type {
  AccountTransfer,
  Debt,
  IncomeExtra,
  IncomeItem,
  PlanEvent,
  ScheduleItem,
} from '@allot/core/data/types'
import { ref, type Ref } from 'vue'
import { useRouter } from 'vue-router'

import type { AddKind } from '../../components/events/AddDialog.vue'
import { store } from '../../lib/store'
import type { CalEvent } from './calendar'

const find = <T extends { id: string }>(list: readonly T[], id: string) =>
  list.find((x) => x.id === id)

/** Which editor is open on the 일정 screen (undefined = closed, null = a new one), and where a line or an add leads. */
export function useEventEditors(ym: Ref<string>) {
  const router = useRouter()
  const evEd = ref<PlanEvent | null | undefined>(undefined)
  const debtEd = ref<Debt | null | undefined>(undefined)
  const siEd = ref<ScheduleItem | null | undefined>(undefined)
  const incEd = ref<IncomeItem | null | undefined>(undefined)
  const exEd = ref<IncomeExtra | null | undefined>(undefined)
  const trEd = ref<AccountTransfer | null | undefined>(undefined)
  const salaryOpen = ref(false)
  const adding = ref(false)
  /** A line of the chosen day or the month list opens what it belongs to: its editor here, else its page. */
  function open(e: CalEvent) {
    const r = e.ref
    if (!r) return
    switch (r.list) {
      case 'salary':
        salaryOpen.value = true
        break
      case 'incomes':
        incEd.value = find(store.incomes, r.id) ?? undefined
        break
      case 'incomeExtras':
        exEd.value = find(store.incomeExtras, r.id) ?? undefined
        break
      case 'transfers':
        trEd.value = find(store.transfers, r.id) ?? undefined
        break
      case 'schedules':
        siEd.value = find(store.schedules, r.id) ?? undefined
        break
      case 'subscriptions':
      case 'planChanges':
        router.push('/spend/subs')
        break
      case 'spendings':
        router.push('/spend/general')
        break
      case 'cards':
        router.push({ path: '/flow', query: { tab: 'accounts' } })
        break
      case 'accounts':
        router.push(find(store.accounts, r.id)?.use === 'invest' ? '/invest' : '/saving')
        break
      default:
        router.push({ path: '/flow', query: { ym: e.ym ?? ym.value } })
    }
  }
  const canOpen = (e: CalEvent) => !!e.ref
  function pick(kind: AddKind) {
    adding.value = false
    switch (kind) {
      case 'extra':
        exEd.value = null
        break
      case 'income':
        incEd.value = null
        break
      case 'transfer':
        trEd.value = null
        break
      case 'split':
        router.push({ path: '/flow', query: { ym: ym.value } })
        break
      case 'spend':
        router.push({ path: '/spend/general', query: { add: '' } })
        break
      case 'sub':
        router.push({ path: '/spend/subs', query: { add: '' } })
        break
      case 'schedule':
        siEd.value = null
        break
      case 'plan':
        evEd.value = null
        break
      case 'debt':
        debtEd.value = null
        break
    }
  }
  return { evEd, debtEd, siEd, incEd, exEd, trEd, salaryOpen, adding, open, canOpen, pick }
}
export type EventEditors = ReturnType<typeof useEventEditors>
