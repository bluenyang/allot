import { adjustOf, adjustStart, type LimitTone } from '@allot/core/budget-page'
import {
  addYm,
  goalMonth,
  groupAt,
  groupValue,
  nextTransferYm,
  phaseAt,
  phaseNumbers,
  projectAccount,
  monthlyDeposits,
  ymd,
} from '@allot/core/calc'
import { type Account, type BudgetGroup } from '@allot/core/data/types'
import { groupSent } from '@allot/core/money-flow'
import { computed } from 'vue'

import { bandOf } from '../../components/budget/band'
import { t, type MessageKey } from '../../i18n'
import { weightsNow } from '../../lib/budget-view'
import { monthLong } from '../../lib/format'
import { offDays } from '../../lib/holidays-lazy'
import { monthDatesOf, thisYm } from '../../lib/month'
import { localToday } from '../../lib/now'
import { store } from '../../lib/store'
import { view } from '../../lib/view'

// The data every part of the 저축 · 투자 page reads: the month shown, the menu's rows, the flow's figures and the per item projections (GroupPage.vue).
export function useGroupData(group: BudgetGroup) {
  const saving = group === 'saving'
  const m = (key: string, vars?: Record<string, string | number>) =>
    t(`budget.${group}.${key}` as MessageKey, vars)
  const v = (key: string, vars?: Record<string, string | number>) =>
    t(`budget.v.${key}` as MessageKey, vars)
  const cat = computed(() => m('cat'))

  const todayStr = ymd(localToday())
  const nowYm = thisYm()
  const ym = computed({
    get: () => view.ym,
    set: (x: string) => {
      if (x) view.ym = x
    },
  })
  const monthName = computed(() => monthLong(Number(ym.value.slice(5, 7))))
  const ymText = (x: string) =>
    v('ym', { year: Number(x.slice(0, 4)), month: monthLong(Number(x.slice(5, 7))) })
  // the yearly limit counts a calendar year on every month basis (spec 018 S-3): the year of the month shown
  const year = computed(() => Number(ym.value.slice(0, 4)))

  const g = computed(() =>
    groupAt(
      group,
      store.accounts,
      store.phases,
      store.targets,
      store.settings,
      ym.value,
      store.monthAdjusts,
    ),
  )
  const items = computed(() => g.value.rows.map((r) => r.account))
  /** what really reaches each item's account this month (the flow's figure), beside the menu's own */
  const reach = computed(() => groupSent(store, group, ym.value))
  const reachOf = (id: string) => reach.value.rows.find((r) => r.account.id === id)
  const phase = computed(() => phaseAt(store.phases, ym.value))
  const numbers = computed(() => phaseNumbers(store.phases))
  const target = computed(() => g.value.target)
  /** spec 019 S-37: the items already get their money from targets of their own accounts — no total is offered then. */
  const perItem = computed(() =>
    store.targets.filter(
      (x) => x.kind !== group && !!x.accountId && items.value.some((a) => a.id === x.accountId),
    ),
  )
  const ratio = computed(() => g.value.mode === 'ratio')
  const adjust = computed(() =>
    target.value ? adjustOf(store.monthAdjusts, ym.value, target.value.id) : undefined,
  )
  const adjustBase = computed(() =>
    adjust.value && target.value ? adjustStart(store, ym.value, target.value).base : 0,
  )
  const targetValue = computed(() =>
    ratio.value ? g.value.total : groupValue(g.value, adjust.value),
  )
  /** Holidays for the dates and projections: from the oldest balance record of the menu's accounts to 14 months on. */
  const off = computed(() => {
    const ids = new Set(items.value.map((a) => a.id))
    const lo = addYm(ym.value < nowYm ? ym.value : nowYm, -1)
    const first = store.balances
      .filter((b) => ids.has(b.accountId))
      .reduce((x, b) => (b.date < x ? b.date : x), `${lo}-01`)
    const hi = addYm(ym.value > nowYm ? ym.value : nowYm, 14)
    return offDays(store.holidaySets, `${first.slice(0, 7)}-01`, `${hi}-01`) ?? new Set<string>()
  })
  const offs = computed(() => store.off ?? off.value)
  const nextYm = computed(() => nextTransferYm(todayStr, store.settings, offs.value, store.cards))
  const nextDate = computed(() => monthDatesOf(nextYm.value).transfer.date)
  const band = (x: string) => bandOf(store.phases, x)

  // ---------- per item: the projection from the month shown, this year's payments, the maturity ----------
  const proj = computed(
    () =>
      new Map(
        items.value.map((a) => [a.id, projectAccount(a, store, off.value, ym.value, 12)] as const),
      ),
  )
  const endOf = (a: Account) => proj.value.get(a.id)?.[0]?.end ?? null
  /** what goes into each item in each month of the year shown (`monthlyDeposits`: the planned money, regular
   * transfers in and recorded deposits); `paid` is its year, the tile '올해 넣은 돈' its months up to the one shown */
  const deposits = computed(
    () =>
      new Map(
        items.value.map((a) => [a.id, monthlyDeposits(a, store, off.value, year.value)] as const),
      ),
  )
  const paid = computed(
    () =>
      new Map([...deposits.value].map(([id, by]) => [id, by.reduce((s, x) => s + x, 0)] as const)),
  )
  /** The month each Savings goal is reached (`goalMonth` looks up to 50 years ahead: once per change, not per use). */
  const goalYm = computed(
    () =>
      new Map(
        items.value.map(
          (a) => [a.id, saving && has(a.goal) ? goalMonth(a, store, off.value) : null] as const,
        ),
      ),
  )
  const weights = computed(() => weightsNow(items.value, store.balances, g.value.mode))
  const weightOf = (id: string) => weights.value.rows.find((r) => r.id === id) ?? null
  const has = (x: number | null | undefined): x is number => x !== null && x !== undefined
  const toneOf = (x: LimitTone) => (x === 'ok' ? undefined : x)

  return {
    group,
    saving,
    m,
    v,
    cat,
    todayStr,
    nowYm,
    ym,
    monthName,
    ymText,
    year,
    g,
    items,
    reach,
    reachOf,
    phase,
    numbers,
    target,
    perItem,
    ratio,
    adjust,
    adjustBase,
    targetValue,
    nextYm,
    nextDate,
    off,
    band,
    proj,
    endOf,
    deposits,
    paid,
    goalYm,
    weights,
    weightOf,
    has,
    toneOf,
  }
}

export type GroupData = ReturnType<typeof useGroupData>
