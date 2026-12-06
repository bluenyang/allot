import { monthActuals, monthMoney } from '@allot/core/calc'
import { computed, type Ref } from 'vue'

import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { monthLong, monthShort } from '../../../lib/format'
import { periodLabel } from '../../../lib/month'
import { spendChecks, spendSummary } from '../../../lib/spend-checks'
import { store } from '../../../lib/store'
import type { Kind } from './kinds'

/** What the page shows of the month: the lines, the sums, the head, the tab counts and where the money goes. */
export function useSpendMonth(kind: Ref<Kind>, ym: Ref<string>, today: string) {
  const monthNo = computed(() => Number(ym.value.slice(5, 7)))
  const monthName = computed(() => monthLong(monthNo.value))

  // ---------- the month's lines (monthActuals): the card, the tab sums and 확인할 것 ----------
  const lines = computed(() => monthActuals(store, ym.value))
  const sum = computed(() => spendSummary(lines.value))
  const checks = computed(() => spendChecks(lines.value, today))
  const tabs = computed(() => [
    {
      id: 'general' as Kind,
      label: t('spending.tabs.general'),
      count: store.spendings.filter((s) => s.how === 'lump').length,
    },
    {
      id: 'inst' as Kind,
      label: t('spending.tabs.inst'),
      count: store.spendings.filter((s) => s.how !== 'lump').length,
    },
    { id: 'subs' as Kind, label: t('spending.tabs.subs'), count: store.subscriptions.length },
  ])
  const headDesc = computed(() =>
    [
      [monthName.value, periodLabel(ym.value)].filter(Boolean).join(' '),
      t('spending.d22.headN', {
        general: sum.value.general.n,
        inst: sum.value.inst.n,
        subs: sum.value.subs.n,
      }),
      t('spending.d22.headChecks', { n: checks.value.length }),
    ].join(' · '),
  )
  const splits = computed(() => [
    {
      key: 'general',
      label: t('spending.d22.splitN', { kind: t('spending.tabs.general'), n: sum.value.general.n }),
      v: sum.value.general.sum,
    },
    {
      key: 'inst',
      label: t('spending.d22.splitN', { kind: t('spending.tabs.inst'), n: sum.value.inst.n }),
      v: sum.value.inst.sum,
    },
    {
      key: 'subs',
      label: t('spending.d22.splitN', { kind: t('spending.tabs.subs'), n: sum.value.subs.n }),
      v: sum.value.subs.sum,
    },
  ])
  // the line under the tabs: what the tab's month comes to
  const xfer = computed(() => monthMoney(store, ym.value).transfer)
  const tabNote = computed(() => {
    if (kind.value === 'general')
      return {
        text: t('spending.d22.noteGeneral', { month: monthShort(monthNo.value) }),
        v: sum.value.general.sum,
        help: t('spending.gen.foot', { day: store.settings.billingDay }),
      }
    if (kind.value === 'inst')
      return {
        text: t('spending.d22.noteInst', { month: monthShort(monthNo.value) }),
        v: sum.value.inst.sum,
      }
    return {
      text: t('spending.d22.noteSubs', {
        now: fmtMoney(xfer.value.monthlySum),
        yearly: fmtMoney(xfer.value.yearlyMonthly),
      }),
      v: xfer.value.monthlySum + xfer.value.yearlyMonthly,
    }
  })

  // ---------- where this money goes (spec 011 S-5): all numbers from monthMoney ----------
  const goes = computed(() => {
    const now = monthMoney(store, ym.value)
    const none = monthMoney({ ...store, spendings: [] }, ym.value) // the same month without any one-off spending
    const items = now.spend.items.filter((i) => i.spending.payBy === 'subs')
    // one entry per spending (by id): two spendings with the same name are two items
    const list = [...new Map(items.map((i) => [i.spending.id, i.spending])).values()]
    const first = list[0]
    const itemText = !list.length
      ? ''
      : list.length === 1
        ? t('spending.itemOne', { name: list[0]!.name }) +
          (first && first.currency !== 'KRW'
            ? t('currency.itemFx', { code: first.currency, amount: first.amount.toFixed(2) })
            : '')
        : t('spending.itemMany', { name: list[0]!.name, n: list.length - 1 })
    const rem = now.dist.remainder
    return {
      out: now.spend.remainder,
      general: now.spend.general,
      inst: now.spend.installment,
      add: now.spend.subs,
      before: none.transfer.transfer,
      after: now.transfer.transfer,
      itemText,
      rem,
      short: rem < 0,
      remBefore: none.dist.remainder,
    }
  })
  const remText = (n: number) => `${n < 0 ? '−' : ''}${fmtMoney(Math.abs(n))}`

  return { monthNo, lines, sum, checks, tabs, headDesc, splits, tabNote, goes, remText }
}
export type SpendMonth = ReturnType<typeof useSpendMonth>
