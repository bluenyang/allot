import { addYm, incomeAt } from '@allot/core/calc'
import { whenShort } from '@allot/core/event-when'
import { computed, onActivated, ref, watch } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { monthDatesOf, ymOfDay } from '../../lib/month'
import { loadProposals } from '../../lib/proposals'
import { store, subName } from '../../lib/store'
import { blockOf, eventSlot } from './homePays'
import type { HomeBase } from './useHomeBase'

export type Tab = 'next' | 'pending' | 'checks' | 'trend'

/** The tabs under the cards (예정 / AI 제안 / 확인할 것 / 고정 지출 추이) and what 예정 and the schedule list. */
export function useHomeTabs(base: HomeBase) {
  const { ym, h, dates, today, d22 } = base
  const tab = ref<Tab>('next')
  const horizon = computed(() => addYm(ym.value, 9))
  // a change belongs to the month whose period holds its date
  const nextChanges = computed(() =>
    store.planChanges
      .filter((c) => c.effective && ymOfDay(c.effective) >= ym.value)
      .sort((a, b) => (a.effective! < b.effective! ? -1 : 1)),
  )
  const undated = computed(() => store.planChanges.filter((c) => !c.effective))
  // an event's `when` is a saved month name: it is compared as a name (spec 018 S-4)
  const nextEvents = computed(() =>
    store.events.filter((e) => e.state !== 'done' && e.when.slice(0, 7) <= horizon.value),
  )
  const openChecks = computed(() => store.checks.filter((c) => !c.done).length)
  /** 다가오는 일정 (spec 022 R-4): the next pay and split, the dated plan changes and the events, soonest first (5 at most). */
  const schedRows = computed(() => {
    const rows: {
      key: string
      sort: string
      block: { m: string; d: string }
      name: string
      note: string
    }[] = []
    const dated = (key: string, date: string, title: string, line: string) =>
      rows.push({ key, sort: date, block: blockOf(date), name: title, note: line })
    const d = dates.value
    if (d.transfer.date >= today)
      dated(
        'xfer',
        d.transfer.date,
        d22('evXfer'),
        t('dashboard.home.kpi.sendSub', {
          day: Number(d.transfer.date.slice(8)),
          n: h.sends.value.length,
        }),
      )
    // the next pay day still to come: this month's, else the next month's; none when the month shown is long past
    // (a past date is never listed as upcoming). The amount is the salary's own, of the month that pays it.
    for (const m of [ym.value, addYm(ym.value, 1)]) {
      const pay = monthDatesOf(m).pay.date
      if (pay < today) continue
      const salary =
        m === ym.value ? h.salary.value : incomeAt(store, m).rows.find((r) => r.key === 'salary')
      dated('pay', pay, d22('evPay'), fmtMoney(salary?.expected ?? 0))
      break
    }
    for (const c of nextChanges.value.slice(0, 3))
      dated(
        `c-${c.id}`,
        c.effective!,
        d22('evChange'),
        d22('evPlan', { name: subName(c.subId), note: c.to.plan || c.note || '' }).replace(
          / · $/,
          '',
        ),
      )
    for (const e of nextEvents.value.slice(0, 3)) {
      const slot = eventSlot(e.when)
      rows.push({
        key: `e-${e.id}`,
        sort: slot.sort,
        block: slot.block,
        name: e.title,
        note: `${whenShort(e.when)} · ${e.kind}`,
      })
    }
    return rows.sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0)).slice(0, 5)
  })
  const tabs = computed(() => [
    {
      id: 'next' as const,
      label: t('dashboard.tabNext'),
      count: h.pays.value.length + nextChanges.value.length + nextEvents.value.length,
    },
    { id: 'pending' as const, label: t('dashboard.tabAi'), count: store.pendingProposals },
    { id: 'checks' as const, label: t('dashboard.checks'), count: openChecks.value },
    { id: 'trend' as const, label: t('dashboard.trend') },
  ])
  watch(tab, (v) => {
    if (v === 'pending') void loadProposals()
  })
  onActivated(() => {
    if (tab.value === 'pending') void loadProposals()
  })
  const paysSum = computed(() => h.pays.value.reduce((a, p) => a + p.krw, 0))
  const soon = computed(() => h.pays.value.filter((p) => p.dday <= 7))
  return {
    tab,
    tabs,
    nextChanges,
    undated,
    nextEvents,
    openChecks,
    schedRows,
    paysSum,
    soon,
  }
}
