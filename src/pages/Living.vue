<script setup lang="ts">
// 생활 (spec 013 S-1, S-2, S-4, S-15; spec 022 R-4: no board of its own — the 저축 / 투자 boards' layout, BudgetView). The
// living items; their sum in a month (`livingAt`: an item counts from its `from` month, a phase amount replaces its
// monthly amount) is the value of the pay split's living target. Tiles: the month's living costs (next month's under
// it), the number of items, the buffer of the account the living target is linked to, the next transfer. The strip as
// on the screen before: the target's value, the linked account with its buffer, the transfer day, the split (항목별 금액).
// The list: each item's monthly amount, pay method, share of the month and next month's amount; the total line says what
// the living target sends and what leaves from each outgo card of another account. The aside shows the chosen item's
// amount over six months from the month shown. Second tab: 월별 기록. Month: the one shown (view.ym).
import { computed, ref, watch } from 'vue'

import { bandOf } from '../components/budget/band'
import BudgetView, {
  type ViewCell,
  type ViewDetail,
  type ViewRow,
  type ViewTile,
  type StatusTone,
} from '../components/budget/BudgetView.vue'
import HistoryTable from '../components/budget/HistoryTable.vue'
import LivingItemEditor from '../components/budget/LivingItemEditor.vue'
import type { LivingItem } from '../data/types'
import { t } from '../i18n'
import { accountLine, baseAmount, monthPlans, shareOf } from '../lib/budget-page'
import { livingCsvRows } from '../lib/budget-view'
import {
  addYm,
  bufferGauge,
  livingAt,
  livingSplitAt,
  nextTransferYm,
  phaseAt,
  phaseNumbers,
  ymd,
} from '../lib/calc'
import { downloadCsv } from '../lib/csv'
import { fmtDate, fmtMoney } from '../lib/display'
import { manLegend, monthLong, monthShort } from '../lib/format'
import { offDays } from '../lib/holidays-lazy'
import { monthDatesOf, thisYm } from '../lib/month'
import { localToday } from '../lib/now'
import { store } from '../lib/store'
import { monthsAround, trendOf } from '../lib/trend'
import { view } from '../lib/view'

const v = (key: string, vars?: Record<string, string | number>) =>
  t(`budget.v.${key}` as Parameters<typeof t>[0], vars)
const m = (key: string, vars?: Record<string, string | number>) =>
  t(`budget.living.${key}` as Parameters<typeof t>[0], vars)
const nowYm = thisYm()
const todayStr = ymd(localToday())
const ym = computed({
  get: () => view.ym,
  set: (x: string) => {
    if (x) view.ym = x
  },
})
const monthName = computed(() => monthLong(Number(ym.value.slice(5, 7))))
const nextName = computed(() => monthLong(Number(addYm(ym.value, 1).slice(5, 7))))
const off = computed(
  () =>
    offDays(store.holidaySets, `${addYm(nowYm, -1)}-01`, `${addYm(nowYm, 3)}-01`) ??
    new Set<string>(),
)
const lv = computed(() => livingAt(store.livingItems, store.phases, ym.value))
const lvNext = computed(() => livingAt(store.livingItems, store.phases, addYm(ym.value, 1)))
const phase = computed(() => phaseAt(store.phases, ym.value))
const numbers = computed(() => phaseNumbers(store.phases))
const target = computed(() => store.targets.find((x) => x.kind === 'living') ?? null)
const linked = computed(() =>
  target.value?.accountId
    ? (store.accounts.find((a) => a.id === target.value!.accountId) ?? null)
    : null,
)
const nextYm = computed(() =>
  nextTransferYm(todayStr, store.settings, store.off ?? off.value, store.cards),
)
const nextDate = computed(() => monthDatesOf(nextYm.value).transfer.date)
const band = (x: string) => bandOf(store.phases, x)

const cells = computed<ViewCell[]>(() => {
  const a = linked.value
  return [
    {
      label: t('budget.fromPay', { name: target.value?.name ?? m('cat') }),
      value: fmtMoney(lv.value.sum),
      big: true,
      sub: m('srcSub', { day: store.settings.transferDay }),
    },
    {
      label: t('budget.account'),
      value: a ? a.name : t('budget.notLinked'),
      sub: a
        ? [accountLine(a), t('budget.bufferOf', { amount: fmtMoney(a.buffer ?? 0) })]
            .filter(Boolean)
            .join(' · ')
        : t('budget.linkHint'),
    },
    {
      label: t('budget.day'),
      value: t('budget.dayValue', { day: store.settings.transferDay }),
      sub: t('budget.nextTransfer', { date: fmtDate(nextDate.value) }),
    },
  ]
})

const tiles = computed<ViewTile[]>(() => {
  const a = linked.value
  const g = a ? bufferGauge(a, store, todayStr) : null
  const next = livingAt(store.livingItems, store.phases, nextYm.value).sum
  return [
    // the living sum is a plan: two months back and three ahead, so a phase or a new item shows (2026-12-06)
    {
      k: 'month',
      tone: 'out',
      label: v('tileLiving', { month: monthName.value }),
      value: fmtMoney(lv.value.sum),
      sub: m('kpiSumSub', { amount: fmtMoney(lvNext.value.sum) }),
      trend: trendOf(
        monthsAround(ym.value, 2).map((x) => ({
          ym: x,
          v: livingAt(store.livingItems, store.phases, x).sum,
        })),
        nowYm,
        `(${t('mf.expected')})`,
      ),
    },
    {
      k: 'count',
      tone: 'bal',
      label: m('kpiCount'),
      value: m('kpiCountValue', { n: store.livingItems.length }),
      sub: m('kpiCountSub', {
        n: store.livingItems.filter((x) => Object.keys(x.amounts ?? {}).length).length,
      }),
    },
    g
      ? {
          k: 'buffer',
          tone: 'bal',
          label: m('kpiBuffer'),
          value: fmtMoney(g.buffer),
          sub: m('kpiBufferSub', { used: fmtMoney(g.used), left: fmtMoney(g.left) }),
          warn: g.left < 0 ? v('bufferShort') : undefined,
        }
      : {
          k: 'buffer',
          tone: 'bal',
          label: m('kpiBuffer'),
          value: t('budget.notLinked'),
          sub: m('kpiBufferNone'),
        },
    {
      k: 'next',
      tone: 'out',
      label: v('tileNext'),
      value: fmtDate(nextDate.value),
      sub: v('nextSub', { amount: fmtMoney(next) }),
    },
  ]
})

const nextAmount = (id: string) => lvNext.value.rows.find((r) => r.item.id === id)?.amount ?? 0
const rows = computed<ViewRow[]>(() =>
  lv.value.rows.map(({ item, amount }) => {
    const base = baseAmount(item, phase.value)
    const share = shareOf(amount, lv.value.sum)
    return {
      id: item.id,
      name: item.name,
      sub: item.note || undefined,
      tags: [
        item.kind,
        ...(item.from && item.from > ym.value ? [t('budget.fromMonth', { ym: item.from })] : []),
      ].filter(Boolean),
      amount: fmtMoney(base.amount),
      amountSub:
        base.phased && phase.value
          ? t('budget.phaseAmount', { n: numbers.value[phase.value.id] ?? 0 })
          : t('budget.monthly'),
      acct: item.payMethod || '—',
      goal: {
        text: m('share', { pct: Math.round(share) }),
        w: share,
        label: v('thisMonthIs', { amount: fmtMoney(amount) }),
      },
      end: fmtMoney(nextAmount(item.id)),
    }
  }),
)
const status = computed(() => {
  const x = target.value
  const sp = livingSplitAt(store, ym.value)
  const cards = sp.cards.map((c) =>
    t('budget.status.livingCard', { amount: fmtMoney(c.amount), card: c.name }),
  )
  if (!x)
    return {
      msg: [t('budget.status.livingNoTarget'), ...cards].join(' · '),
      tone: 'warn' as StatusTone,
    }
  return {
    msg: [
      t('budget.status.livingBy', { amount: fmtMoney(sp.byTarget), name: x.name }),
      ...cards,
    ].join(' · '),
    tone: 'muted' as StatusTone,
  }
})

const selected = ref<string | null>(null)
watch(
  rows,
  (r) => {
    if (!r.some((x) => x.id === selected.value)) selected.value = r[0]?.id ?? null
  },
  { immediate: true },
)
const detail = computed<ViewDetail | null>(() => {
  const item = store.livingItems.find((x) => x.id === selected.value)
  if (!item) return null
  const months = Array.from({ length: 6 }, (_, i) => addYm(ym.value, i))
  const amounts = months.map((x) => livingAt([item], store.phases, x).sum)
  const base = baseAmount(item, phase.value)
  const amount = amounts[0] ?? 0
  return {
    kicker: v('livingKicker'),
    name: item.name,
    line: [item.kind, item.payMethod].filter(Boolean).join(' · '),
    bars: months.map((x, i) => ({
      label: monthShort(Number(x.slice(5, 7))),
      value: amounts[i]!,
      current: i === 0,
      projected: i > 0,
      top: manLegend(amounts[i]!),
      tip: `${v('ym', { year: Number(x.slice(0, 4)), month: monthLong(Number(x.slice(5, 7))) })} · ${fmtMoney(amounts[i]!)}`,
    })),
    chartLabel: v('livingChart', { name: item.name }),
    legend: { solid: v('legThisMonth', { month: monthName.value }), projected: v('legAhead') },
    rows: [
      { k: t('budget.editor.amountLiving'), v: fmtMoney(base.amount) },
      {
        k: t('budget.editor.from'),
        v: item.from
          ? t('budget.editor.fromKept', { ym: item.from })
          : t('budget.editor.fromStart'),
      },
      {
        k: t('budget.editor.phases'),
        v: v('phaseCount', { n: Object.keys(item.amounts ?? {}).length }),
      },
      { k: v('rowShare'), v: m('share', { pct: Math.round(shareOf(amount, lv.value.sum)) }) },
      { k: v('rowMonth', { month: monthName.value }), v: fmtMoney(amount), strong: true },
    ],
    editLabel: v('editName', { name: item.name }),
  }
})

function exportCsv() {
  const H = (k: string) => v(`csv.${k}`)
  const head = {
    name: H('name'),
    kind: H('kind'),
    method: H('method'),
    amount: H('amount'),
    month: H('month'),
    from: H('from'),
    note: H('note'),
  }
  downloadCsv(`allot-living-${ym.value}.csv`, livingCsvRows(head, lv.value.rows))
}

/** The editor: undefined = closed, null = a new item. */
const editing = ref<LivingItem | null | undefined>(undefined)
const openEdit = (id: string) => {
  editing.value = store.livingItems.find((x) => x.id === id) ?? undefined
}

const tab = ref('list')
const tabs = computed(() => [
  { id: 'list', label: m('tabList'), count: rows.value.length },
  { id: 'history', label: t('budget.tabHistory') },
])
const plans = computed(() => monthPlans(store, 'living', ym.value))
</script>

<template>
  <BudgetView
    v-model:ym="ym"
    v-model:tab="tab"
    v-model:selected="selected"
    data-testid="budget-living"
    :title="m('title')"
    :desc="v('descLiving', { n: store.livingItems.length, day: store.settings.transferDay })"
    :add-label="m('addLabel')"
    :csv-label="v('csvLabel', { month: monthName })"
    :now="nowYm"
    :band="band"
    :tiles="tiles"
    :cells="cells"
    :split-label="t('budget.split')"
    :tabs="tabs"
    :list-title="m('listTitle')"
    :list-hint="v('pickHintLiving')"
    :sum-line="t('budget.sumItems', { n: rows.length, amount: fmtMoney(lv.sum) })"
    :cols="{
      name: m('colName'),
      amount: t('budget.colAmount'),
      acct: v('colMethod'),
      goal: m('colProg'),
      end: v('colNext', { month: nextName }),
    }"
    :rows="rows"
    :end-label="v('colNext', { month: nextName })"
    :total="{ amount: fmtMoney(lv.sum), msg: status.msg, tone: status.tone }"
    :note="m('note')"
    :empty="t('budget.empty', { add: m('addLabel') })"
    :detail="detail"
    @add="editing = null"
    @edit="openEdit"
    @csv="exportCsv"
  >
    <template #split>
      <b
        class="flex flex-wrap items-center gap-1.5 text-15 font-bold wrap-anywhere"
        style="font-size: 15px"
        >{{ t('budget.itemsTotal') }}</b
      >
      <span class="text-12 text-ink-3">{{ m('splitHint') }}</span>
    </template>
    <template #tab>
      <HistoryTable
        :title="t('budget.history.titleLiving')"
        :rows="plans"
        :now="nowYm"
        :cols="[
          t('budget.history.colMonth'),
          t('budget.history.colBudget'),
          t('budget.history.colSpent'),
          t('budget.history.colDiff'),
        ]"
        :note="target ? '' : t('budget.history.noTarget', { cat: m('cat') })"
      />
    </template>
    <LivingItemEditor
      v-if="editing !== undefined"
      :initial="editing"
      @close="editing = undefined"
    />
  </BudgetView>
</template>
