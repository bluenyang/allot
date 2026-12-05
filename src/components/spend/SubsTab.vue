<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Category, Plan, PlanChange, Subscription } from '../../data/types'
import type { MessageKey } from '../../i18n'
import { t } from '../../i18n'
import type { ActualOf } from '../../lib/actuals'
import {
  addYm,
  changesIn,
  monthlyKrw,
  monthMoney,
  nextPayment,
  num,
  planAt,
  planOn,
  ymd,
  ymRange,
  type SubActual,
} from '../../lib/calc'
import { downloadCsv, wonCell, type CsvCell } from '../../lib/csv'
import { chargeLabel, fxAmount } from '../../lib/currency'
import { fmtDate, fmtMoney } from '../../lib/display'
import { vEll } from '../../lib/ell'
import { monthShort, shareText, wonText } from '../../lib/format'
import { CATEGORY_IDS, catLabel, cycleLabel, pathLabel, statusLabel } from '../../lib/labels'
import { monthBasis, periodLabel, thisYm, ymOfDay } from '../../lib/month'
import { localToday } from '../../lib/now'
import { pricedSettings, store } from '../../lib/store'
import { monthsAround, trendOf } from '../../lib/trend'
import Button from '../ui/Button.vue'
import Dropdown from '../ui/Dropdown.vue'
import EmptyState from '../ui/EmptyState.vue'
import HelpButton from '../ui/HelpButton.vue'
import Icon from '../ui/Icon.vue'
import IconButton from '../ui/IconButton.vue'
import KvTiles from '../ui/KvTiles.vue'
import { markOf } from '../ui/mark'
import MiniBars from '../ui/MiniBars.vue'
import MonthPicker from '../ui/MonthPicker.vue'
import Pill from '../ui/Pill.vue'
// 구독 tab (spec 010 S-7; spec 022 R-4: the design's table 이름 · 결제 금액 · 월 환산 · 영수증 · 상태 · 실제 금액 넣기). Kept
// from the screen before (R-5): the four summary numbers (월 환산 합계 and next month's, 영수증 미확인, 적용 환율, 연 환산), the
// four views — 목록, 전환 미리보기, 변경 일정 (with 전환 예약 and each change's 고치기), 이체액 계산 (two months' sums, 12
// months of needed transfers, each subscription's share) — the list's filters (상태, 검색, 분류, 결제 경로; its month is the
// page's) and columns (플랜, 분류, 주기, 다음 결제 with the next charge's own plan, 경로 and what pays it, 영수증 확인). The
// design's 영수증 column is the month's actual amount (확인됨 / 차이 / 아직 결제 전); `verified` (금액·VAT 확인함) stays its own.
import RowActions, { type RowAct } from '../ui/RowActions.vue'
import Seg from '../ui/Seg.vue'
import StatTile from '../ui/StatTile.vue'
import Tabs from '../ui/Tabs.vue'
import TextInput from '../ui/TextInput.vue'
import { actualOf } from './useActual'

const props = defineProps<{ ym: string; lines: readonly SubActual[] }>()
const emit = defineEmits<{
  edit: [s: Subscription]
  editChange: [c: PlanChange | null]
  actual: [of: Extract<ActualOf, { kind: 'sub' }>, name: string, when: string]
}>()

const now = localToday()
const today = ymd(now)
const PATH_IDS = ['direct', 'google', 'apple', 'telecom'] as const
/** The category filter: the six and 기타 (`other`, spec 013 S-18). */
const CATS: Category[] = [...new Set<Category>([...CATEGORY_IDS, 'other'])]
const mon = (m: string) => monthShort(Number(m.slice(5, 7)))
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

type View = 'list' | 'preview' | 'changes' | 'calc'
const view = ref<View>('list')
const views = computed(() => [
  {
    id: 'list' as View,
    label: t('subscriptions.tabList'),
    count: store.subscriptions.length || undefined,
  },
  { id: 'preview' as View, label: t('subscriptions.tabPreview') },
  {
    id: 'changes' as View,
    label: t('subscriptions.tabChanges'),
    count: store.planChanges.length || undefined,
  },
  { id: 'calc' as View, label: t('subscriptions.tabCalc') },
])

const firstLine = (s: string) => s.split('\n')[0] ?? ''
const charge = (p: Plan) => chargeLabel(p, num)
const monthly = (p: Plan) => (p.status === 'active' ? monthlyKrw(p, pricedSettings()) : 0)

// ---------- list ----------
/** The next charge by the schedule the calendar and MCP use (no horizon: a first charge any distance away shows). */
const upcoming = (base: Subscription) => nextPayment(base, store.planChanges, now)
const rows = computed(() =>
  store.subscriptions.map((base) => {
    // the plan of the month shown: the changes whose date lies in its period or before it (spec 018 S-3)
    const p = planAt(base, store.planChanges, props.ym, monthBasis.value)
    const pending = store.planChanges.some(
      (c) => c.subId === base.id && (!c.effective || ymOfDay(c.effective) > props.ym),
    )
    // the next charge that will really be made, whatever the row's status is (A-36, A-42); its own plan when it is not
    // what the row shows (review 4 finding 1)
    const next = upcoming(base)
    const at = next ? planOn(base, store.planChanges, ymd(next)) : null
    const nextCharge =
      at && (at.plan !== p.plan || charge(at) !== charge(p) || p.status !== 'active') ? at : null
    // the month's charges and what was really paid for them (spec 020)
    const line = props.lines.find((l) => l.sub.id === base.id)
    const of = line ? { kind: 'sub' as const, sub: base, ym: props.ym } : null
    const mk = of && line ? markOf(line.expected, actualOf(of), { name: p.name }) : null // the month's expected sum is the line's (no second monthActuals)
    return { base, p, monthly: monthly(p), next, nextCharge, pending, line, of, mk }
  }),
)
type Row = (typeof rows.value)[number]
const nextChargeText = (at: Plan) => [firstLine(at.plan), charge(at)].filter(Boolean).join(' · ')
// the month's transfer with its subscription-account one-offs (spec 011 S-5)
const xfer = computed(() => monthMoney(store, props.ym).transfer)
const xferNext = computed(() => monthMoney(store, addYm(props.ym, 1)).transfer)
const spendSubs = (m: string) => monthMoney(store, m).spend.subs
const monthlyTotal = computed(() => xfer.value.monthlySum + xfer.value.yearlyMonthly)
/** the monthly subscription sum, two months back and three ahead (a plan change shows; 2026-12-06) */
const totalTrend = computed(() =>
  trendOf(
    monthsAround(props.ym, 2).map((m) => {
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
const subsName = computed(
  () =>
    store.targets.find((x) => x.kind === 'subscriptions')?.name ?? t('subscriptions.transferName'),
)
const remainderName = computed(() => store.targets.find((x) => x.kind === 'remainder')?.name ?? '')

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
/** 영수증 확인 (`verified`): the price and VAT were checked against a receipt. */
const verifiedPill = (r: Row) =>
  r.p.status !== 'active'
    ? { tone: 'none' as const, text: statusLabel(r.p.status) }
    : r.p.verified
      ? { tone: 'in' as const, text: t('subscriptions.verified') }
      : { tone: 'warn' as const, text: t('subscriptions.unverified') }
/** The month's charge (the design's 영수증 column): what was paid against what was expected, or when it comes. */
const paidCell = (
  r: Row,
): { icon: 'check' | 'alert' | 'receipt' | 'calendar'; color: string; text: string } => {
  const l = r.line
  if (l) {
    if (l.confirmed && l.diff === 0)
      return { icon: 'check', color: 'var(--in-ink)', text: t('spending.d22.subOk') }
    if (l.confirmed)
      return {
        icon: 'alert',
        color: 'var(--warn-ink)',
        text: `${fmtMoney(l.actual ?? 0)} · ${r.mk?.d ?? ''}`,
      }
    const first = [...l.dates].sort()[0] ?? ''
    return first && first <= today
      ? {
          icon: 'alert',
          color: 'var(--warn-ink)',
          text: t('spending.d22.subMissing', { date: md(first) }),
        }
      : {
          icon: 'receipt',
          color: 'var(--ink-3)',
          text: t('spending.d22.subWait', { date: md(first) }),
        }
  }
  return {
    icon: 'calendar',
    color: 'var(--ink-3)',
    text: r.next ? t('spending.d22.subNext', { month: mon(ymOfDay(ymd(r.next))) }) : '—',
  }
}
const chargeText = (r: Row) =>
  r.p.status === 'company' ? t('subscriptions.companyPays') : charge(r.p)
const pathText = (r: Row) =>
  r.p.status === 'company' ? t('subscriptions.company') : pathLabel(r.p.path)
/** The card or the account a subscription is paid with (spec 018 S-8), by name; '' when it does not say. */
const paidWith = (s: Subscription) =>
  (s.cardId
    ? store.cards.find((c) => c.id === s.cardId)?.name
    : s.accountId
      ? store.accounts.find((a) => a.id === s.accountId)?.name
      : '') ?? ''
const subLine = (r: Row) =>
  [
    firstLine(r.p.plan) || '—',
    catLabel(r.p.category),
    cycleLabel(r.p.cycle),
    pathText(r),
    paidWith(r.base),
  ]
    .filter(Boolean)
    .join(' · ')
const openAct = (r: Row) => {
  if (r.of) emit('actual', r.of, r.p.name, r.line ? r.line.dates.map(md).join(', ') : '')
}

// ---------- CSV (spec 013 S-17): the subscriptions the list shows (its filters and month) ----------
function exportCsv() {
  const H = (k: string) => t(`subscriptions.csv.${k}` as MessageKey)
  const out: CsvCell[][] = [
    [
      'name',
      'category',
      'plan',
      'amount',
      'currency',
      'cycle',
      'status',
      'next',
      'monthly',
      'nextPlan',
      'nextAmount',
      'nextCurrency',
    ].map(H),
  ]
  for (const r of shown.value) {
    const p = r.p
    const at = r.nextCharge
    out.push([
      p.name,
      catLabel(p.category),
      p.plan,
      p.amount,
      p.currency,
      cycleLabel(p.cycle),
      statusLabel(p.status),
      r.next ? ymd(r.next) : '',
      wonCell(r.monthly),
      at ? at.plan : '',
      at ? at.amount : '',
      at ? at.currency : '',
    ])
  }
  downloadCsv(`allot-subscriptions-${props.ym}.csv`, out)
}
defineExpose({ exportCsv })

// ---------- preview ----------
const from = ref(thisYm())
const nextDated = computed(
  () =>
    store.planChanges
      .filter((c) => c.effective && ymOfDay(c.effective) > thisYm())
      .map((c) => ymOfDay(c.effective!))
      .sort()[0],
)
const to = ref(nextDated.value ?? addYm(thisYm(), 1))
const cmp = computed(() => {
  const a = monthMoney(store, from.value).transfer
  const b = monthMoney(store, to.value).transfer
  const ids = new Set([...a.items, ...b.items].map((i) => i.sub.id))
  const all = [...ids].map((id) => {
    const x = a.items.find((i) => i.sub.id === id)
    const y = b.items.find((i) => i.sub.id === id)
    return {
      id,
      name: (y ?? x)!.sub.name,
      before: x,
      after: y,
      diff: (y?.monthly ?? 0) - (x?.monthly ?? 0),
    }
  })
  const changed = all.filter(
    (r) => Math.abs(r.diff) >= 1 || r.before?.sub.plan !== r.after?.sub.plan,
  )
  return {
    a,
    b,
    changed,
    rest: all.length - changed.length,
    sa: a.monthlySum + a.yearlyMonthly,
    sb: b.monthlySum + b.yearlyMonthly,
  }
})
const planAmt = (i?: { sub: Subscription; monthly: number }) =>
  i ? `${firstLine(i.sub.plan) || '—'} · ${fmtMoney(i.monthly)}` : '—'
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtMoney(Math.abs(n))}`
const toneOf = (n: number) => (n > 0 ? 'var(--out-ink)' : n < 0 ? 'var(--in-ink)' : undefined)
const previewNote = computed(() => {
  const { a, b } = cmp.value
  const d = b.transfer - a.transfer
  const range = `${fmtMoney(a.transfer)} → ${fmtMoney(b.transfer)}`
  if (d === 0) return t('subscriptions.noteSame', { amount: fmtMoney(a.transfer) })
  const keys = remainderName.value
    ? d > 0
      ? 'noteUpTo'
      : 'noteDownTo'
    : d > 0
      ? 'noteUp'
      : 'noteDown'
  return t(`subscriptions.${keys}` as MessageKey, { range, rem: remainderName.value })
})

// ---------- changes ----------
function describe(c: PlanChange) {
  const base = store.subscriptions.find((s) => s.id === c.subId)
  const parts: string[] = []
  if (c.to.plan) parts.push(firstLine(c.to.plan))
  const code = c.to.currency ?? base?.currency
  if (c.to.amount != null)
    parts.push(code && code !== 'KRW' ? fxAmount(code, c.to.amount) : wonText(c.to.amount))
  if (c.to.cycle) parts.push(cycleLabel(c.to.cycle))
  if (c.to.status) parts.push(statusLabel(c.to.status))
  return parts.join(' · ')
}
const changeRows = computed(() =>
  [...store.planChanges]
    .sort((a, b) => ((a.effective ?? '9999') < (b.effective ?? '9999') ? -1 : 1))
    .map((c) => {
      const base = store.subscriptions.find((s) => s.id === c.subId)
      let effect: number | null = null
      let title = base?.name ?? c.subId
      if (base && c.effective) {
        const m = ymOfDay(c.effective)
        const others = store.planChanges.filter((x) => x.id !== c.id)
        const before = planAt(base, others, m, monthBasis.value)
        const after = planAt(base, store.planChanges, m, monthBasis.value)
        effect = monthly(after) - monthly(before)
        if (firstLine(before.plan) !== firstLine(after.plan))
          title = `${base.name} · ${firstLine(before.plan) || '—'} → ${firstLine(after.plan) || '—'}`
      }
      return {
        c,
        title,
        name: base?.name ?? c.subId,
        detail: [describe(c), c.note].filter(Boolean).join(' · '),
        effect,
      }
    }),
)

// ---------- calc: two months, 12 months of needed transfers and each subscription's share ----------
const calcs = computed(() =>
  [props.ym, addYm(props.ym, 1)].map((m, i) => {
    const x = i === 0 ? xfer.value : xferNext.value
    return {
      m,
      title: `${t('subscriptions.ymTitle', { y: m.slice(0, 4), m: Number(m.slice(5, 7)) })}${changesIn(store.planChanges, m, monthBasis.value).length ? ` ${t('subscriptions.withChange')}` : ''}`,
      lines: [
        { k: t('subscriptions.monthlyTotal'), v: fmtMoney(x.monthlySum + x.yearlyMonthly) },
        {
          k: otherForeign.value
            ? t('currency.fxBufferEach')
            : t('subscriptions.fxBuffer', { pct: store.settings.fxBuffer }),
          v: `+${fmtMoney(x.buffer)}`,
        },
        ...(spendSubs(m) > 0
          ? [{ k: t('subscriptions.spendLine'), v: `+${fmtMoney(spendSubs(m))}` }]
          : []),
        { k: t('subscriptions.neededTransfer'), v: fmtMoney(x.needed) },
        {
          k: t('subscriptions.roundTo', {
            unit: fmtMoney(store.settings.subRound),
            name: subsName.value,
          }),
          v: fmtMoney(x.transfer),
        },
      ],
    }
  }),
)
const chartFrom = ref(thisYm())
const pick = ref(thisYm())
const series = computed(() =>
  ymRange(chartFrom.value, 12).map((m) => {
    const v = monthMoney(store, m).transfer.needed
    const changed = changesIn(store.planChanges, m, monthBasis.value).length > 0
    return {
      label: m.slice(2).replace('-', '.'),
      value: v,
      current: m === pick.value,
      tip: `${m.slice(0, 4)}.${m.slice(5, 7)} ${fmtMoney(v)}${changed ? ` · ${t('transferChart.changed')}` : ''}`,
    }
  }),
)
const shares = computed(() => {
  const x = monthMoney(store, pick.value).transfer
  const total = x.monthlySum + x.yearlyMonthly
  return x.items.map((i) => ({
    id: i.sub.id,
    name: i.sub.name,
    plan: i.sub.plan,
    monthly: i.monthly,
    pct: shareText(i.monthly, total),
  }))
})
/** a row's icon actions (rule 6): 실제 금액 (receipt) when the month has a charge, 고치기 (pencil) */
const acts = (r: (typeof shown.value)[number]): (RowAct | null)[] => [
  r.of
    ? {
        icon: 'receipt',
        label: `${r.p.name} ${r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')}`,
        tip: r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write'),
        kind: r.mk?.cls === 'ok' ? undefined : 'pri',
        onClick: () => openAct(r),
      }
    : null,
  {
    icon: 'pencil',
    label: t('common.editLabel', { name: r.p.name }),
    tip: t('kit.edit'),
    onClick: () => emit('edit', r.base),
  },
]
</script>

<template>
  <div
    class="spbody flex min-w-0 flex-col"
    data-testid="spend-subs"
  >
    <section
      class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 px-5 pt-4 pb-1 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      :aria-label="t('subscriptions.summaryLabel')"
    >
      <StatTile
        tone="spend"
        :label="t('subscriptions.monthlyTotal')"
        :value="fmtMoney(monthlyTotal)"
        :sub="`${t('subscriptions.activeN', { n: active.length })} · ${mon(addYm(ym, 1))} ${fmtMoney(nextTotal)}`"
        :trend="totalTrend"
      />
      <StatTile
        tone="spend"
        :label="t('subscriptions.unverifiedCount')"
        :value="t('subscriptions.nItems', { n: unverified.length })"
        :warn="unverified.length ? t('subscriptions.needCheck') : undefined"
        :sub="
          unverified[0]
            ? firstLine(unverified[0].p.name) +
              (unverified.length > 1
                ? ` ${t('subscriptions.andMore', { n: unverified.length - 1 })}`
                : '')
            : ''
        "
      />
      <StatTile
        tone="spend"
        :label="t('subscriptions.appliedFx')"
        :value="`₩${num(store.settings.fxRate)}`"
        :sub="`${t('subscriptions.buffer', { pct: store.settings.fxBuffer })} · ${t('subscriptions.usdN', { n: usdCount })}`"
      />
      <StatTile
        tone="spend"
        :label="t('subscriptions.yearlyTotal')"
        :value="fmtMoney(monthlyTotal * 12)"
        :sub="`× 12 · ${t('subscriptions.yearlyN', { n: yearlyCount })}`"
      />
    </section>

    <!-- rule 4: switching what is shown is tabs (the smaller row under the page's tabs); narrowing a list is Seg -->
    <Tabs
      v-model="view"
      :items="views"
      :label="t('spending.d22.viewsLabel')"
      sub
    >
      <Button
        v-if="view === 'changes'"
        sm
        icon="plus"
        @click="emit('editChange', null)"
        >{{ t('subscriptions.addChange') }}</Button
      >
    </Tabs>

    <!-- 목록 -->
    <template v-if="view === 'list'">
      <div
        class="ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      >
        <Seg
          v-model="status"
          :items="statusOpts"
          :label="t('subscriptions.byStatus')"
        />
        <span class="spsearch inline-flex items-center gap-1.5 text-ink-3 max-[760px]:w-full"
          ><Icon
            name="search"
            :size="16" /><TextInput
            v-model="q"
            type="search"
            :aria-label="t('subscriptions.searchLabel')"
            :placeholder="t('subscriptions.searchPh')"
        /></span>
        <Dropdown
          v-model="cat"
          :options="catOpts"
          :title="t('subscriptions.category')"
        />
        <Dropdown
          v-model="path"
          :options="pathOpts"
          :title="t('subscriptions.path')"
        />
        <span style="flex-grow: 1" />
        <span class="text-12 text-ink-3 tabular-nums"
          >{{ periodLabel(ym) || ym.replace('-', '. ') }} ·
          {{ t('subscriptions.count', { n: shown.length }) }}</span
        >
      </div>
      <div
        v-if="shown.length"
        class="relative overflow-x-auto max-[760px]:hidden!"
      >
        <table class="tbl sptbl w-full border-collapse text-14">
          <thead>
            <tr>
              <th
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                scope="col"
              >
                {{ t('subscriptions.colService') }}
              </th>
              <th
                scope="col"
                class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.colCharge') }}
              </th>
              <th
                scope="col"
                class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.colMonthly') }}
              </th>
              <th
                scope="col"
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.colNext') }}
              </th>
              <th
                scope="col"
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('spending.d22.colState') }}
              </th>
              <th
                scope="col"
                class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                <span
                  class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
                  >{{ t('common.edit') }}</span
                >
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in shown"
              :key="r.base.id"
              :class="{ off: r.p.status === 'cancelled' }"
              :data-sub="r.base.id"
            >
              <td
                class="nmc w-full max-w-0 border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
              >
                <b
                  v-ell
                  class="block max-w-full min-w-0 overflow-hidden font-semibold text-ellipsis whitespace-nowrap"
                  >{{ r.p.name }}</b
                ><small
                  v-ell
                  class="block max-w-full min-w-0 overflow-hidden text-12 font-normal text-ellipsis whitespace-nowrap text-ink-3"
                  >{{ subLine(r)
                  }}<template v-if="r.pending">
                    · {{ t('subscriptions.pendingChange') }}</template
                  ></small
                >
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                style="white-space: nowrap; color: var(--ink-2)"
              >
                {{ chargeText(r) }}
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                style="white-space: nowrap; font-weight: 600; color: var(--out-ink)"
              >
                {{ r.p.status === 'active' ? fmtMoney(r.monthly) : '—' }}
              </td>
              <td
                class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
              >
                {{ r.next ? fmtDate(r.next) : '—'
                }}<small
                  v-if="r.nextCharge"
                  class="block text-12 font-normal text-ink-3"
                  data-testid="sub-next-charge"
                  >{{ nextChargeText(r.nextCharge) }}</small
                >
              </td>
              <td
                class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
              >
                <span class="flex flex-col items-start gap-1"
                  ><Pill :tone="verifiedPill(r).tone">{{ verifiedPill(r).text }}</Pill>
                  <span
                    class="hrow flex flex-wrap items-center gap-2.5"
                    style="gap: 6px; flex-wrap: nowrap"
                    :style="{ color: paidCell(r).color }"
                    ><Icon
                      :name="paidCell(r).icon"
                      :size="15"
                    /><span
                      class="tabular-nums"
                      style="font-size: 13px"
                      >{{ paidCell(r).text }}</span
                    ></span
                  ></span
                >
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
              >
                <RowActions
                  :slots="2"
                  :items="acts(r)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="shown.length"
        class="hidden flex-col gap-2.5 px-4 py-3 max-[760px]:flex!"
      >
        <div
          class="flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3"
          v-for="r in shown"
          :key="r.base.id"
          :class="[{ 'off opacity-65': r.p.status === 'cancelled' }]"
          :data-sub="r.base.id"
        >
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span class="spcn flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
              ><b
                class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold text-ellipsis whitespace-nowrap"
                v-ell
                >{{ r.p.name }}</b
              ><small
                v-ell
                class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
                >{{ r.next ? fmtDate(r.next) : '—' }} · {{ chargeText(r) }} ·
                {{ subLine(r) }}</small
              ></span
            >
            <span class="spamt flex flex-col items-end gap-0.5"
              ><b
                class="text-15 font-bold whitespace-nowrap text-spend-ink tabular-nums"
                style="color: var(--out-ink)"
                >{{ r.p.status === 'active' ? fmtMoney(r.monthly) : '—' }}</b
              ><small class="text-11 text-ink-3">{{ t('subscriptions.colMonthly') }}</small></span
            >
          </div>
          <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span
              class="hrow flex flex-wrap items-center gap-2.5"
              style="gap: 6px"
              :style="{ color: paidCell(r).color }"
              ><Icon
                :name="paidCell(r).icon"
                :size="15"
              /><span style="font-size: 13px">{{ paidCell(r).text }}</span></span
            >
            <span
              class="hrow flex flex-wrap items-center gap-2.5"
              style="gap: 6px; flex-wrap: nowrap"
              ><Pill :tone="verifiedPill(r).tone">{{ verifiedPill(r).text }}</Pill>
              <RowActions
                :slots="2"
                :items="acts(r)"
            /></span>
          </div>
        </div>
      </div>
      <EmptyState
        v-if="!shown.length"
        :title="t('subscriptions.emptyTitle')"
        :hint="t('subscriptions.emptyHint')"
      />
    </template>

    <!-- 전환 미리보기 -->
    <template v-else-if="view === 'preview'">
      <div
        class="ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      >
        <span class="text-12 text-ink-3">{{ t('subscriptions.compareMonth') }}</span
        ><MonthPicker
          v-model="from"
          :now="thisYm()"
          sm
          :group="t('subscriptions.compareMonth')"
        />
        <Icon
          name="next"
          :size="16"
        />
        <span class="text-12 text-ink-3">{{ t('subscriptions.afterMonth') }}</span
        ><MonthPicker
          v-model="to"
          :now="thisYm()"
          sm
          :group="t('subscriptions.afterMonth')"
        />
      </div>
      <div class="relative overflow-x-auto">
        <table class="tbl sptbl w-full border-collapse text-14">
          <thead>
            <tr>
              <th
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                scope="col"
              >
                {{ t('subscriptions.colService') }}
              </th>
              <th
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                scope="col"
              >
                {{ from.replace('-', '.') }}
              </th>
              <th
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                scope="col"
              >
                {{ to.replace('-', '.') }}
              </th>
              <th
                scope="col"
                class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.monthlyDiff') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in cmp.changed"
              :key="r.id"
            >
              <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
                <b>{{ r.name }}</b>
              </td>
              <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
                {{ planAmt(r.before) }}
              </td>
              <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
                {{ planAmt(r.after) }}
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5"
                :style="{ color: toneOf(r.diff) }"
              >
                {{ signed(r.diff) }}
              </td>
            </tr>
            <tr v-if="cmp.rest > 0 || !cmp.changed.length">
              <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
                {{
                  cmp.changed.length
                    ? t('subscriptions.restN', { n: cmp.rest })
                    : t('subscriptions.sameAsPrev')
                }}
              </td>
              <td
                class="border-b border-b-pale px-3.5 py-2.5 align-middle text-12 text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.noChange') }}
              </td>
              <td
                class="border-b border-b-pale px-3.5 py-2.5 align-middle text-12 text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.noChange') }}
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle text-12 text-ink-3 tabular-nums first:pl-5 last:pr-5"
              >
                {{ fmtMoney(0) }}
              </td>
            </tr>
            <tr style="font-weight: 700">
              <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
                {{ t('subscriptions.sum') }}
              </td>
              <td
                class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums first:pl-5 last:pr-5"
              >
                {{ fmtMoney(cmp.sa) }}
              </td>
              <td
                class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums first:pl-5 last:pr-5"
              >
                {{ fmtMoney(cmp.sb) }}
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5"
                :style="{ color: toneOf(cmp.sb - cmp.sa) }"
              >
                {{ signed(Math.round(cmp.sb) - Math.round(cmp.sa)) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p
        class="spfoot m-0 border-t border-t-line bg-soft px-5 py-3 text-12 text-ink-3 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      >
        {{ previewNote }}
      </p>
    </template>

    <!-- 변경 일정 -->
    <template v-else-if="view === 'changes'">
      <div
        v-for="r in changeRows"
        :key="r.c.id"
        class="lgr flex w-full items-center gap-3 border-0 border-t border-t-line bg-transparent px-5 py-2.5 text-left text-ink max-[760px]:pr-3.5 max-[760px]:pl-3.5"
        :data-change="r.c.id"
      >
        <span
          class="min-w-9 flex-none text-13 text-ink-3 tabular-nums"
          style="min-width: 84px"
          >{{ r.c.effective ? fmtDate(r.c.effective) : t('subscriptions.noDate') }}</span
        >
        <span class="lgn flex min-w-0 flex-1 flex-col gap-0.5"
          ><b class="text-14 font-semibold">{{ r.title }}</b
          ><small class="text-12 text-ink-3">{{
            r.c.effective
              ? r.detail
              : [r.detail, t('subscriptions.undatedHint')].filter(Boolean).join(' · ')
          }}</small></span
        >
        <b
          v-if="r.effect !== null && Math.round(r.effect) !== 0"
          class="text-right text-14 font-semibold whitespace-nowrap tabular-nums"
          :style="{ color: toneOf(r.effect) }"
          >{{ signed(Math.round(r.effect)) }}</b
        >
        <Pill
          v-else-if="!r.c.effective"
          tone="none"
          >{{ t('subscriptions.notApplied') }}</Pill
        >
        <IconButton
          icon="pencil"
          sm
          :label="t('subscriptions.editChangeLabel', { name: r.name })"
          @click="emit('editChange', r.c)"
        />
      </div>
      <EmptyState
        v-if="!changeRows.length"
        :title="t('subscriptions.noChanges')"
        :hint="t('subscriptions.noChangesHint')"
      />
    </template>

    <!-- 이체액 계산 -->
    <template v-else>
      <div
        class="grid grid-cols-[repeat(auto-fit,_minmax(260px,_1fr))] gap-3 px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      >
        <div
          v-for="(c, i) in calcs"
          :key="c.m"
          class="spk flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
        >
          <div class="sch flex flex-wrap items-baseline justify-between gap-2">
            <h3 class="m-0 text-14 font-bold">
              {{ c.title
              }}<HelpButton
                v-if="i === 0"
                :text="t('subscriptions.calcFoot')"
              />
            </h3>
          </div>
          <KvTiles :items="c.lines.map((l) => ({ k: l.k, v: l.v }))" />
        </div>
      </div>
      <div
        class="ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      >
        <b style="font-size: 14px">{{ t('subscriptions.needed12') }}</b>
        <span style="flex-grow: 1" />
        <span class="text-12 text-ink-3">{{ t('subscriptions.startMonth') }}</span
        ><MonthPicker
          v-model="chartFrom"
          :now="thisYm()"
          sm
          :group="t('subscriptions.startMonth')"
        />
        <span class="text-12 text-ink-3">{{ t('spending.d22.shareMonth') }}</span
        ><MonthPicker
          v-model="pick"
          :now="thisYm()"
          sm
          :group="t('spending.d22.shareMonth')"
        />
      </div>
      <div style="padding: 12px 20px">
        <MiniBars
          :bars="series"
          :label="t('transferChart.ariaLabel')"
          width="100%"
          current="var(--out)"
        />
      </div>
      <div class="relative overflow-x-auto">
        <table class="tbl sptbl w-full border-collapse text-14">
          <caption
            class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
          >
            {{ t('subscriptions.shareTitle', { ym: pick.replace('-', '.') }) }}
          </caption>
          <thead>
            <tr>
              <th
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                scope="col"
              >
                {{ t('subscriptions.colService') }}
              </th>
              <th
                class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                scope="col"
              >
                {{ t('subscriptions.colPlan') }}
              </th>
              <th
                scope="col"
                class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.colMonthly') }}
              </th>
              <th
                scope="col"
                class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              >
                {{ t('subscriptions.colShare') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="i in shares"
              :key="i.id"
            >
              <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
                {{ i.name }}
              </td>
              <td
                class="border-b border-b-pale px-3.5 py-2.5 align-middle text-12 text-ink-3 first:pl-5 last:pr-5"
              >
                {{ i.plan }}
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5"
              >
                {{ fmtMoney(i.monthly) }}
              </td>
              <td
                class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle text-12 text-ink-3 tabular-nums first:pl-5 last:pr-5"
              >
                {{ i.pct }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
