import { ymd } from '@allot/core/calc'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { lang, t, type MessageKey } from '../../i18n'
import { monthLong } from '../../lib/format'
import { ymOfDay } from '../../lib/month'
import { localToday } from '../../lib/now'
import { view } from '../../lib/view'
import { useHome } from './useHome'

/** The month 현황 shows and what every part of it reads: the store's figures of that month (`useHome`), today, the router. */
export function useHomeBase() {
  const now = localToday()
  const today = ymd(now)
  const thisYm = ymOfDay(today)
  const router = useRouter()
  const route = useRoute()
  const ym = computed({
    get: () => view.ym,
    set: (v: string) => {
      if (v) view.ym = v
    },
  })
  const h = useHome(ym, now)
  const fig = h.fig
  const dist = h.dist
  const dates = h.dates
  const year = computed(() => Number(ym.value.slice(0, 4)))
  const month = computed(() => Number(ym.value.slice(5, 7)))
  const monthTitle = computed(() =>
    t('dashboard.monthText', {
      year: year.value,
      month: lang.value === 'en' ? monthLong(month.value) : month.value,
    }),
  )
  const isNow = computed(() => ym.value === thisYm)
  /** A link's words without the arrow the kit's small link draws itself. */
  const bare = (s: string) => s.replace(/\s*→$/, '')
  const d22 = (k: string, p?: Record<string, unknown>) =>
    t(`dashboard.home.d22.${k}` as MessageKey, p as never)
  return {
    now,
    today,
    thisYm,
    router,
    route,
    ym,
    h,
    fig,
    dist,
    dates,
    year,
    month,
    monthTitle,
    isNow,
    bare,
    d22,
  }
}

export type HomeBase = ReturnType<typeof useHomeBase>
