<script setup lang="ts">
// 수입 (spec 014 S-2–S-4; spec 020 R-5, canvas NextIncome): what comes in in the month the head shows (view.ym, the
// month the other pages share). The head card: the title, the month field, the phase and the month's dates, '+ 기타 수입'
// and '+ 수입 추가'; three numbers (this month's expected, received, the difference that goes to the month's 여유 with a
// link to 현황) and the bar of what is confirmed against what is still expected. Tabs: 받은 돈 — the month's table from
// incomeAt (the salary on its pay day, that month's regular incomes, then the money that came in once) with 예상 /
// 받은 금액 / 차이, the 예상/확인됨 marker and a receipt button that opens the actual-amount dialog (ActualDialog; a row with
// receipts opens the list of that month's receipts, where each one is changed or another added: several a month add up);
// 정기 수입 — the salary and the regular incomes, each with its editor; 예상과의 차이 — the last six months. The info box on
// the right only shows: the days money comes in, the difference that goes to 여유, next month's expected amount. The
// salary's editor writes netPay and payDay through the settings save (돈의 흐름's 월 실수령 stays).
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { t } from '../i18n'
import Icon from '../components/Icon.vue'
import SubTabs from '../components/SubTabs.vue'
import EditSheet from '../components/EditSheet.vue'
import IncomeEditor from '../components/IncomeEditor.vue'
import SalaryEditor from '../components/SalaryEditor.vue'
import ExtraIncomeEditor from '../components/ExtraIncomeEditor.vue'
import ActualDialog from '../components/ActualDialog.vue'
import { incomeTab } from '../lib/income-tab'
import MonthField from '../components/ui/MonthField.vue'
import KpiRow from '../components/ui/KpiRow.vue'
import KpiTile from '../components/ui/KpiTile.vue'
import RatioBar, { type RatioPart } from '../components/ui/RatioBar.vue'
import Marker from '../components/ui/Marker.vue'
import IconButton from '../components/ui/IconButton.vue'
import InfoBox from '../components/ui/InfoBox.vue'
import InfoSection from '../components/ui/InfoSection.vue'
import { ink, phaseColors, soft } from '../components/ui/tone'
import { store } from '../lib/store'
import { view } from '../lib/view'
import { vTip } from '../lib/tooltip'
import { fmtDate, fmtMoney } from '../lib/display'
import { monthLong, moneyShort, weekdayShort } from '../lib/format'
import { addYm, incomeAt, incomeNextYm, monthMoney, parseDate, phaseNumbers, ymd, ymRange, type IncomeLine } from '../lib/calc'
import { dayOfYm, monthDatesOf, periodLabel, periodOfYm, thisYm } from '../lib/month'
import { localToday } from '../lib/now'
import type { ActualOf } from '../lib/actuals'
import type { IncomeExtra, IncomeItem, IncomeReceipt } from '../data/types'

const ym = computed({ get: () => view.ym, set: (v: string) => { if (v) view.ym = v } })
const month = computed(() => Number(view.ym.slice(5, 7)))
const monthName = computed(() => monthLong(month.value))
const ymText = (x: string) => t('income.ym', { year: Number(x.slice(0, 4)), month: monthLong(Number(x.slice(5, 7))) })

const money = computed(() => monthMoney(store, ym.value))
const income = computed(() => money.value.income)
const left = computed(() => money.value.dist.remainder)
const phase = computed(() => money.value.dist.phase)
const phaseNo = computed(() => (phase.value ? phaseNumbers(store.phases)[phase.value.id] ?? 0 : 0))
const phaseText = computed(() => (phase.value ? t('flow.phaseChip', { n: phaseNo.value, name: phase.value.name }) : t('shell.outOfPhase')))
// the dates the month stands for, next to its name when the basis is not the calendar (spec 018 S-3)
const period = computed(() => periodLabel(ym.value))
const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))

const mdd = (s: string) => { const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})` }
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtMoney(Math.abs(n))
const tone = (n: number) => (n > 0 ? 'plus' : n < 0 ? 'minus' : '')
const accountName = (id: string | null | undefined) => (id ? store.accounts.find((a) => a.id === id)?.name ?? '' : '')
const itemOf = (id: string) => store.incomes.find((x) => x.id === id) ?? null
const cycleText = (i: Pick<IncomeItem, 'cycle' | 'month' | 'day'>) => (i.cycle === 'yearly' && i.month
  ? t('income.yearly', { month: monthLong(i.month), day: i.day })
  : t('income.monthly', { day: i.day }))
const salaryName = computed(() => t('income.salary'))

// ---------- the month's table ----------
interface Row { key: string; itemId: string | null; name: string; yearly: boolean; line: IncomeLine; when: string; date: string; hint: string; receipts: IncomeReceipt[]; accountId: string | null }
const receiptsFor = (itemId: string | null) => store.incomeReceipts.filter((x) => x.itemId === itemId && x.ym === ym.value)
const rows = computed<Row[]>(() => income.value.rows.map((line) => {
  if (line.key === 'salary') {
    const when = t('income.monthly', { day: store.settings.payDay })
    // the salary's date after the weekend/holiday shift, as the overview shows it: the pay day inside the month's period
    const date = monthDatesOf(ym.value).pay.date
    return { key: 'salary', itemId: null, name: salaryName.value, yearly: false, line, when, date, hint: [when, mdd(date), accountName(store.settings.payAccountId)].filter(Boolean).join(' · '), receipts: receiptsFor(null), accountId: store.settings.payAccountId || null }
  }
  const it = itemOf(line.key)
  const when = it ? cycleText(it) : ''
  // a yearly income is a calendar date (the one that falls in this month's period); a monthly one is its day inside the period
  const date = line.date ?? dayOfYm(ym.value, line.day)
  return { key: line.key, itemId: line.key, name: line.name ?? '', yearly: it?.cycle === 'yearly', line, when, date, hint: [when, mdd(date), accountName(it?.accountId)].filter(Boolean).join(' · '), receipts: receiptsFor(line.key), accountId: it?.accountId ?? null }
}))
const extras = computed(() => income.value.extras)
const regularCount = computed(() => income.value.rows.filter((r) => r.expected > 0).length)
const confirmed = computed(() => rows.value.filter((r) => r.line.received !== null).length)
const waiting = computed(() => income.value.rows.filter((r) => r.received === null && r.expected > 0).length)
const receivedNote = computed(() => {
  const ex = extras.value.length ? t('income.extrasN', { n: extras.value.length }) : ''
  const head = waiting.value ? t('income.waiting', { n: waiting.value }) : t('income.gotAll', { n: confirmed.value })
  return [head, ex].filter(Boolean).join(' · ')
})
/** the latest date written among a row's receipts, for the line under the amount */
const gotDate = (r: Row) => r.receipts.map((x) => x.date).filter((d): d is string => !!d).sort().at(-1) ?? null
const markTip = (r: Row) => {
  if (r.line.received === null) return t('actual.markEst')
  const last = r.receipts.at(-1)
  const source = t(`actual.src.${last?.source ?? 'manual'}`)
  const date = gotDate(r)
  return date ? t('actual.markGotDate', { amount: fmtMoney(r.line.received), source, date: mdd(date) }) : t('actual.markGot', { amount: fmtMoney(r.line.received), source })
}

// ---------- the numbers and the bar ----------
const got = computed(() => rows.value.reduce((a, r) => a + (r.line.received ?? 0), 0) + income.value.extraSum)
const est = computed(() => rows.value.reduce((a, r) => a + (r.line.received === null ? r.line.expected : 0), 0))
const barParts = computed<RatioPart[]>(() => [
  { label: t('income.barGot'), amount: fmtMoney(got.value), value: got.value, tone: 'in' },
  { label: t('income.barEst'), amount: fmtMoney(est.value), value: est.value, tone: 'bal', color: 'var(--none)' },
])

// ---------- tabs ----------
const tab = incomeTab
const tabs = computed(() => [
  { id: 'got', label: t('income.tabGot') },
  { id: 'regular', label: t('income.tabRegular'), count: store.incomes.length + 1 },
  { id: 'diff', label: t('income.tabDiff') },
])

// ---------- regular incomes (salary first) ----------
// A yearly income's next month is the one that counts it: the month shown when its date lies in this month's period,
// else the month incomeAt's `later` names — the month number alone is another month under a pay or card basis
// (spec 018 S-4, review 6 finding 3).
const nextYm = (i: IncomeItem) => incomeNextYm(income.value, i.id, ym.value) ?? ym.value
const regular = computed(() => store.incomes.map((i) => ({
  item: i,
  hint: [cycleText(i), accountName(i.accountId), i.cycle === 'yearly' ? t('income.next', { ym: ymText(nextYm(i)) }) : ''].filter(Boolean).join(' · '),
})))

// ---------- the last six months ----------
const hist = computed(() => {
  const list = ymRange(addYm(ym.value, -5), 6).map((m) => ({ ym: m, d: incomeAt(store, m).diff }))
  const max = Math.max(1, ...list.map((b) => Math.abs(b.d)))
  return list.map((b) => {
    const label = monthLong(Number(b.ym.slice(5, 7)))
    return { ...b, label, text: b.d ? `${b.d > 0 ? '+' : ''}${moneyShort(b.d)}` : '0', tip: t('income.histTip', { month: label, amount: signed(b.d) }), h: `${Math.max(b.d ? 4 : 0, (Math.abs(b.d) / max) * 100)}%` }
  })
})
const histAria = computed(() => t('income.historyLabel', { list: hist.value.map((b) => `${b.label} ${b.text}`).join(', ') }))

// ---------- the info box ----------
const days = computed(() => [...rows.value].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map((r) => {
  const d = parseDate(r.date)
  return { r, day: d.getDate(), wd: weekdayShort(d), sub: r.accountId ? accountName(r.accountId) : t('income.box.toLeft') }
}))
const next = computed(() => incomeAt(store, addYm(ym.value, 1)))

// ---------- editors ----------
// undefined = closed, null = a new one
const incEdit = ref<IncomeItem | null | undefined>(undefined)
const salaryOpen = ref(false)
const extraEdit = ref<IncomeExtra | null | undefined>(undefined)
const newExtraDate = computed(() => {
  const today = localToday()
  // today in this month, else the first day of the month shown (of its period)
  return thisYm() === ym.value ? ymd(today) : periodOfYm(ym.value).start
})
const editRegular = (id: string | null) => {
  if (id === null) salaryOpen.value = true
  else incEdit.value = itemOf(id) ?? undefined
}

// Receipts: a row with none opens the actual-amount dialog; a row with some opens the list of that month's receipts for
// it, where each is changed in the dialog or another one added (several a month add up, spec 014 S-3).
interface RcRow { itemId: string | null; name: string; when: string }
const rcList = ref<RcRow | null>(null)
const act = ref<{ row: RcRow; of: ActualOf; back: boolean } | null>(null)
const rcRow = (r: Row): RcRow => ({ itemId: r.itemId, name: r.name, when: r.when })
const listed = computed(() => (rcList.value ? receiptsFor(rcList.value.itemId) : []))
const listedSum = computed(() => listed.value.reduce((a, r) => a + r.amount, 0))
const ofReceipt = (row: RcRow, receipt: IncomeReceipt | null): ActualOf => ({ kind: 'income', itemId: row.itemId, ym: ym.value, receipt })
function openRow(r: Row) {
  const row = rcRow(r)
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
  if (e?.back && receiptsFor(e.row.itemId).length) rcList.value = e.row
}
</script>

<template>
  <section class="inc">
    <div class="imain">
      <!-- the head, the three numbers and the bar (canvas NextIncome) -->
      <section class="card icard" :aria-label="t('income.summaryLabel', { month: monthName })" data-testid="income-summary">
        <header class="ph iph">
          <h1>{{ t('income.title') }}</h1>
          <MonthField v-model="ym" class="imonth" :aria-label="t('income.monthNav')" />
          <span class="ph-a">
            <button class="btn" type="button" @click="extraEdit = null"><Icon name="k-plus" :size="16" />{{ t('income.addExtra') }}</button>
            <button class="btn pri" type="button" @click="incEdit = null"><Icon name="k-plus" :size="16" />{{ t('income.add') }}</button>
          </span>
          <span class="pslot">
            <span v-tip="phaseTip" class="phase" :style="phase ? phaseColors(phaseNo) : undefined" tabindex="0" data-testid="income-phase">{{ phaseText }}</span>
            <span v-if="period" class="hint num" data-testid="income-period">{{ period }}</span>
          </span>
        </header>
        <KpiRow :n="3" :label="t('income.summaryLabel', { month: monthName })">
          <KpiTile icon="in" tone="in" :label="t('income.expected', { month: monthName })" :amount="fmtMoney(income.expected)" :sub="t('income.regularN', { n: regularCount })" data-kpi="expected" />
          <KpiTile icon="doc" tone="in" :label="t('income.received')" :amount="fmtMoney(income.total)" :sub="receivedNote" data-kpi="received" />
          <KpiTile icon="swap" tone="rest" :label="t('income.diffToLeft')" :amount="signed(income.diff)" data-kpi="diff">
            <RouterLink class="klink" to="/">{{ t('income.seeLeft', { month: monthName, amount: fmtMoney(left) }) }}</RouterLink>
          </KpiTile>
        </KpiRow>
        <RatioBar :parts="barParts" :label="t('income.barLabel', { month: monthName })" :height="20" />
      </section>

      <SubTabs v-model="tab" :tabs="tabs" :label="t('income.tabsLabel')" />

      <!-- 받은 돈: the month's table -->
      <section v-if="tab === 'got'" class="card tcard" :aria-label="t('income.monthLabel', { month: monthName })" data-testid="income-month">
        <div class="ch">
          <h2>{{ t('income.gotHead', { month: monthName }) }}</h2><span class="aux">{{ t('income.monthHint') }}</span>
          <span class="sp"></span><span class="aux num" data-testid="confirmed-n">{{ t('income.confirmedN', { n: confirmed, m: rows.length }) }}</span>
        </div>
        <div class="irow colh" aria-hidden="true">
          <span class="who">{{ t('income.colItem') }}</span>
          <span class="cols"><span>{{ t('income.colExpected') }}</span><span>{{ t('income.colReceived') }}</span><span>{{ t('income.colDiff') }}</span></span>
          <span class="st">{{ t('income.colState') }}</span>
          <span class="act"></span>
        </div>
        <div v-for="r in rows" :key="r.key" class="irow" :data-testid="`inc-row-${r.key}`">
          <span class="who">
            <span class="tile" :style="{ background: soft('in'), color: ink('in') }" aria-hidden="true"><Icon :name="r.key === 'salary' ? 'briefcase' : 'coins'" :size="18" /></span>
            <span class="wn"><span><b>{{ r.name }}</b> <span v-if="r.yearly" class="pill info">{{ t('income.yearlyPill') }}</span></span><small class="hint">{{ r.hint }}</small></span>
          </span>
          <span class="cols num">
            <span class="muted">{{ fmtMoney(r.line.expected) }}</span>
            <span class="gv"><b data-testid="received">{{ r.line.received === null ? '—' : fmtMoney(r.line.received) }}</b><small class="hint">{{ gotDate(r) ? mdd(gotDate(r)!) : ' ' }}</small></span>
            <span :class="tone(r.line.diff)" data-testid="diff">{{ r.line.received === null ? '—' : signed(r.line.diff) }}</span>
          </span>
          <span class="st"><Marker :state="r.line.received === null ? 'est' : 'ok'" :name="r.name" :tip="markTip(r)" /></span>
          <span class="act">
            <IconButton icon="receipt" :variant="r.line.received === null ? 'pri' : 'plain'" :label="r.line.received === null ? t('actual.writeName', { name: r.name }) : t('actual.fixName', { name: r.name })" @click="openRow(r)" />
          </span>
        </div>
        <div v-for="x in extras" :key="x.id" class="irow" :data-testid="`inc-extra-${x.id}`">
          <span class="who">
            <span class="tile" :style="{ background: soft('in'), color: ink('in') }" aria-hidden="true"><Icon name="gift" :size="18" /></span>
            <span class="wn"><span><b>{{ x.name }}</b> <span class="pill mute">{{ t('income.extraPill') }}</span></span><small class="hint">{{ mdd(x.date) }} · {{ t('income.once') }}</small></span>
          </span>
          <span class="cols num"><span class="subtle">—</span><span class="gv"><b>{{ fmtMoney(x.amount) }}</b><small class="hint"> </small></span><span :class="tone(x.amount)">{{ signed(x.amount) }}</span></span>
          <span class="st"><Marker state="ok" :name="x.name" :tip="t('income.extraMark')" /></span>
          <span class="act"><IconButton icon="pencil" :label="t('income.fixName', { name: x.name })" @click="extraEdit = x" /></span>
        </div>
        <div class="irow tot" data-testid="inc-total">
          <b class="who">{{ t('income.total') }}</b>
          <span class="cols num"><span class="muted">{{ fmtMoney(income.expected) }}</span><b>{{ fmtMoney(income.total) }}</b><b :class="tone(income.diff)">{{ signed(income.diff) }}</b></span>
          <span class="st"></span>
          <span class="act"></span>
        </div>
        <div class="cfoot">
          <button class="btn sm" type="button" @click="extraEdit = null"><Icon name="k-plus" :size="16" />{{ t('income.writeExtra') }}</button>
          <span class="hint">{{ t('income.footHint') }}</span>
        </div>
      </section>

      <!-- 정기 수입 -->
      <section v-if="tab === 'regular'" class="card tcard" :aria-label="t('income.regularTitle')" data-testid="income-regular">
        <div class="ch"><h2>{{ t('income.regularTitle') }}</h2><span class="sp"></span><button class="btn sm" type="button" @click="incEdit = null"><Icon name="k-plus" :size="16" />{{ t('income.regularAdd') }}</button></div>
        <div class="lrow" data-testid="reg-salary">
          <span class="tile" :style="{ background: soft('in'), color: ink('in') }" aria-hidden="true"><Icon name="briefcase" :size="18" /></span>
          <span class="lw"><b>{{ salaryName }}</b><small class="hint">{{ [t('income.monthly', { day: store.settings.payDay }), accountName(store.settings.payAccountId)].filter(Boolean).join(' · ') }}</small></span>
          <b class="num amt">{{ fmtMoney(store.settings.netPay) }}</b>
          <IconButton icon="pencil" :label="t('income.fixName', { name: salaryName })" @click="editRegular(null)" />
        </div>
        <div v-for="r in regular" :key="r.item.id" class="lrow" :data-testid="`reg-${r.item.id}`">
          <span class="tile" :style="{ background: soft('in'), color: ink('in') }" aria-hidden="true"><Icon name="coins" :size="18" /></span>
          <span class="lw"><span><b>{{ r.item.name }}</b> <span v-if="r.item.cycle === 'yearly'" class="pill info">{{ t('income.yearlyPill') }}</span></span><small class="hint">{{ r.hint }}</small></span>
          <b class="num amt">{{ fmtMoney(r.item.amount) }}</b>
          <IconButton icon="pencil" :label="t('income.fixName', { name: r.item.name })" @click="editRegular(r.item.id)" />
        </div>
      </section>

      <!-- 예상과의 차이: the last six months -->
      <section v-if="tab === 'diff'" class="card tcard hist" :aria-label="t('income.historyTitle')" data-testid="income-history">
        <div class="ch"><h2>{{ t('income.historyTitle') }}</h2><span class="aux">{{ t('income.historyHint') }}</span></div>
        <div class="bars" role="group" :aria-label="histAria">
          <div v-for="b in hist" :key="b.ym" v-tip="b.tip" class="bc" :class="{ now: b.ym === ym }" tabindex="0" role="img" :aria-label="b.tip">
            <div class="up"><template v-if="b.d > 0"><b class="num plus">{{ b.text }}</b><span class="bar pos" :style="{ height: b.h }"></span></template></div>
            <div class="dn"><template v-if="b.d < 0"><span class="bar neg" :style="{ height: b.h }"></span><b class="num minus">{{ b.text }}</b></template><b v-else-if="b.d === 0" class="num subtle">0</b></div>
            <span class="ml">{{ b.label }}</span>
          </div>
        </div>
        <div class="klegend hleg"><span><i class="sw pos" aria-hidden="true"></i>{{ t('income.histUp') }}</span><span><i class="sw neg" aria-hidden="true"></i>{{ t('income.histDown') }}</span></div>
        <p class="cfoot hint">{{ t('income.historyNote') }}</p>
      </section>
    </div>

    <!-- the info box: shows only (spec 019 S-6) -->
    <InfoBox class="ibox" :title="t('income.box.title', { month: monthName })" :hint="t('income.desc')">
      <InfoSection :title="t('income.box.days')">
        <template #right><span class="hint">{{ t('income.box.count', { n: days.length }) }}</span></template>
        <div v-for="d in days" :key="d.r.key" class="drow">
          <span class="dd"><b class="num">{{ d.day }}</b><small>{{ d.wd }}</small></span>
          <span class="grow dn"><b>{{ d.r.name }}</b><small class="hint">{{ d.sub }}</small></span>
          <b class="num">{{ fmtMoney(d.r.line.received ?? d.r.line.expected) }}</b>
          <Marker :state="d.r.line.received === null ? 'est' : 'ok'" :name="d.r.name" :tip="markTip(d.r)" />
        </div>
      </InfoSection>
      <InfoSection :title="t('income.box.leftTitle')">
        <template #right><RouterLink to="/" class="slink">{{ t('income.box.seeHome') }}</RouterLink></template>
        <b class="num big" :class="tone(income.diff)" data-testid="box-diff">{{ signed(income.diff) }}</b>
        <small class="hint num">{{ t('income.box.leftHint', { month: monthName, amount: fmtMoney(left) }) }}</small>
      </InfoSection>
      <InfoSection :title="t('income.box.next', { month: monthLong(Number(addYm(ym, 1).slice(5, 7))) })">
        <template #right><span class="hint">{{ t('income.box.nextHint', { n: next.rows.filter((r) => r.expected > 0).length }) }}</span></template>
        <b class="num big">{{ fmtMoney(next.expected) }}</b>
      </InfoSection>
      <template #foot><span class="hint">{{ t('income.box.foot') }}</span></template>
    </InfoBox>

    <IncomeEditor v-if="incEdit !== undefined" :initial="incEdit" :month="month" @close="incEdit = undefined" />
    <SalaryEditor v-if="salaryOpen" @close="salaryOpen = false" />
    <ExtraIncomeEditor v-if="extraEdit !== undefined" :initial="extraEdit" :date="newExtraDate" @close="extraEdit = undefined" />
    <ActualDialog v-if="act" :key="act.of.kind === 'income' ? act.of.receipt?.id ?? 'new' : 'x'" :of="act.of" :name="act.row.name" :when="act.row.when" @close="actClosed" />
    <EditSheet
      v-if="rcList" :title="t('income.receipt.title', { name: rcList.name, month: monthName })" :desc="t('income.receipt.listDesc')"
      hide-save :cancel-label="t('common.close')" @cancel="rcList = null"
    >
      <ul class="rcl" data-testid="receipt-list">
        <li v-for="r in listed" :key="r.id">
          <span class="rw"><b class="num">{{ fmtMoney(r.amount) }}</b><small class="hint">{{ r.date ? fmtDate(r.date) : t('income.receipt.noDate') }} · {{ t(`actual.src.${r.source ?? 'manual'}`) }}<template v-if="r.note"> · {{ r.note }}</template></small></span>
          <IconButton icon="pencil" :label="t('income.receipt.editName', { amount: fmtMoney(r.amount) })" @click="openReceipt(r)" />
        </li>
      </ul>
      <div class="rcf">
        <b class="num">{{ t('income.receipt.sum', { amount: fmtMoney(listedSum) }) }}</b>
        <button class="btn sm" type="button" @click="openReceipt(null)"><Icon name="k-plus" :size="16" />{{ t('income.receipt.add') }}</button>
      </div>
    </EditSheet>
  </section>
</template>

<style scoped>
.inc{display:flex;flex-wrap:wrap;align-items:flex-start;gap:20px}
.imain{flex:1 1 560px;min-width:0;display:flex;flex-direction:column;gap:12px}
.imain > :deep(.subtabs-w){margin-bottom:0}
.ibox{flex:0 1 360px;position:sticky;top:16px}
@media (min-width:761px){.ibox{top:calc(var(--topbar-h) + 16px);max-height:calc(100dvh - var(--topbar-h) - 32px);overflow-y:auto;scrollbar-width:thin}}
@media (max-width:1100px){.ibox{position:static}}
.plus{color:var(--in-text)}
.minus{color:var(--neg-text)}
.subtle{color:var(--subtle)}
.big{font-size:22px;font-weight:800;letter-spacing:-.02em}
/* the head card (kit NextIncome: the same head as 현황's) */
.icard{display:flex;flex-direction:column;gap:12px;padding:16px;box-shadow:var(--shadow-hero)}
.iph{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0}
.iph h1{margin:0;font-size:20px;font-weight:700;letter-spacing:-.02em}
.iph .imonth.mp.fix{display:inline-flex;width:312px;flex:0 1 312px}
.ph-a{display:flex;gap:8px;margin-left:auto}
.ph-a .btn{height:32px;padding:0 10px;font-size:13px}
/* the phase chip and the month's dates on a row of their own: a long name ends in … (whole in the tooltip), nothing moves */
.pslot{flex:1 1 100%;display:flex;align-items:center;gap:10px;min-width:0;height:30px}
.phase{display:block;flex:0 1 auto;min-width:140px;max-width:100%;height:30px;padding:0 10px;border-radius:15px;background:var(--fill);color:var(--text-2);font-size:13px;font-weight:700;line-height:30px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
.pslot .hint{flex:none;font-size:12px;white-space:nowrap}
.klink{grid-column:1 / -1;flex:1 1 100%;font-size:12px;font-weight:600;color:var(--primary-text);text-decoration:none}
.klink:hover{text-decoration:underline}
/* the tab cards */
.tcard{display:flex;flex-direction:column;min-width:0}
.ch{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;padding:14px 16px;border-bottom:1px solid var(--divider)}
.ch h2{margin:0;font-size:15px;font-weight:700}
.ch .aux{font-size:12px;color:var(--subtle)}
.ch .sp,.grow{flex:1;min-width:0}
.tile{flex:none;width:36px;height:36px;border-radius:8px;display:grid;place-items:center}
/* the month's table: amounts in fixed columns, the marker in its 64px slot, the button in its own: nothing moves */
.irow{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-height:66px;padding:10px 12px 10px 16px;border-bottom:1px solid var(--divider)}
.irow .who{flex:1 1 200px;min-width:0;display:flex;align-items:center;gap:12px}
.irow .wn{min-width:0;display:flex;flex-direction:column;gap:2px}
.irow .wn b{font-weight:600;color:var(--muted);overflow-wrap:anywhere}
.irow .wn small{overflow-wrap:anywhere}
.irow .cols{display:grid;grid-template-columns:110px 130px 96px;gap:12px;text-align:right;align-items:center}
.irow .gv{display:flex;flex-direction:column;align-items:flex-end}
.irow .gv b{font-size:16px;font-weight:800;white-space:nowrap}
.irow .gv small{font-size:11px;min-height:14px}
.irow .st{width:64px;flex:none;display:flex}
.irow .act{width:40px;flex:none;display:flex;justify-content:flex-end}
.irow.colh{min-height:0;padding-top:8px;padding-bottom:8px;background:var(--surface-2);color:var(--subtle);font-size:12px}
.irow.tot{min-height:0;background:var(--surface-2)}
.cfoot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0;padding:12px 16px}
.cfoot .hint{font-size:12px}
/* regular incomes */
.lrow{display:flex;align-items:center;gap:12px;min-height:66px;padding:10px 12px 10px 16px;border-bottom:1px solid var(--divider)}
.lrow:last-child{border-bottom:0}
.lw{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.lw b{font-weight:600;color:var(--muted);overflow-wrap:anywhere}
.amt{font-size:18px;font-weight:800;white-space:nowrap}
/* the six months (the kit's chart: bars with a drawn tooltip and a legend) */
.bars{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;padding:16px 18px 8px;min-height:220px}
.bc{display:grid;grid-template-rows:1fr 1fr auto;text-align:center;font-size:12px;min-width:0;outline:none;border-radius:4px}
.bc:focus-visible{box-shadow:0 0 0 2px var(--primary-text)}
.bc .up{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;border-bottom:1px solid var(--border-strong)}
.bc .dn{display:flex;flex-direction:column;justify-content:flex-start;align-items:center;gap:4px;padding-top:4px}
.bc .up b,.bc .dn b{white-space:nowrap}
.bc .bar{width:60%;display:block}
.bc .bar.pos{background:var(--in);border-radius:2px 2px 0 0}
.bc .bar.neg{background:var(--warn);border-radius:0 0 2px 2px}
.bc:hover .bar{filter:brightness(1.1)}
.bc .ml{padding-top:6px;color:var(--muted)}
.bc.now .ml{color:var(--text);font-weight:600}
.hleg{padding:0 18px 8px}
.hleg .sw.pos{background:var(--in)}
.hleg .sw.neg{background:var(--warn)}
.hist .cfoot{border-top:1px solid var(--border)}
/* the info box */
.drow{display:flex;align-items:center;gap:10px;min-height:44px;font-size:13px}
.drow + .drow{border-top:1px dashed var(--divider)}
.dd{flex:none;width:28px;display:flex;flex-direction:column;align-items:center;line-height:1.1}
.dd b{font-size:16px;font-weight:800}
.dd small{font-size:11px;color:var(--subtle)}
.dn{display:flex;flex-direction:column}
.dn b{font-weight:600;overflow-wrap:anywhere}
.drow > b.num{white-space:nowrap;font-size:14px;font-weight:800}
.slink{font-size:12px;font-weight:600;color:var(--primary-text);text-decoration:none;white-space:nowrap}
.slink:hover{text-decoration:underline}
/* the receipts of a row */
.rcl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.rcl li{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--divider)}
.rw{flex:1;min-width:0;display:flex;flex-direction:column}
.rcf{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:4px}
@media (max-width:760px){
  .inc{gap:12px}
  .ibox{flex:1 1 100%}
  .icard{padding:12px}
  .iph .imonth.mp.fix{flex:1 1 100%;width:100%}
  .ph-a{margin-left:0}
  .pslot{order:2}
  .phase{flex:1 1 0;min-width:96px}
  .irow{padding:10px 12px}
  .irow .cols{grid-template-columns:repeat(3,minmax(0,1fr));flex:1 1 100%;order:3}
  .irow.colh{display:none}
  .lrow{padding:10px 12px}
  .bars{gap:6px;padding:12px 12px 8px}
}
</style>
