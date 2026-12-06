<script setup lang="ts">
// 지출 (spec 011 S-1, S-5, S-7; spec 022 R-4: the design canvas's layout). The head: the month, what it holds (일반 · 할부 ·
// 구독 · 확인할 것), CSV of the tab shown and the tab's add button. The month card: 이달 빠짐 (the month's lines, at what was
// really paid once confirmed) by 일반 · 할부 · 구독, and the bar 확인됨 / 아직 예상. The tabs 일반 · 할부 · 구독 (their
// addresses /spend/general|inst|subs) with the tab's sum; each tab keeps every list, filter, view and editor of the screen
// before (src/components/spend/*). Beside them: 확인할 것 (an actual that differs, a past charge or round with nothing
// written down: `spendChecks`) and where this money goes (여유에서 · 구독 이체에 · 여유, as the screen before showed it).
// "/spend/<tab>?add" opens the tab's add editor (spec 012 S-3). Actual amounts go through the kit's ActualDialog.
import { computed, onActivated, onDeactivated, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { flowTo } from '../components/home/useHome'
import GeneralTab from '../components/spend/GeneralTab.vue'
import InstTab from '../components/spend/InstTab.vue'
import PlanChangeEditor from '../components/spend/PlanChangeEditor.vue'
import SpendEditor from '../components/spend/SpendEditor.vue'
import SubEditor from '../components/spend/SubEditor.vue'
import SubsTab from '../components/spend/SubsTab.vue'
import { actualOf, useActual, type ActOpen } from '../components/spend/useActual'
import ActualDialog from '../components/ui/ActualDialog.vue'
import ConfirmBar from '../components/ui/ConfirmBar.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import Icon from '../components/ui/Icon.vue'
import MonthPicker from '../components/ui/MonthPicker.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import PageHead from '../components/ui/PageHead.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import Pill from '../components/ui/Pill.vue'
import Tabs from '../components/ui/Tabs.vue'
import { mark } from '../components/ui/tone'
import type { PlanChange, Spending, Subscription } from '../data/types'
import { t } from '../i18n'
import { expectedOf } from '../lib/actuals'
import { monthActuals, monthMoney, ymd } from '../lib/calc'
import { fmtMoney } from '../lib/display'
import { vEll } from '../lib/ell'
import { monthLong, monthShort } from '../lib/format'
import { periodLabel, ymOfDay } from '../lib/month'
import { localToday } from '../lib/now'
import { spendChecks, spendSummary, type SpendCheck } from '../lib/spend-checks'
import { store } from '../lib/store'
import { view } from '../lib/view'

const props = defineProps<{ sub?: string }>()
const KINDS = ['general', 'inst', 'subs'] as const
type Kind = (typeof KINDS)[number]
const route = useRoute()
const router = useRouter()
const kind = computed<Kind>({
  get: () => (KINDS.includes(props.sub as Kind) ? (props.sub as Kind) : 'general'),
  set: (id: Kind) => {
    void router.push(`/spend/${id}`)
  },
})
const today = ymd(localToday())
const nowYm = ymOfDay(today)
const ym = computed({
  get: () => view.ym,
  set: (v: string) => {
    if (v) view.ym = v
  },
})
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

// ---------- editors ----------
const spendEd = ref<{ item: Spending | null; start: 'general' | 'inst' } | null>(null)
const subEd = ref<{ item: Subscription | null } | null>(null)
const chEd = ref<{ item: PlanChange | null } | null>(null)
function add() {
  if (kind.value === 'subs') subEd.value = { item: null }
  else spendEd.value = { item: null, start: kind.value }
}
const addLabel = computed(
  () =>
    ({
      general: t('spending.addGeneral'),
      inst: t('spending.addInst'),
      subs: t('subscriptions.addSub'),
    })[kind.value],
)
function editChange(c: PlanChange | null) {
  subEd.value = null
  chEd.value = { item: c }
}
// spec 011 A-13: an editor belongs to its tab; going to another tab (a tab, a link, an old #spend/… address) closes it.
// Declared before the `?add` watcher below, so an add address that also changes the tab opens its editor after this.
watch(kind, () => {
  spendEd.value = null
  subEd.value = null
  chEd.value = null
})
// and leaving the page (a menu entry, browser Back) closes it too: coming back does not find it open (spec 010 A-9)
onDeactivated(() => {
  spendEd.value = null
  subEd.value = null
  chEd.value = null
})

// "/spend/<tab>?add" (Home's 기록 추가; the old #subs?add): the tab's add editor; only `add` is taken out of the address.
// The key is `add` followed by nothing that is a word character (review 1 F-4).
const ADD = /^add(?!\w)/
function checkAdd() {
  if (route.meta.page !== 'spend') return // kept alive: other pages' addresses are not ours
  const key = Object.keys(route.query).find((k) => ADD.test(k))
  if (key === undefined) return
  const { [key]: _add, ...rest } = route.query
  void router.replace({ path: route.path, query: rest })
  const tab = String(route.params.tab)
  if (tab === 'general' || tab === 'inst') spendEd.value = { item: null, start: tab }
  else subEd.value = { item: null }
}
onActivated(checkAdd)
watch(() => route.query, checkAdd, { immediate: true })

// ---------- CSV of the tab shown, with its filters ----------
type Exporter = { exportCsv: () => void }
const genTab = ref<Exporter | null>(null)
const instTab = ref<Exporter | null>(null)
const subsTab = ref<Exporter | null>(null)
const exportCsv = () =>
  ({ general: genTab, inst: instTab, subs: subsTab })[kind.value].value?.exportCsv()
const csvLabel = computed(() =>
  t('spending.d22.csv', { tab: tabs.value.find((x) => x.id === kind.value)?.label ?? '' }),
)

// ---------- actual amounts ----------
const A = useActual()
const openAct = (of: ActOpen['of'], name: string, when?: string) => A.open(of, name, when)
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
function openCheck(c: SpendCheck) {
  if (c.line.kind === 'sub')
    openAct(
      { kind: 'sub', sub: c.line.sub.sub, ym: c.line.sub.ym },
      c.name,
      c.line.sub.dates.map(md).join(', '),
    )
  else
    openAct(
      { kind: 'round', spending: c.line.round.spending, round: c.line.round.round },
      c.name,
      md(c.date),
    )
}
const checkText = (c: SpendCheck) =>
  c.kind === 'diff'
    ? {
        title: t('spending.d22.checkDiff', { name: c.name }),
        sub: t('spending.d22.checkDiffSub', {
          est: fmtMoney(c.expected),
          act: fmtMoney(c.actual ?? 0),
          diff: `${c.diff > 0 ? '+' : '−'}${fmtMoney(Math.abs(c.diff))}`,
        }),
      }
    : {
        title: t('spending.d22.checkMissing', { name: c.name }),
        sub: t('spending.d22.checkMissingSub', { date: md(c.date), est: fmtMoney(c.expected) }),
      }
</script>

<template>
  <main
    class="mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="spend"
  >
    <PageHead
      :title="t('spending.title')"
      :desc="headDesc"
      :csv="{ label: csvLabel, testid: 'spend-csv' }"
      :add="{ label: addLabel, icon: 'plus', testid: 'spend-add' }"
      @csv="exportCsv"
      @add="add"
    >
      <template #month
        ><MonthPicker
          v-model="ym"
          :now="nowYm"
      /></template>
    </PageHead>

    <div
      class="flex flex-wrap items-start gap-5 max-[760px]:gap-4 [&:has(>_.fpanel)]:grid [&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)] [&:has(>_.paside)]:grid [&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)]"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="spend-month"
        >
          <div class="flex flex-wrap items-end justify-between gap-3">
            <span class="flex flex-col gap-1">
              <span
                class="inline-flex min-w-0 items-center gap-1.5 text-13 font-semibold text-ink-3"
                ><i
                  class="inline-block h-2 w-2 flex-none rounded-full"
                  :style="{ background: mark('spend') }"
                />{{ t('spending.d22.monthOut') }}</span
              >
              <b
                data-testid="spmv"
                class="text-26 font-bold tracking-[-0.01em] whitespace-nowrap text-spend-ink tabular-nums max-[760px]:text-22"
                >{{ fmtMoney(sum.total) }}</b
              >
            </span>
            <span class="hidden self-end text-12 text-ink-3 max-[760px]:flex!"
              >{{ t('spending.remainderOf', { month: monthNo }) }}
              <b
                class="tabular-nums"
                :style="{
                  color: goes.short ? 'var(--warn-ink)' : 'var(--rest-ink)',
                  marginLeft: '4px',
                }"
                >{{ remText(goes.rem) }}</b
              ></span
            >
            <span
              class="flex flex-wrap gap-x-5.5 gap-y-1.5 text-13 max-[760px]:grid max-[760px]:w-full max-[760px]:grid-cols-[repeat(3,_minmax(0,_1fr))] max-[760px]:gap-2"
            >
              <span
                class="flex flex-col gap-0.5"
                v-for="x in splits"
                :key="x.key"
                :data-split="x.key"
                ><span class="text-12 text-ink-3">{{ x.label }}</span
                ><b class="font-semibold whitespace-nowrap tabular-nums max-[760px]:text-14">{{
                  fmtMoney(x.v)
                }}</b></span
              >
            </span>
          </div>
          <ConfirmBar
            :confirmed="sum.confirmed"
            :expected="sum.expected"
            :confirmed-label="t('spending.d22.confirmed')"
            :expected-label="t('spending.d22.expected')"
            :label="
              t('spending.d22.barLabel', {
                ok: fmtMoney(sum.confirmed),
                est: fmtMoney(sum.expected),
              })
            "
          />
        </section>

        <!-- rule 4 (user 2026-12-04): the page's tabs, outside the card -->
        <Tabs
          v-model="kind"
          :items="tabs"
          :label="t('spending.kindsLabel')"
        />
        <section
          class="card flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-card"
        >
          <div
            class="flex flex-wrap justify-between gap-2 border-b border-b-line bg-soft px-5 py-3 text-13 text-ink-3 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
          >
            <span
              >{{ tabNote.text
              }}<HelpButton
                v-if="tabNote.help"
                :text="tabNote.help" /></span
            ><b class="font-semibold whitespace-nowrap text-ink tabular-nums">{{
              fmtMoney(tabNote.v)
            }}</b>
          </div>
          <!-- the 구독 tab keeps its view and filters across a tab switch and Back, as the screen before did (spec 011 review 3) -->
          <KeepAlive>
            <SubsTab
              v-if="kind === 'subs'"
              ref="subsTab"
              :ym="ym"
              :lines="lines.subs"
              @edit="(s) => (subEd = { item: s })"
              @edit-change="editChange"
              @actual="openAct"
            />
          </KeepAlive>
          <GeneralTab
            v-if="kind === 'general'"
            ref="genTab"
            :ym="ym"
            @edit="(s) => (spendEd = { item: s, start: 'general' })"
            @actual="openAct"
          />
          <InstTab
            v-else-if="kind === 'inst'"
            ref="instTab"
            :ym="ym"
            @edit="(s) => (spendEd = { item: s, start: 'inst' })"
            @actual="openAct"
          />
        </section>
      </div>

      <aside
        class="paside flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="t('spending.d22.asideLabel')"
      >
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="spend-checks"
        >
          <h2 class="m-0 text-15 font-bold">
            {{ t('spending.d22.checks') }}
            <span
              v-if="checks.length"
              class="text-13 font-semibold text-warn-ink tabular-nums"
              >{{ checks.length }}</span
            >
          </h2>
          <button
            class="flex w-full cursor-pointer items-start gap-2.5 rounded-[10px] border-0 bg-soft px-3 py-2.5 text-left text-ink hover:shadow-[inset_0_0_0_1px_var(--line-2)]"
            v-for="c in checks"
            :key="c.key"
            type="button"
            :class="['spchk', { 'warn bg-warn-soft!': c.kind === 'diff' }]"
            :data-check="c.kind"
            @click="openCheck(c)"
          >
            <Icon
              class="mt-0.5 text-ink-3 [.spchk.warn>&]:text-warn-ink"
              :name="c.kind === 'diff' ? 'alert' : 'receipt'"
              :size="16"
            /><span
              data-testid="nm"
              class="nm flex min-w-0 flex-col gap-0.5 text-13 leading-[1.5]"
              ><b
                class="block max-w-full min-w-0 overflow-hidden font-semibold text-ellipsis whitespace-nowrap"
                v-ell
                >{{ checkText(c).title }}</b
              ><small
                class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
                v-ell
                >{{ checkText(c).sub }}</small
              ></span
            >
          </button>
          <span
            v-if="!checks.length"
            class="text-12 text-ink-3"
            >{{ t('spending.d22.noChecks') }}</span
          >
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="spend-goes"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 class="m-0 text-15 font-bold">
              {{ t('spending.d22.goesTitle') }}<HelpButton :text="t('spending.d22.goesHelp')" />
            </h2>
            <OpenLink
              :to="flowTo(ym)"
              :name="t('mf.title')"
            />
          </div>
          <div>
            <PanelRow
              plain
              :name="t('spending.fromRemainder')"
              :sub="
                t('spending.stackLabel', {
                  general: fmtMoney(goes.general),
                  inst: fmtMoney(goes.inst),
                })
              "
              :dot="mark('spend')"
              :amount="fmtMoney(goes.out)"
              data-testid="strip-out"
            />
            <PanelRow
              plain
              :name="t('spending.toTransfer')"
              :sub="
                [
                  `${t('spending.transferLine')} ${goes.add ? `${fmtMoney(goes.before)} → ${fmtMoney(goes.after)}` : fmtMoney(goes.after)}`,
                  goes.itemText,
                ]
                  .filter(Boolean)
                  .join(' · ')
              "
              :dot="mark('out')"
              :amount="fmtMoney(goes.add)"
            />
            <PanelRow
              plain
              :name="t('spending.remainderOf', { month: monthNo })"
              :sub="
                goes.out || goes.add
                  ? t('spending.afterDist', { amount: fmtMoney(goes.remBefore) })
                  : ''
              "
              :dot="goes.short ? mark('warn') : mark('rest')"
              :amount="remText(goes.rem)"
              data-testid="spend-rest"
            />
          </div>
          <span
            v-if="goes.short"
            class="flex flex-wrap items-center gap-2.5"
            ><Pill
              tone="warn"
              icon="alert"
              >{{ t('spending.short') }}</Pill
            ></span
          >
        </section>
      </aside>
    </div>

    <SpendEditor
      v-if="spendEd"
      :initial="spendEd.item"
      :start="spendEd.start"
      @close="spendEd = null"
    />
    <SubEditor
      v-if="subEd"
      :initial="subEd.item"
      :ym="ym"
      @close="subEd = null"
      @edit-change="editChange"
    />
    <PlanChangeEditor
      v-if="chEd"
      :initial="chEd.item"
      @close="chEd = null"
    />
    <ActualDialog
      v-if="A.act.value"
      :key="JSON.stringify([A.act.value.of.kind, A.act.value.name])"
      :name="A.act.value.name"
      :when="A.act.value.when"
      :est="expectedOf(A.act.value.of)"
      :act="actualOf(A.act.value.of)"
      :today="today"
      :effect="A.effectLine"
      :receipt-soon="t('spending.d22.receiptPhoto')"
      @close="A.act.value = null"
      @save="A.save"
      @clear="A.clear"
    />
  </main>
</template>
