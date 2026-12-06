import {
  addYm,
  monthMoney,
  nextPayment,
  planAt,
  planOn,
  ymd,
  type SubActual,
} from '@allot/core/calc'
import type { Category, Subscription } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import { actualOf } from '../../../components/spend/useActual'
import { markOf } from '../../../components/ui/mark'
import { t } from '../../../i18n'
import { CATEGORY_IDS, catLabel, pathLabel } from '../../../lib/labels'
import { monthBasis, thisYm, ymOfDay } from '../../../lib/month'
import { localToday } from '../../../lib/now'
import { store } from '../../../lib/store'
import { monthsAround, trendOf } from '../../../lib/trend'
import { charge, monthly } from './subsRow'

const PATH_IDS = ['direct', 'google', 'apple', 'telecom'] as const
/** The category filter: the six and 기타 (`other`, spec 013 S-18). */
const CATS: Category[] = [...new Set<Category>([...CATEGORY_IDS, 'other'])]

/** The list's rows, filters, the four summary numbers and the month's transfers (what the 구독 tab's views share). */
export function useSubsRows(ym: () => string, lines: () => readonly SubActual[]) {
  const now = localToday()
  /** The next charge by the schedule the calendar and MCP use (no horizon: a first charge any distance away shows). */
  const upcoming = (base: Subscription) => nextPayment(base, store.planChanges, now)
  const rows = computed(() =>
    store.subscriptions.map((base) => {
      // the plan of the month shown: the changes whose date lies in its period or before it (spec 018 S-3)
      const p = planAt(base, store.planChanges, ym(), monthBasis.value)
      const pending = store.planChanges.some(
        (c) => c.subId === base.id && (!c.effective || ymOfDay(c.effective) > ym()),
      )
      // the next charge that will really be made, whatever the row's status is (A-36, A-42); its own plan when it is not
      // what the row shows (review 4 finding 1)
      const next = upcoming(base)
      const at = next ? planOn(base, store.planChanges, ymd(next)) : null
      const nextCharge =
        at && (at.plan !== p.plan || charge(at) !== charge(p) || p.status !== 'active') ? at : null
      // the month's charges and what was really paid for them (spec 020)
      const line = lines().find((l) => l.sub.id === base.id)
      const of = line ? { kind: 'sub' as const, sub: base, ym: ym() } : null
      const mk = of && line ? markOf(line.expected, actualOf(of), { name: p.name }) : null // the month's expected sum is the line's (no second monthActuals)
      return { base, p, monthly: monthly(p), next, nextCharge, pending, line, of, mk }
    }),
  )
  // the month's transfer with its subscription-account one-offs (spec 011 S-5)
  const xfer = computed(() => monthMoney(store, ym()).transfer)
  const xferNext = computed(() => monthMoney(store, addYm(ym(), 1)).transfer)
  const monthlyTotal = computed(() => xfer.value.monthlySum + xfer.value.yearlyMonthly)
  /** the monthly subscription sum, two months back and three ahead (a plan change shows; 2026-12-06) */
  const totalTrend = computed(() =>
    trendOf(
      monthsAround(ym(), 2).map((m) => {
        const x = monthMoney(store, m).transfer
        return { ym: m, v: x.monthlySum + x.yearlyMonthly }
      }),
      thisYm(),
      `(${t('mf.expected')})`,
    ),
  )
  const nextTotal = computed(() => xferNext.value.monthlySum + xferNext.value.yearlyMonthly)
  const active = computed(() => rows.value.filter((r) => r.p.status === 'active'))
  const unverified = computed(() => active.value.filter((r) => !r.p.verified))
  const yearlyCount = computed(() => active.value.filter((r) => r.p.cycle === 'yearly').length)
  const usdCount = computed(() => active.value.filter((r) => r.p.currency === 'USD').length)
  /** Active items in a foreign currency other than USD (spec 013 S-23): then the buffer line is each currency's own buffer. */
  const otherForeign = computed(() =>
    active.value.some((r) => r.p.currency !== 'KRW' && r.p.currency !== 'USD'),
  )

  const status = ref<'all' | 'active' | 'company' | 'cancelled'>('active')
  const cat = ref<'' | Category>('')
  const path = ref('')
  const q = ref('')
  const statusOpts = computed(() =>
    (['all', 'active', 'company', 'cancelled'] as const).map((id) => ({
      id,
      label: t(`subscriptions.filter.${id}`),
      count: id === 'all' ? rows.value.length : rows.value.filter((r) => r.p.status === id).length,
    })),
  )
  const catOpts = computed(() => [
    ['' as '' | Category, t('subscriptions.allCategories')] as const,
    ...CATS.map((k) => [k as '' | Category, catLabel(k)] as const),
  ])
  const pathOpts = computed(() => [
    ['', t('subscriptions.allPaths')] as const,
    ...PATH_IDS.map((k) => [k as string, pathLabel(k)] as const),
  ])
  const shown = computed(() =>
    rows.value
      .filter(
        (r) =>
          (status.value === 'all' || r.p.status === status.value) &&
          (!cat.value || r.p.category === cat.value) &&
          (!path.value || r.p.path === path.value) &&
          (!q.value.trim() || r.p.name.toLowerCase().includes(q.value.trim().toLowerCase())),
      )
      .sort(
        (a, b) => (a.next ? a.next.getTime() : Infinity) - (b.next ? b.next.getTime() : Infinity),
      ),
  )
  return {
    xfer,
    xferNext,
    monthlyTotal,
    totalTrend,
    nextTotal,
    active,
    unverified,
    yearlyCount,
    usdCount,
    otherForeign,
    status,
    cat,
    path,
    q,
    statusOpts,
    catOpts,
    pathOpts,
    shown,
  }
}
export type SubsRows = ReturnType<typeof useSubsRows>
export type Row = SubsRows['shown']['value'][number]
