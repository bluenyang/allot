import { unlinkedTargets } from '@allot/core/accounts'
import { ymd } from '@allot/core/calc'
import { moneyFlow } from '@allot/core/money-flow'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { t, lang } from '../../../i18n'
import { accName } from '../../../lib/flow-look'
import { monthLong } from '../../../lib/format'
import { homeFigures } from '../../../lib/home'
import { ymOfDay } from '../../../lib/month'
import { localToday } from '../../../lib/now'
import { store } from '../../../lib/store'
import { view } from '../../../lib/view'

/** The month looked at, the picked card, the month's money and the few values every part of the screen shares. */
export function useFlowCore() {
  const today = ymd(localToday())
  const thisYm = ymOfDay(today)
  /** The picked card: an income (`in:`), account (`ac:`), outgo card, a target with no account (`tg:`), or a phase (`ph:`); null = the month. */
  const pick = ref<string | null>(null)
  const ym = computed({
    get: () => view.ym,
    set: (v: string) => {
      if (v) {
        view.ym = v
        pick.value = null
      }
    },
  })
  const monthName = computed(() => monthLong(Number(ym.value.slice(5, 7))))
  // 현황's links carry the month as `?ym=` (spec 019 S-12): the page opens on it
  const route = useRoute()
  function ymFromQuery() {
    if (route.path !== '/flow') return
    const q = Array.isArray(route.query.ym) ? route.query.ym[0] : route.query.ym
    if (typeof q === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(q)) view.ym = q
  }
  ymFromQuery()
  watch(() => route.query.ym, ymFromQuery)
  // ---------- the month's money ----------
  /** A take-home tried on this screen only (never saved); null = what comes in that month. */
  const payTry = ref<number | null>(null)
  const f = computed(() =>
    moneyFlow(store, ym.value, payTry.value === null ? {} : { pay: payTry.value }),
  )
  const fig = computed(() => homeFigures(f.value.money))
  const payCard = computed(() => f.value.accounts.find((a) => a.pay)!)
  const payName = computed(() =>
    f.value.payAccountId ? accName(f.value.payAccountId) : t('flow.payNameUnset'),
  )
  const ko = computed(() => lang.value !== 'en')
  const shortName = computed(() => t('mf.short'))
  // a target that wants an account and has none (it needs 통장 고르기)
  const unlinked = computed(() =>
    unlinkedTargets(store.targets, store.accounts).filter((x) => x.kind !== 'remainder'),
  )
  return {
    today,
    thisYm,
    pick,
    ym,
    monthName,
    payTry,
    f,
    fig,
    payCard,
    payName,
    ko,
    shortName,
    unlinked,
  }
}
export type FlowCore = ReturnType<typeof useFlowCore>
