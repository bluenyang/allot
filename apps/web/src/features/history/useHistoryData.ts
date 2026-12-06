import { computed, onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import { PERIOD_KINDS, periodBounds, periodQuery, type PeriodKind } from '../../lib/history-period'
import { store } from '../../lib/store'
import type { ChangeSet } from './types'

const PAGE = 30

/** The loaded change sets, their paging and the period (server side), and the phone/open-row state of the list. */
export function useHistoryData() {
  const sets = ref<ChangeSet[]>([])
  const open = ref<Set<string>>(new Set())
  const busy = ref(false)
  const more = ref(true)
  const error = ref('')

  // phone: one card per set (the design's MHistory)
  const phoneMq = window.matchMedia('(max-width: 760px)')
  const phone = ref(phoneMq.matches)
  const onMq = () => {
    phone.value = phoneMq.matches
  }
  phoneMq.addEventListener('change', onMq)
  onBeforeUnmount(() => phoneMq.removeEventListener('change', onMq))

  // ---------- period (server side) ----------
  const period = ref<PeriodKind>('all')
  const pFrom = ref('')
  const pTo = ref('')
  const periodOpts = computed(() =>
    PERIOD_KINDS.map((id) => [id, t(`history.periodOpt.${id}` as MessageKey)] as const),
  )
  watch([period, pFrom, pTo], () => {
    void load()
  })

  // Only the answer to the latest request is shown (a period changed twice quickly answers out of order).
  let seq = 0
  async function load(reset = true) {
    const mine = ++seq
    busy.value = true
    error.value = ''
    try {
      const last = sets.value.at(-1)
      const before =
        !reset && last
          ? `&before=${encodeURIComponent(last.at)}&beforeId=${encodeURIComponent(last.id)}`
          : ''
      const range = periodQuery(
        periodBounds(period.value, new Date(), pFrom.value, pTo.value, store.preferences.timezone),
      )
      const page = await api<ChangeSet[]>('GET', `/api/changes?limit=${PAGE}${range}${before}`)
      if (mine !== seq) return
      sets.value = reset ? page : [...sets.value, ...page]
      more.value = page.length === PAGE
    } catch (e) {
      if (mine === seq) error.value = e instanceof ApiError ? e.message : t('history.loadFailed')
    } finally {
      if (mine === seq) busy.value = false
    }
  }
  onMounted(() => load())
  onActivated(() => load())

  const toggle = (id: string) => {
    const n = new Set(open.value)
    if (!n.delete(id)) n.add(id)
    open.value = n
  }
  return { sets, open, busy, more, error, phone, period, pFrom, pTo, periodOpts, load, toggle }
}
export type HistoryData = ReturnType<typeof useHistoryData>
