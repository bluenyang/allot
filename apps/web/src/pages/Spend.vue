<script setup lang="ts">
import { ymd } from '@allot/core/calc'
// 지출 (spec 011 S-1, S-5, S-7; spec 022 R-4: the design canvas's layout). The head: the month, what it holds (일반 · 할부 ·
// 구독 · 확인할 것), CSV of the tab shown and the tab's add button. The month card: 이달 빠짐 (the month's lines, at what was
// really paid once confirmed) by 일반 · 할부 · 구독, and the bar 확인됨 / 아직 예상. The tabs 일반 · 할부 · 구독 (their
// addresses /spend/general|inst|subs) with the tab's sum; each tab keeps every list, filter, view and editor of the screen
// before (src/components/spend/*). Beside them: 확인할 것 (an actual that differs, a past charge or round with nothing
// written down: `spendChecks`) and where this money goes (여유에서 · 구독 이체에 · 여유, as the screen before showed it).
// "/spend/<tab>?add" opens the tab's add editor (spec 012 S-3). Actual amounts go through the kit's ActualDialog.
// The month's numbers, the editors and the actual-amount flow are in `features/spend/page/`.
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'

import GeneralTab from '../components/spend/GeneralTab.vue'
import InstTab from '../components/spend/InstTab.vue'
import PlanChangeEditor from '../components/spend/PlanChangeEditor.vue'
import SpendEditor from '../components/spend/SpendEditor.vue'
import SubEditor from '../components/spend/SubEditor.vue'
import SubsTab from '../components/spend/SubsTab.vue'
import { actualOf } from '../components/spend/useActual'
import ActualDialog from '../components/ui/ActualDialog.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import MonthPicker from '../components/ui/MonthPicker.vue'
import PageHead from '../components/ui/PageHead.vue'
import Tabs from '../components/ui/Tabs.vue'
import SpendChecks from '../features/spend/page/components/SpendChecks.vue'
import SpendGoes from '../features/spend/page/components/SpendGoes.vue'
import SpendMonthCard from '../features/spend/page/components/SpendMonthCard.vue'
import { KINDS, type Kind } from '../features/spend/page/kinds'
import { useSpendChecks } from '../features/spend/page/useSpendChecks'
import { useSpendEditors } from '../features/spend/page/useSpendEditors'
import { useSpendMonth } from '../features/spend/page/useSpendMonth'
import { t } from '../i18n'
import { expectedOf } from '../lib/actuals'
import { fmtMoney } from '../lib/display'
import { ymOfDay } from '../lib/month'
import { localToday } from '../lib/now'
import { view } from '../lib/view'

const props = defineProps<{ sub?: string }>()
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
const { monthNo, lines, sum, checks, tabs, headDesc, splits, tabNote, goes, remText } =
  useSpendMonth(kind, ym, today)
const { spendEd, subEd, chEd, add, addLabel, editChange } = useSpendEditors(kind)
const { A, openAct, openCheck, checkText } = useSpendChecks()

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
      class="flex flex-wrap items-start gap-5 has-[>[data-fpanel]]:grid has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] has-[>[data-paside]]:grid has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)] max-[1180px]:has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)] max-[760px]:gap-4"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <SpendMonthCard
          :month-no="monthNo"
          :sum="sum"
          :goes="goes"
          :splits="splits"
          :rem-text="remText"
        />

        <!-- rule 4 (user 2026-12-04): the page's tabs, outside the card -->
        <Tabs
          v-model="kind"
          :items="tabs"
          :label="t('spending.kindsLabel')"
        />
        <section
          data-card
          class="group/card flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-card"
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
        data-paside
        class="flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="t('spending.d22.asideLabel')"
      >
        <SpendChecks
          :checks="checks"
          :check-text="checkText"
          @open="openCheck"
        />
        <SpendGoes
          :ym="ym"
          :month-no="monthNo"
          :goes="goes"
          :rem-text="remText"
        />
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
      :busy="A.busy.value"
      @close="A.act.value = null"
      @save="A.save"
      @clear="A.clear"
    />
  </main>
</template>
