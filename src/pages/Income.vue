<script setup lang="ts">
// 수입 (spec 014 S-2–S-4, spec 020 R-5; rebuilt from the design system board in 0.1.10, kit parts only — the parity list
// is .loctx/reports/0.1.10/ui-rebuild/income-parity.md). The hero card: the title, the month, 기타 수입 and 수입 추가, the
// phase and the month's dates, three numbers (this month's expected, received, the difference that goes to the month's
// 여유 with a link to 현황) and the bar of what is confirmed against what is still expected. Tabs: 받은 돈 — the month's
// lines from incomeAt (the salary on its pay day, that month's regular incomes, then the money that came in once), each
// with its 예상/확인됨 mark and a receipt button (none yet: the actual-amount dialog; some: the list of that month's
// receipts, where each one is changed or another added — several a month add up); 정기 수입 — the salary and the
// regular incomes, each with its editor; 예상과의 차이 — the last six months. The info box on the right only shows: the
// days money comes in, the difference that goes to 여유, next month's expected amount. Every input opens in a dialog.
import { computed, ref } from 'vue'
import ActualDialog from '../components/ui/ActualDialog.vue'
import Button from '../components/ui/Button.vue'
import Card from '../components/ui/Card.vue'
import DataTable from '../components/ui/DataTable.vue'
import Dialog from '../components/ui/Dialog.vue'
import HeroCard from '../components/ui/HeroCard.vue'
import InfoPanel from '../components/ui/InfoPanel.vue'
import Kpi from '../components/ui/Kpi.vue'
import KpiRow from '../components/ui/KpiRow.vue'
import ListBox from '../components/ui/ListBox.vue'
import ListRow from '../components/ui/ListRow.vue'
import MonthPicker, { type MonthBand } from '../components/ui/MonthPicker.vue'
import Note from '../components/ui/Note.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import PanelSection from '../components/ui/PanelSection.vue'
import Pill from '../components/ui/Pill.vue'
import RatioBar from '../components/ui/RatioBar.vue'
import SmallLink from '../components/ui/SmallLink.vue'
import SumLine from '../components/ui/SumLine.vue'
import Tabs from '../components/ui/Tabs.vue'
import { markOf, type Actual, type MarkView } from '../components/ui/mark'
import { mark, NONE } from '../components/ui/tone'
import IncomeEditor from '../components/income/IncomeEditor.vue'
import SalaryEditor from '../components/income/SalaryEditor.vue'
import ExtraIncomeEditor from '../components/income/ExtraIncomeEditor.vue'
import { incomeTab } from '../lib/income-tab'
import { incomeFigures, incomeHistory, lastDate, newExtraDate, receiptsOf } from '../lib/income-page'
import { deleteItem, saveItem, store } from '../lib/store'
import { view } from '../lib/view'
import { accName } from '../lib/flow-look'
import { fmtDate, fmtMoney } from '../lib/display'
import { monthLong, weekdayShort } from '../lib/format'
import { showToast } from '../lib/toast'
import { localToday } from '../lib/now'
import { effectOf, expectedOf, type ActualOf } from '../lib/actuals'
import { addYm, incomeNextYm, monthMoney, parseDate, phaseNumbers, ymd, type IncomeLine } from '../lib/calc'
import { dayOfYm, monthDatesOf, periodLabel, periodOfYm, ymOfDay } from '../lib/month'
import { t } from '../i18n'
import type { IncomeExtra, IncomeItem, IncomeReceipt } from '../data/types'

const now = localToday()
const today = ymd(now)
const thisYm = ymOfDay(today)
const ym = computed({ get: () => view.ym, set: (v: string) => { if (v) view.ym = v } })
const month = computed(() => Number(ym.value.slice(5, 7)))
const monthName = computed(() => monthLong(month.value))
const monthNameOf = (m: string) => monthLong(Number(m.slice(5, 7)))
const ymText = (x: string) => t('income.ym', { year: Number(x.slice(0, 4)), month: monthNameOf(x) })

const money = computed(() => monthMoney(store, ym.value))
const income = computed(() => money.value.income)
const left = computed(() => money.value.dist.remainder)
const fig = computed(() => incomeFigures(income.value))

// ---------- the head: the phase, the month's dates ----------
const phase = computed(() => money.value.dist.phase)
const phaseNo = computed(() => (phase.value ? phaseNumbers(store.phases)[phase.value.id] ?? 0 : 0))
const phaseText = computed(() => (phase.value ? t('flow.phaseChip', { n: phaseNo.value, name: phase.value.name }) : t('shell.outOfPhase')))
// the dates the month stands for, next to its name when the basis is not the calendar (spec 018 S-3)
const period = computed(() => periodLabel(ym.value))
const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))
/** The month picker's band under each month: the phase it belongs to (as 현황's). */
const band = (m: string): MonthBand | undefined => {
  const p = store.phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
  if (!p) return undefined
  const n = phaseNumbers(store.phases)[p.id] ?? 0
  const two = n % 2 === 0
  return { color: two ? 'var(--brand)' : 'var(--c-none)', note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined, noteColor: two ? 'var(--brand)' : 'var(--ink-2)', aria: t('flow.phaseChip', { n, name: p.name }) }
}

const mdd = (s: string) => { const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})` }
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtMoney(Math.abs(n))
/** A month's difference goes to its 여유: in 여유's ink, a shortfall in the warning ink, none plain (a line's own
 *  difference is the kit mark's, under its amount). */
const diffInk = (n: number) => (n > 0 ? 'var(--rest-ink)' : n < 0 ? 'var(--warn-ink)' : 'var(--ink)')
const accountName = (id: string | null | undefined) => (id ? store.accounts.find((a) => a.id === id)?.name ?? '' : '')
const itemOf = (id: string) => store.incomes.find((x) => x.id === id) ?? null
const cycleText = (i: Pick<IncomeItem, 'cycle' | 'month' | 'day'>) => (i.cycle === 'yearly' && i.month
  ? t('income.yearly', { month: monthLong(i.month), day: i.day })
  : t('income.monthly', { day: i.day }))
const salaryName = computed(() => t('income.salary'))

// ---------- the three numbers and the bar ----------
/** The 받은 돈 tile's line: short, as the other tiles' lines; the full sentence is its tooltip. */
const receivedNote = computed(() => {
  const f = fig.value
  const ex = f.extras ? t('income.extrasN', { n: f.extras }) : ''
  const text = [f.waiting ? t('income.waitingShort', { n: f.waiting }) : t('income.gotAll', { n: f.confirmed }), ex].filter(Boolean).join(' · ')
  const tip = [f.waiting ? t('income.waiting', { n: f.waiting }) : t('income.gotAll', { n: f.confirmed }), ex].filter(Boolean).join(' · ')
  return f.waiting ? { text, tip } : text
})
const bar = computed(() => [
  { label: t('income.barGot'), value: fig.value.got, color: mark('in') },
  { label: t('income.barEst'), value: fig.value.est, color: NONE.mark },
])

// ---------- tabs (kept outside the page: the shell re-creates it when the month basis moves) ----------
const tab = incomeTab
const tabs = computed(() => [
  { id: 'got' as const, label: t('income.tabGot') },
  { id: 'regular' as const, label: t('income.tabRegular'), count: store.incomes.length + 1 },
  { id: 'diff' as const, label: t('income.tabDiff') },
])

// ---------- the month's lines ----------
interface Row { key: string; itemId: string | null; name: string; line: IncomeLine; when: string; date: string; sub: string; receipts: IncomeReceipt[]; accountId: string | null; mark: MarkView; got: string | null }
const rows = computed<Row[]>(() => income.value.rows.map((line) => {
  const salary = line.key === 'salary'
  const it = salary ? null : itemOf(line.key)
  const itemId = salary ? null : line.key
  const name = salary ? salaryName.value : line.name ?? ''
  const when = salary ? t('income.monthly', { day: store.settings.payDay }) : it ? cycleText(it) : ''
  // the salary's date after the weekend/holiday shift (as 현황's); a yearly income its calendar date; a monthly one its
  // day inside the month's period
  const date = salary ? monthDatesOf(ym.value).pay.date : line.date ?? dayOfYm(ym.value, line.day)
  const accountId = salary ? store.settings.payAccountId || null : it?.accountId ?? null
  const receipts = receiptsOf(store, itemId, ym.value)
  const got = lastDate(receipts)
  const last = receipts.at(-1)
  const act: Actual | null = line.received === null ? null : { amt: line.received, date: got ?? '', src: last?.source ?? 'manual', memo: receipts.length === 1 ? last?.note ?? '' : '' }
  return {
    key: line.key, itemId, name, line, when, date, accountId, receipts, got,
    sub: [when, mdd(date), accountName(accountId)].filter(Boolean).join(' · '),
    mark: markOf(line.expected, act, { name, income: true }),
  }
}))
/** A once-only income is in: 확인됨, its tooltip says what it is. */
const extraMark = (x: IncomeExtra): MarkView => ({ ...markOf(x.amount, { amt: x.amount }, { name: x.name, income: true }), tip: t('income.extraMark'), aria: `${x.name} ${t('income.extraMark')}` })

// ---------- regular incomes (salary first) ----------
// A yearly income's next month is the one that counts it: the month shown when its date lies in this month's period,
// else the month incomeAt's `later` names (spec 018 S-4, review 6 finding 3).
const nextYm = (i: IncomeItem) => incomeNextYm(income.value, i.id, ym.value) ?? ym.value
const regular = computed(() => store.incomes.map((i) => ({
  item: i,
  sub: [cycleText(i), accountName(i.accountId), i.cycle === 'yearly' ? t('income.next', { ym: ymText(nextYm(i)) }) : ''].filter(Boolean).join(' · '),
})))

// ---------- the last six months ----------
const HIST_COLS = computed(() => [
  { key: 'month' as const, label: t('income.colMonth') },
  { key: 'expected' as const, label: t('income.colExpected'), right: true },
  { key: 'total' as const, label: t('income.colReceived'), right: true },
  { key: 'diff' as const, label: t('income.colDiff'), right: true },
])
const hist = computed(() => incomeHistory(store, ym.value).map((h) => ({
  ym: h.ym, d: h.diff, now: h.ym === ym.value,
  month: ymText(h.ym), expected: fmtMoney(h.expected), total: fmtMoney(h.total), diff: signed(h.diff),
})))

// ---------- the info box ----------
const days = computed(() => [...rows.value].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
const next = computed(() => monthMoney(store, addYm(ym.value, 1)).income)

// ---------- editors (undefined = closed, null = a new one) ----------
const incEdit = ref<IncomeItem | null | undefined>(undefined)
const salaryOpen = ref(false)
const extraEdit = ref<IncomeExtra | null | undefined>(undefined)
const extraDate = computed(() => newExtraDate(ym.value, thisYm, today, periodOfYm(ym.value).start))
const editRegular = (id: string | null) => {
  if (id === null) salaryOpen.value = true
  else incEdit.value = itemOf(id) ?? undefined
}

// ---------- receipts: none yet → the actual-amount dialog; some → that month's list (several add up, spec 014 S-3) ----------
interface RcRow { itemId: string | null; name: string; when: string }
const rcList = ref<RcRow | null>(null)
const act = ref<{ row: RcRow; of: Extract<ActualOf, { kind: 'income' }>; back: boolean } | null>(null)
const listed = computed(() => (rcList.value ? receiptsOf(store, rcList.value.itemId, ym.value) : []))
const listedSum = computed(() => listed.value.reduce((a, r) => a + r.amount, 0))
const ofReceipt = (row: RcRow, receipt: IncomeReceipt | null) => ({ kind: 'income' as const, itemId: row.itemId, ym: ym.value, receipt })
function openRow(r: Row) {
  const row = { itemId: r.itemId, name: r.name, when: r.when }
  if (r.receipts.length) rcList.value = row
  else act.value = { row, of: ofReceipt(row, null), back: false }
}
function openReceipt(receipt: IncomeReceipt | null) {
  const row = rcList.value!
  rcList.value = null
  act.value = { row, of: ofReceipt(row, receipt), back: true }
}
function actClosed() {
  const e = act.value
  act.value = null
  if (e?.back && receiptsOf(store, e.row.itemId, ym.value).length) rcList.value = e.row
}
const srcText = (r: IncomeReceipt) => t(`actual.src.${r.source ?? 'manual'}`)
const actOf = (r: IncomeReceipt | null): Actual | null => (r ? { amt: r.amount, date: r.date ?? '', src: r.source ?? 'manual', memo: r.note ?? '' } : null)
/** The other amounts written for the same line this month (the dialog adds this one to them). */
const others = computed(() => (act.value ? receiptsOf(store, act.value.of.itemId, ym.value).filter((r) => r.id !== act.value!.of.receipt?.id).reduce((a, r) => a + r.amount, 0) : 0))
function effectLine(amt: number) {
  if (!act.value) return null
  const e = effectOf(act.value.of, amt)
  if (e.kind === 'left') {
    const d = e.after - e.before
    return { k: t('actual.effect'), v: t('actual.leftLine', { month: monthNameOf(e.ym), before: fmtMoney(e.before), after: fmtMoney(e.after) }), sub: t('actual.leftNote'), fg: d > 0 ? 'var(--in-ink)' : d < 0 ? 'var(--warn-ink)' : undefined }
  }
  const name = e.accountId ? accName(e.accountId) : t('actual.noAccount')
  const v = e.before !== null && e.after !== null ? t('actual.accountLine', { name, before: fmtMoney(e.before), after: fmtMoney(e.after) }) : t('actual.accountDiff', { name, amount: signed(-e.diff) })
  return { k: t('actual.effect'), v, sub: t('actual.accountNote'), fg: -e.diff > 0 ? 'var(--in-ink)' : -e.diff < 0 ? 'var(--warn-ink)' : undefined }
}
async function runAct(fn: () => Promise<unknown>) {
  try {
    await fn()
    actClosed()
  } catch (e) {
    showToast((e as Error).message, { error: true })
  }
}
function saveAct(a: Actual) {
  const x = act.value?.of
  if (!x) return
  const body = { amount: a.amt, date: a.date || null, source: a.src ?? 'manual', note: a.memo ?? '' }
  return runAct(() => saveItem('incomeReceipts', { ...(x.receipt ?? { id: '', itemId: x.itemId, ym: x.ym }), ...body }))
}
function clearAct() {
  const id = act.value?.of.receipt?.id
  if (id) return runAct(() => deleteItem('incomeReceipts', id))
}
</script>

<template>
  <main class="main income" data-testid="income">
    <HeroCard :title="t('income.title')" :label="t('income.summaryLabel', { month: monthName })" data-testid="income-summary">
      <template #picker><MonthPicker v-model="ym" :now="thisYm" :band="band" :group="t('income.monthNav')" /></template>
      <template #actions>
        <Button sm icon="plus" @click="extraEdit = null">{{ t('income.addExtra') }}</Button>
        <Button sm kind="pri" icon="plus" @click="incEdit = null">{{ t('income.add') }}</Button>
      </template>
      <div class="hrow" style="gap:6px 10px">
        <Pill tone="none" :tip="phaseTip" data-testid="income-phase">{{ phaseText }}</Pill>
        <span v-if="period" class="hint num" data-testid="income-period">{{ period }}</span>
      </div>
      <KpiRow :n="3">
        <Kpi data-kpi="expected" icon="in" tone="in" :label="t('income.expected', { month: monthName })" :value="fmtMoney(income.expected)" :lines="[t('income.regularN', { n: fig.regular })]" />
        <Kpi data-kpi="received" icon="doc" tone="in" :label="t('income.received')" :value="fmtMoney(income.total)" :lines="[receivedNote]" />
        <Kpi data-kpi="diff" icon="swap" :tone="income.diff < 0 ? 'warn' : 'rest'" :label="t('income.diffToLeft')" :value="signed(income.diff)"
          :link="{ label: t('income.seeLeft', { month: monthName, amount: fmtMoney(left) }), to: '/' }" />
      </KpiRow>
      <RatioBar v-if="fig.got + fig.est > 0" :parts="bar" :label="t('income.barLabel', { month: monthName })" />
    </HeroCard>

    <div class="cols3">
      <div class="lcol">
        <Tabs v-model="tab" :items="tabs" :label="t('income.tabsLabel')" />

        <!-- 받은 돈: the month's lines -->
        <ListBox v-if="tab === 'got'" :label="t('income.monthLabel', { month: monthName })" data-testid="income-month">
          <template #tool>
            <b>{{ t('income.gotHead', { month: monthName }) }}</b>
            <span class="hint">{{ t('income.monthHint') }}</span>
            <span style="flex-grow:1" />
            <span class="hint num" data-testid="confirmed-n">{{ t('income.confirmedN', { n: fig.confirmed, m: rows.length }) }}</span>
          </template>
          <ListRow v-for="r in rows" :key="r.key" :data-testid="`inc-row-${r.key}`" :icon="r.key === 'salary' ? 'briefcase' : 'coins'" tone="in"
            :name="r.name" :sub="r.sub" :side="r.got ? [t('dashboard.home.gotOn', { date: mdd(r.got) })] : undefined" :mark="r.mark" :amount="r.mark.main" receipt
            @pick="openRow(r)" @receipt="openRow(r)" />
          <ListRow v-for="x in income.extras" :key="x.id" :data-testid="`inc-extra-${x.id}`" icon="gift" tone="in" :name="x.name"
            :sub="`${t('income.extraPill')} · ${mdd(x.date)} · ${t('income.once')}`" :mark="extraMark(x)" :amount="fmtMoney(x.amount)"
            :edit-label="t('income.fixName', { name: x.name })" @pick="extraEdit = x" @edit="extraEdit = x" />
          <template #note>{{ t('income.footHint') }}</template>
          <template #foot>
            <span class="tot num" data-testid="inc-total">
              <b>{{ t('income.total') }}</b>
              <span class="hint">{{ t('income.colExpected') }} {{ fmtMoney(income.expected) }}</span>
              <b>{{ fmtMoney(income.total) }}</b>
              <b :style="{ color: diffInk(income.diff) }">{{ signed(income.diff) }}</b>
            </span>
            <span style="flex-grow:1" />
            <Button sm icon="plus" @click="extraEdit = null">{{ t('income.writeExtra') }}</Button>
          </template>
        </ListBox>

        <!-- 정기 수입 -->
        <ListBox v-if="tab === 'regular'" :label="t('income.regularTitle')" data-testid="income-regular">
          <template #tool>
            <b>{{ t('income.regularTitle') }}</b>
            <span style="flex-grow:1" />
            <Button sm icon="plus" @click="incEdit = null">{{ t('income.regularAdd') }}</Button>
          </template>
          <ListRow data-testid="reg-salary" icon="briefcase" tone="in" :name="salaryName"
            :sub="[t('income.monthly', { day: store.settings.payDay }), accountName(store.settings.payAccountId)].filter(Boolean).join(' · ')"
            :amount="fmtMoney(store.settings.netPay)" :edit-label="t('income.fixName', { name: salaryName })" @pick="editRegular(null)" @edit="editRegular(null)" />
          <ListRow v-for="r in regular" :key="r.item.id" :data-testid="`reg-${r.item.id}`" icon="coins" tone="in" :name="r.item.name" :sub="r.sub"
            :amount="fmtMoney(r.item.amount)" :edit-label="t('income.fixName', { name: r.item.name })" @pick="editRegular(r.item.id)" @edit="editRegular(r.item.id)" />
        </ListBox>

        <!-- 예상과의 차이: the last six months -->
        <Card v-if="tab === 'diff'" :title="t('income.historyTitle')" :desc="t('income.historyHint')" data-testid="income-history">
          <div class="sec" style="border-bottom:0">
            <DataTable :columns="HIST_COLS" :rows="hist" row-key="ym" :aria-label="t('income.historyLabel', { list: hist.map((h) => `${h.month} ${h.diff}`).join(', ') })">
              <template #cell="{ row, col }">
                <span v-if="col === 'diff'" :style="{ color: diffInk(row.d), fontWeight: 700 }">{{ row.diff }}</span>
                <b v-else-if="row.now">{{ row[col] }}</b>
                <template v-else>{{ row[col] }}</template>
              </template>
            </DataTable>
            <Note>{{ t('income.historyNote') }}</Note>
          </div>
        </Card>
      </div>

      <!-- the info box: shows only -->
      <InfoPanel :title="t('income.box.title', { month: monthName })" data-testid="income-box">
        <PanelSection :title="t('income.box.days')">
          <template #right><span class="hint">{{ t('income.box.count', { n: days.length }) }}</span></template>
          <div><PanelRow v-for="r in days" :key="r.key" :data-income="r.key" :name="r.name" :sub="`${mdd(r.date)} · ${r.accountId ? accountName(r.accountId) : t('income.box.toLeft')}`"
            :dot="mark('in')" :amount="r.mark.main" :mark="r.mark" @receipt="openRow(r)" /></div>
        </PanelSection>
        <PanelSection :title="t('income.box.leftTitle')">
          <template #right><SmallLink to="/">{{ t('income.box.seeHome') }}</SmallLink></template>
          <b class="num big" data-testid="box-diff" :style="{ color: diffInk(income.diff) }">{{ signed(income.diff) }}</b>
          <span class="hint num">{{ t('income.box.leftHint', { month: monthName, amount: fmtMoney(left) }) }}</span>
        </PanelSection>
        <PanelSection :title="t('income.box.next', { month: monthNameOf(addYm(ym, 1)) })">
          <template #right><span class="hint">{{ t('income.box.nextHint', { n: next.rows.filter((r) => r.expected > 0).length }) }}</span></template>
          <b class="num big" data-testid="box-next">{{ fmtMoney(next.expected) }}</b>
        </PanelSection>
        <template #foot>
          <span class="hint" style="flex:1 1 100%">{{ t('income.desc') }}</span>
          <span class="hint" style="flex:1 1 100%">{{ t('income.box.foot') }}</span>
        </template>
      </InfoPanel>
    </div>

    <IncomeEditor v-if="incEdit !== undefined" :initial="incEdit" :month="month" @close="incEdit = undefined" />
    <SalaryEditor v-if="salaryOpen" @close="salaryOpen = false" />
    <ExtraIncomeEditor v-if="extraEdit !== undefined" :initial="extraEdit" :date="extraDate" :today="today" @close="extraEdit = undefined" />

    <!-- 실제 금액 넣기 (spec 020 R-3, R-5) -->
    <ActualDialog v-if="act" :key="act.of.receipt?.id ?? `new-${act.row.itemId}`" :name="act.row.name" :when="act.row.when" :est="expectedOf(act.of)" :act="actOf(act.of.receipt)"
      income :salary="act.row.itemId === null" :others="others" :today="today" :effect="effectLine" @close="actClosed" @save="saveAct" @clear="clearAct" />

    <!-- the month's receipts of one line -->
    <Dialog v-if="rcList" :title="t('income.receipt.title', { name: rcList.name, month: monthName })" :hint="t('income.receipt.listDesc')" @close="rcList = null">
      <div role="list" data-testid="receipt-list" style="display:flex;flex-direction:column">
        <ListRow v-for="r in listed" :key="r.id" icon="receipt" tone="in" :name="r.date ? fmtDate(r.date) : t('income.receipt.noDate')"
          :sub="[srcText(r), r.note].filter(Boolean).join(' · ')" :amount="fmtMoney(r.amount)"
          :edit-label="t('income.receipt.editName', { amount: fmtMoney(r.amount) })" @pick="openReceipt(r)" @edit="openReceipt(r)" />
      </div>
      <SumLine :name="t('income.total')" :value="fmtMoney(listedSum)" data-testid="receipt-sum" />
      <template #foot>
        <Button sm icon="plus" @click="openReceipt(null)">{{ t('income.receipt.add') }}</Button>
        <span style="flex-grow:1" />
        <Button sm kind="ghost" @click="rcList = null">{{ t('common.close') }}</Button>
      </template>
    </Dialog>
  </main>
</template>

<style scoped>
.big{font-size:24px;font-weight:800;letter-spacing:-.02em}
.tot{display:inline-flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
</style>
