<script setup lang="ts">
import { computed, ref } from 'vue'

import type { PayBy, Spending } from '../../data/types'
import { t } from '../../i18n'
import type { ActualOf } from '../../lib/actuals'
import { spendState, spendingIn, ymd } from '../../lib/calc'
import { downloadCsv } from '../../lib/csv'
import { fmtDate, fmtMoney } from '../../lib/display'
import { vEll } from '../../lib/ell'
import { monthShort } from '../../lib/format'
import { monthBasis, roundYmOf, ymOfDay } from '../../lib/month'
import { localToday } from '../../lib/now'
import { spendingCsvRows } from '../../lib/spending-csv'
import { store } from '../../lib/store'
import Dropdown from '../ui/Dropdown.vue'
import EmptyState from '../ui/EmptyState.vue'
import HelpButton from '../ui/HelpButton.vue'
import Mark from '../ui/Mark.vue'
import PanelRow from '../ui/PanelRow.vue'
import Pill from '../ui/Pill.vue'
import RatioBar from '../ui/RatioBar.vue'
// 일반 tab (spec 011 S-6, S-7; spec 022 R-4: the design's table 날짜 · 이름 · 예상 · 실제 · 상태 · 실제 금액 넣기): the lump-sum
// spendings. Kept from the screen before (R-5): the filters (상태 · 결제 수단 · 분류), every column (분류, 결제일, the foreign
// amount, the month that counts it and where it is taken from, the four states) and the three summary cards (this
// month by where it is taken from, the ones to come by month, by payment method). The design shows the month: a 이 달 /
// 전체 choice keeps the whole list one click away. Everything is worked out from the store through calc.ts (`spendState`,
// `spendingIn`, `roundYmOf`); a row's actual amount is the round's (`markFor`).
import RowActions, { type RowAct } from '../ui/RowActions.vue'
import Seg from '../ui/Seg.vue'
import { mark, NONE } from '../ui/tone'
import { markFor } from './useActual'

const props = defineProps<{ ym: string }>()
const emit = defineEmits<{
  edit: [s: Spending]
  actual: [of: Extract<ActualOf, { kind: 'round' }>, name: string, when: string]
}>()

const nowYmd = ymd(localToday())
const OFF = new Set<string>() // `spendState` reads the holiday set only when a spending has no live round; a lump always has one

const general = computed(() => store.spendings.filter((s) => s.how === 'lump'))
const round = (s: Spending) => s.rounds.find((r) => r.state !== 'merged') ?? s.rounds[0]
const krw = (s: Spending) =>
  s.rounds.filter((r) => r.state !== 'merged').reduce((a, r) => a + r.amount, 0)
const mon = (m: string) => monthShort(Number(m.slice(5, 7)))
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
// a foreign amount by its own code (spec 013 S-23): "USD 12.50"
const orig = (s: Spending) => (s.currency !== 'KRW' ? `${s.currency} ${s.amount.toFixed(2)}` : '')
const payName = (p: PayBy) => t(`spending.gen.pay.${p}` as 'spending.gen.pay.card')
/** A card lump sum names its card when it has one (spec 013 S-13). */
const cardLump = (s: Spending) => {
  const c = s.cardId ? store.cards.find((x) => x.id === s.cardId) : undefined
  return c
    ? t('spending.gen.cardLumpNamed', { card: c.name + (c.last4 ? ` ${c.last4}` : '') })
    : t('spending.gen.pay.cardLump')
}

const rows = computed(() =>
  general.value
    .map((s) => {
      const r = round(s)
      const st = spendState(
        s,
        nowYmd,
        store.settings,
        OFF,
        s.cardId ? store.cards.find((c) => c.id === s.cardId) : null,
      )
      // a cancelled spending keeps only its paid rounds in the month sums (S-5): a left round of it counts nowhere
      const counted = !!r && !(s.cancelled && r.state === 'left')
      // the month that counts the round (spec 018 S-5): a card bill is paid with the pay before it
      const rym = r ? roundYmOf(s, r) : ''
      const paidIn =
        counted && rym !== ymOfDay(r!.date) ? t('spending.paidIn', { month: mon(rym) }) : ''
      const where = !counted
        ? t('spending.gen.where.none')
        : s.payBy === 'card'
          ? paidIn
            ? t('spending.gen.where.cardPaidIn', { date: md(r!.date), paidIn })
            : t('spending.gen.where.card', { date: md(r!.date) })
          : s.payBy === 'subs'
            ? t('spending.gen.where.subs')
            : t('spending.gen.where.salary')
      const of = r ? { kind: 'round' as const, spending: s, round: r } : null
      const mk = of
        ? markFor(of, s.name, {
            off: st === 'cancelled',
            offLabel: t('spending.gen.state.cancelled'),
          })
        : null
      // the month a row belongs to: the one that counts it; one that counts nowhere (cancelled), the month it was bought in
      const shownYm = counted ? rym : ymOfDay(s.bought)
      return {
        s,
        r,
        st,
        of,
        mk,
        krw: krw(s),
        orig: orig(s),
        where,
        month: counted ? mon(rym) : '—',
        rym,
        shownYm,
        paidIn,
        pay: s.payBy === 'card' ? cardLump(s) : payName(s.payBy),
      }
    })
    .sort((a, b) =>
      a.s.bought < b.s.bought ? -1 : a.s.bought > b.s.bought ? 1 : a.s.name.localeCompare(b.s.name),
    ),
)
type Row = (typeof rows.value)[number]

// ---------- filters ----------
const scope = ref<'month' | 'all'>('month')
const status = ref<'all' | 'plan' | 'paid' | 'cancelled'>('all')
const pay = ref<'' | PayBy>('')
const cat = ref('')
const inScope = (r: Row) => scope.value === 'all' || r.shownYm === props.ym
const inStatus = (r: Row, id: string) =>
  id === 'all' || (id === 'plan' ? r.st === 'planned' || r.st === 'billing' : r.st === id)
const scopeOpts = computed(() => [
  {
    id: 'month' as const,
    label: t('spending.d22.scopeMonth', { month: mon(props.ym) }),
    count: rows.value.filter((r) => r.shownYm === props.ym).length,
  },
  { id: 'all' as const, label: t('spending.d22.scopeAll'), count: rows.value.length },
])
const statusOpts = computed(() =>
  (['all', 'plan', 'paid', 'cancelled'] as const).map((id) => ({
    id,
    label: t(`spending.gen.filter.${id}` as 'spending.gen.filter.all'),
    count: rows.value.filter((r) => inScope(r) && inStatus(r, id)).length,
  })),
)
const cats = computed(() =>
  [...new Set(general.value.map((s) => s.category))].sort((a, b) => a.localeCompare(b)),
)
const catSel = computed({
  get: () => (cats.value.includes(cat.value) ? cat.value : ''),
  set: (v: string) => {
    cat.value = v
  },
}) // a category no spending has any more is no filter
const shown = computed(() =>
  rows.value.filter(
    (r) =>
      inScope(r) &&
      inStatus(r, status.value) &&
      (!pay.value || r.s.payBy === pay.value) &&
      (!catSel.value || r.s.category === catSel.value),
  ),
)
const payOpts = computed(() => [
  ['', t('spending.gen.payAll')] as const,
  ...(['card', 'salary', 'subs'] as const).map((p) => [p as '' | PayBy, payName(p)] as const),
])
const catOpts = computed(() => [
  ['', t('spending.gen.catAll')] as const,
  ...cats.value.map((c) => [c, c] as const),
])
/** The page's CSV button (spec 013 S-17): the spendings shown with these filters, one row per round. */
function exportCsv() {
  downloadCsv(
    `allot-spending-general-${props.ym}.csv`,
    spendingCsvRows(shown.value.map((r) => r.s)),
  )
}
defineExpose({ exportCsv })

// ---------- the three cards (real values, S-7) ----------
const names = (list: Spending[]) => {
  const u = [...new Set(list.map((s) => s.name))]
  return u.slice(0, 2).join(' · ') + (u.length > 2 ? ` +${u.length - 2}` : '')
}
const live = computed(() => general.value.filter((s) => !s.cancelled))
// 1) the month: what the general spendings put on it (spendingIn): off the remainder and onto the subscription transfer
const k1 = computed(() => {
  const m = spendingIn(general.value, props.ym, monthBasis.value)
  const list = [...new Map(m.items.map((i) => [i.spending.id, i.spending])).values()]
  return {
    total: m.remainder + m.subs,
    rem: m.remainder,
    subs: m.subs,
    n: list.length,
    names: names(list),
  }
})
// 2) to come: not cancelled, not paid, counted in a month after this one; sums by month
const k2 = computed(() => {
  const by = new Map<string, { sum: number; list: Spending[] }>()
  for (const r of rows.value) {
    if ((r.st !== 'planned' && r.st !== 'billing') || r.rym <= props.ym) continue
    const g = by.get(r.rym) ?? { sum: 0, list: [] }
    g.sum += r.krw
    g.list.push(r.s)
    by.set(r.rym, g)
  }
  const months = [...by.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([m, g]) => ({ m, ...g }))
  const head = months.length > 4 ? months.slice(0, 3) : months
  const tail = months.length > 4 ? months.slice(3) : []
  const list = head.map((g) => ({
    key: g.m,
    label: mon(g.m),
    sub: g.list.map((s) => s.name).join(', '),
    v: g.sum,
  }))
  if (tail.length)
    list.push({
      key: 'later',
      label: t('spending.gen.later', { n: tail.length }),
      sub: '',
      v: tail.reduce((a, g) => a + g.sum, 0),
    })
  const first = months[0],
    last = months[months.length - 1]
  return {
    total: months.reduce((a, g) => a + g.sum, 0),
    n: months.reduce((a, g) => a + g.list.length, 0),
    list,
    range:
      !first || !last ? '' : first.m === last.m ? mon(first.m) : `${mon(first.m)} ~ ${mon(last.m)}`,
  }
})
// 3) by payment method: every spending that is not cancelled
const k3 = computed(() => {
  const sum = (p: PayBy) => live.value.filter((s) => s.payBy === p).reduce((a, s) => a + krw(s), 0)
  const parts = [
    { label: payName('card'), value: sum('card'), color: mark('spend') },
    { label: payName('salary'), value: sum('salary'), color: NONE.mark },
    { label: payName('subs'), value: sum('subs'), color: 'var(--line-2)' },
  ]
  return { parts, total: parts.reduce((a, p) => a + p.value, 0), n: live.value.length }
})
const k1Parts = computed(() => [
  { label: t('spending.gen.fromRem'), value: k1.value.rem, color: mark('spend') },
  { label: t('spending.gen.toSubs'), value: k1.value.subs, color: NONE.mark },
])
const actualText = (r: Row) => (r.mk?.cls === 'ok' ? r.mk.main : '—')
const openAct = (r: Row) => {
  if (r.of) emit('actual', r.of, r.s.name, md(r.r!.date))
}
/** a row's icon actions (rule 6): 실제 금액 (receipt) while it can take one, 고치기 (pencil) */
const acts = (r: (typeof shown.value)[number]): (RowAct | null)[] => [
  r.of && r.st !== 'cancelled'
    ? {
        icon: 'receipt',
        label: `${r.s.name} ${r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')}`,
        tip: r.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write'),
        kind: r.mk?.cls === 'ok' ? undefined : 'pri',
        onClick: () => openAct(r),
      }
    : null,
  {
    icon: 'pencil',
    label: t('common.editLabel', { name: r.s.name }),
    tip: t('kit.edit'),
    onClick: () => emit('edit', r.s),
  },
]
</script>

<template>
  <div
    class="spbody flex min-w-0 flex-col"
    data-testid="spend-general"
  >
    <div
      class="ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    >
      <Seg
        v-model="scope"
        :items="scopeOpts"
        :label="t('spending.d22.scopeLabel')"
      />
      <Seg
        v-model="status"
        :items="statusOpts"
        :label="t('spending.gen.byStatus')"
      />
      <Dropdown
        v-model="pay"
        :options="payOpts"
        :title="t('spending.gen.payLabel')"
      />
      <Dropdown
        v-model="catSel"
        :options="catOpts"
        :title="t('spending.gen.catLabel')"
      />
      <span class="grow" />
      <span class="text-12 text-ink-3 tabular-nums">{{
        t('spending.gen.countLine', { n: shown.length })
      }}</span>
    </div>

    <div
      v-if="shown.length"
      class="relative overflow-x-auto max-[760px]:hidden!"
    >
      <table
        data-testid="sptbl"
        class="tbl sptbl w-full border-collapse text-14"
      >
        <thead>
          <tr>
            <th
              scope="col"
              class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            >
              {{ t('spending.gen.col.bought') }}
            </th>
            <th
              class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
              scope="col"
            >
              {{ t('spending.d22.colName') }}
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            >
              {{ t('spending.d22.colExpected') }}
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            >
              {{ t('spending.d22.colActual') }}
            </th>
            <th
              scope="col"
              class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            >
              {{ t('spending.gen.col.reflect') }}
            </th>
            <th
              scope="col"
              class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            >
              {{ t('spending.gen.col.state') }}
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
            :key="r.s.id"
            :class="{ off: r.st === 'cancelled' }"
            :data-spending="r.s.id"
          >
            <td
              class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap text-ink-3! tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
            >
              {{ fmtDate(r.s.bought) }}
            </td>
            <td
              class="nmc w-full max-w-0 border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
            >
              <b
                data-testid="spnm"
                v-ell
                class="block max-w-full min-w-0 overflow-hidden font-semibold text-ellipsis whitespace-nowrap"
                >{{ r.s.name }}</b
              ><small
                v-ell
                class="block max-w-full min-w-0 overflow-hidden text-12 font-normal text-ellipsis whitespace-nowrap text-ink-3"
                >{{ [r.s.category, r.pay, r.s.note].filter(Boolean).join(' · ') }}</small
              >
            </td>
            <td
              class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap text-ink-3! tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
            >
              {{ fmtMoney(r.krw)
              }}<small
                v-if="r.orig"
                class="block text-12 font-normal text-ink-3"
                >{{ r.orig }}</small
              >
            </td>
            <td
              class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
            >
              <b :style="{ color: r.mk?.cls === 'ok' ? 'var(--out-ink)' : 'var(--ink-3)' }">{{
                actualText(r)
              }}</b
              ><small
                v-if="r.mk?.hasD"
                class="block text-12 font-normal text-ink-3"
                :style="{ color: r.mk.dfg }"
                >{{ r.mk.d }}</small
              >
            </td>
            <td
              class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
              :data-paid-in="r.paidIn ? r.rym : undefined"
            >
              <span>{{ r.month }}</span
              ><small class="block text-12 font-normal text-ink-3">{{ r.where }}</small>
            </td>
            <td
              class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
            >
              <span class="hrow flex flex-wrap items-center gap-1.5! gap-2.5"
                ><Mark
                  v-if="r.mk"
                  :mark="r.mk"
                  focusable
                /><Pill
                  v-if="r.st === 'billing'"
                  tone="warn"
                  >{{ t('spending.gen.state.billing') }}</Pill
                ><Pill
                  v-else-if="r.st === 'planned' && r.mk?.cls !== 'ok'"
                  tone="none"
                  >{{ t('spending.gen.state.planned') }}</Pill
                ></span
              >
            </td>
            <td
              class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
            >
              <span>
                <RowActions
                  :slots="2"
                  :items="acts(r)"
                />
              </span>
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
        :key="r.s.id"
        :class="[{ 'off opacity-65': r.st === 'cancelled' }]"
        :data-spending="r.s.id"
      >
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <span class="spcn flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
            ><b
              class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold text-ellipsis whitespace-nowrap"
              v-ell
              >{{ r.s.name }}</b
            ><small
              v-ell
              class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
              >{{ fmtDate(r.s.bought) }} · {{ r.pay }} · {{ r.paidIn || r.month }}</small
            ></span
          ><Mark
            v-if="r.mk"
            :mark="r.mk"
            focusable
          />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <span class="spcn flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
            ><small class="text-12 text-ink-3"
              >{{ t('spending.d22.colExpected') }} {{ fmtMoney(r.krw)
              }}<template v-if="r.orig"> · {{ r.orig }}</template></small
            ><b class="text-15 text-16! font-semibold text-spend-ink tabular-nums">{{
              actualText(r)
            }}</b></span
          >
          <span class="hrow flex flex-nowrap! flex-wrap items-center gap-1.5! gap-2.5">
            <RowActions
              :slots="2"
              :items="acts(r)"
            />
          </span>
        </div>
      </div>
    </div>

    <EmptyState
      v-if="!shown.length"
      :title="t('spending.emptyTitle')"
      :hint="t('spending.emptyGeneral')"
    />

    <section
      data-testid="spkp"
      class="grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] gap-3 border-t border-t-line px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      :aria-label="t('spending.gen.summaryLabel')"
    >
      <div
        data-testid="spk"
        class="spk flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h3 class="m-0 text-14 font-bold">{{ t('spending.gen.k1', { month: mon(ym) }) }}</h3>
          <span
            data-testid="hint"
            class="text-12 text-ink-3"
            >{{ t('spending.gen.count', { n: k1.n }) }}</span
          >
        </div>
        <b
          data-testid="spkv"
          class="spkv text-20 font-bold wrap-anywhere tabular-nums"
          >{{ fmtMoney(k1.total) }}</b
        >
        <span class="text-12 text-ink-3">{{ k1.n ? k1.names : t('spending.gen.k1Empty') }}</span>
        <RatioBar
          :parts="k1Parts"
          :label="t('spending.gen.k1Aria', { rem: fmtMoney(k1.rem), subs: fmtMoney(k1.subs) })"
        />
      </div>
      <div
        data-testid="spk"
        class="spk flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h3 class="m-0 text-14 font-bold">
            {{ t('spending.gen.k2') }}<HelpButton :text="t('spending.gen.k2Sub')" />
          </h3>
          <span
            data-testid="hint"
            class="text-12 text-ink-3"
            >{{ t('spending.gen.count', { n: k2.n }) }}</span
          >
        </div>
        <b
          data-testid="spkv"
          class="spkv text-20 font-bold wrap-anywhere tabular-nums"
          >{{ fmtMoney(k2.total) }}
          <small class="text-12 font-semibold text-ink-3">{{ k2.range }}</small></b
        >
        <div>
          <PanelRow
            v-for="g in k2.list"
            :key="g.key"
            plain
            :name="g.label"
            :sub="g.sub"
            :dot="mark('spend')"
            :amount="fmtMoney(g.v)"
          />
        </div>
        <span
          v-if="!k2.list.length"
          class="text-12 text-ink-3"
          >{{ t('spending.gen.k2Empty') }}</span
        >
      </div>
      <div
        data-testid="spk"
        class="spk flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h3 class="m-0 text-14 font-bold">
            {{ t('spending.gen.k3') }}<HelpButton :text="t('spending.gen.k3Sub')" />
          </h3>
          <span
            data-testid="hint"
            class="text-12 text-ink-3"
            >{{ t('spending.gen.k3Badge', { n: k3.n }) }}</span
          >
        </div>
        <b
          data-testid="spkv"
          class="spkv text-20 font-bold wrap-anywhere tabular-nums"
          >{{ fmtMoney(k3.total) }}</b
        >
        <RatioBar
          :parts="k3.parts"
          :label="k3.parts.map((p) => `${p.label} ${fmtMoney(p.value)}`).join(', ')"
        />
      </div>
    </section>
  </div>
</template>
