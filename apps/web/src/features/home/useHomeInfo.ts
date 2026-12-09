import { computed, nextTick, type ComputedRef, type Ref } from 'vue'

import { markOf, type MarkView } from '../../components/ui/mark'
import { t, type MessageKey } from '../../i18n'
import type { ActualOf } from '../../lib/actuals'
import { fmtMoney } from '../../lib/display'
import { monthShort } from '../../lib/format'
import { homeTodos } from '../../lib/home-lists'
import { roundSuffix } from '../../lib/labels'
import { store } from '../../lib/store'
import { mdShort } from './homeUi'
import type { HomeBase } from './useHomeBase'
import type { Tab } from './useHomeTabs'
import type { Box } from './useHomeTiles'

/** What the info box (the aside's 할 일 and the numbers' details) lists. */
export function useHomeInfo(
  base: HomeBase,
  d: {
    box: ComputedRef<Box | ''>
    openBox: (k: Box) => void
    tab: Ref<Tab>
    openChecks: ComputedRef<number>
    openSalary: () => void
    markFor: (x: ActualOf, name: string) => MarkView
  },
) {
  const { h, ym, thisYm, fig, dates } = base
  const { box, openBox, tab, openChecks, openSalary, markFor } = d
  /** 할 일's 보기 for a list under the tabs: picks the tab and brings the tabs into view (the user, 2026-12-08: the button
   * changed only the tab, below the fold, so it looked dead). */
  const showTab = (x: Tab) => {
    tab.value = x
    void nextTick(() =>
      document.getElementById('home-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    )
  }
  const todos = computed(() =>
    homeTodos({
      salaryWaiting: h.salary.value.received === null,
      ym: ym.value,
      thisYm,
      proposals: store.pendingProposals,
      openChecks: openChecks.value,
      short: fig.value.short,
    }).map((k) => {
      if (k === 'salary')
        return {
          key: k,
          title: t('dashboard.home.todo.salary'),
          reason: t('dashboard.home.todo.salarySub', { date: mdShort(dates.value.pay.date) }),
          btn: t('dashboard.home.todo.write'),
          go: openSalary,
        }
      if (k === 'ai')
        return {
          key: k,
          title: t('dashboard.home.todo.ai', { n: store.pendingProposals }),
          reason: t('dashboard.home.todo.aiSub'),
          btn: t('dashboard.home.todo.see'),
          go: () => showTab('pending'),
        }
      if (k === 'checks')
        return {
          key: k,
          title: t('dashboard.home.todo.checks', { n: openChecks.value }),
          reason: store.checks.find((c) => !c.done)!.text,
          btn: t('dashboard.home.todo.see'),
          go: () => showTab('checks'),
        }
      return {
        key: k,
        title: t('dashboard.home.todo.short'),
        reason: t('dashboard.home.todo.shortSub', { amount: fmtMoney(-fig.value.rest) }),
        btn: t('dashboard.home.todo.see'),
        go: () => openBox('rest'),
      }
    }),
  )
  const boxTitle = computed(() =>
    box.value ? t(`dashboard.home.box.${box.value}Title` as MessageKey) : '',
  )
  /** The income lines: expected, received and the difference, with the state; then the other incomes of the month. */
  const inRows = computed(() =>
    h.income.value.rows.map((r) => {
      const item = r.key === 'salary' ? null : store.incomes.find((i) => i.id === r.key)
      const itemId = item ? item.id : null
      const dated = store.incomeReceipts
        .filter((x) => x.ym === ym.value && x.itemId === itemId && x.date)
        .map((x) => x.date!)
        .sort()
        .at(-1)
      const name = r.name ?? t('dashboard.home.salary')
      const whenText =
        item?.cycle === 'yearly' && item.month
          ? t('dashboard.home.yearlyOn', { month: monthShort(item.month), day: r.day })
          : t('dashboard.home.monthlyOn', { day: r.day })
      const state =
        r.received === null
          ? t('dashboard.home.waiting')
          : dated
            ? t('dashboard.home.gotOn', { date: mdShort(dated) })
            : t('dashboard.home.got')
      const m = markOf(
        r.expected,
        r.received === null ? null : { amt: r.received, date: dated, src: 'manual' },
        { name, income: true },
      )
      return { key: r.key, itemId, name, whenText, sub: `${whenText} · ${state}`, mark: m }
    }),
  )
  /** The month's spendings taken off 여유 that no target sends (rc2-11 item 1), each round once. */
  const outRows = computed(() =>
    h.outs.value.map((o) => {
      const of: ActualOf = { kind: 'round', spending: o.spending, round: o.round }
      return {
        key: `${o.spending.id}-${o.round.no}-${o.kind}`,
        name: o.spending.name,
        of,
        amount: o.amount,
        sub: [
          roundSuffix(o.spending, o.round) || t('dashboard.spendOne'),
          mdShort(o.round.date),
        ].join(' · '),
        mark: markFor(of, o.spending.name),
      }
    }),
  )
  /** The subscriptions paid from the pay account that no target sends (spec 019 S-31): off 여유 too. */
  const payOutRows = computed(() =>
    h.payOuts.value.map((o, i) => {
      const s = o.kind === 'sub' ? store.subscriptions.find((x) => x.id === o.id) : undefined
      const of: ActualOf | null = s ? { kind: 'sub', sub: s, ym: ym.value } : null
      return {
        key: `po-${o.kind}-${o.id}-${i}`,
        name: o.name,
        of,
        amount: o.amount,
        sub: t('dashboard.home.payOutSub', { date: mdShort(o.date) }),
        mark: of ? markFor(of, o.name) : undefined,
      }
    }),
  )
  return { todos, boxTitle, inRows, outRows, payOutRows }
}
