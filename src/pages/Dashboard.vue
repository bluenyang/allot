<script setup lang="ts">
import { computed, defineAsyncComponent, onActivated, onBeforeUnmount, ref, watch } from 'vue'
import SubTabs from '../components/SubTabs.vue'
import EditSheet from '../components/EditSheet.vue'
import Sheet from '../components/Sheet.vue'
import Icon from '../components/Icon.vue'
import IconButton from '../components/ui/IconButton.vue'
import MonthField from '../components/ui/MonthField.vue'
import KpiRow from '../components/ui/KpiRow.vue'
import KpiTile from '../components/ui/KpiTile.vue'
import RatioBar, { type RatioPart } from '../components/ui/RatioBar.vue'
import Marker from '../components/ui/Marker.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import InfoBox from '../components/ui/InfoBox.vue'
import InfoSection from '../components/ui/InfoSection.vue'
import { ink, mark, markStep, phaseColors, soft, type Tone } from '../components/ui/tone'
import HomeDetail, { type HomeSel } from '../components/home/HomeDetail.vue'
import { flowTo, mdShort, signed, useHome } from '../components/home/useHome'
import { pricedSettings, saveItem, store, subName } from '../lib/store'
import { useEditor } from '../lib/useEditor'
import { notReady, view } from '../lib/view'
import { monthBasis, periodLabel, periodOfYm, ymOfDay } from '../lib/month'
import { homeBar } from '../lib/home'
import { barColor, barName, BAR_TONE } from '../lib/flow-look'
import { kindDetail, roundSuffix } from '../lib/labels'
import { fmtDate, fmtMoney } from '../lib/display'
import { monthLong, monthShort, shareText, weekdayShort } from '../lib/format'
import { t, lang, type MessageKey } from '../i18n'
import { offDays } from '../lib/holidays-lazy'
import { whenShort } from '../lib/event-when'
import { vTip } from '../lib/tooltip'
import { downloadCsv, wonCell, type CsvCell } from '../lib/csv'
import {
  addYm, barKeyOf, cardBillsIn, leftoverAfterTransfer, monthMoney, needsHolidays, parseDate, paysAfter31, phaseNumbers, upcomingPayments, upcomingSpendRounds, ymd, ymRange,
} from '../lib/calc'
import {
  canUndo, changed, decide, fieldName, listFor, loadProposals, money, proposals, proposalTitle, rowFields, rowLabel, rowTitle, shown, summary, tableName, undo, when, worded,
  type Proposal,
} from '../lib/proposals'
import { localToday } from '../lib/now'
import type { ActualOf } from '../lib/actuals'
import { useRouter } from 'vue-router'

const AddRecord = defineAsyncComponent(() => import('../components/AddRecordModal.vue'))
const ActualDialog = defineAsyncComponent(() => import('../components/ActualDialog.vue'))

// 현황 (spec 019 S-13, S-14; the canvas board NextHome): the head (month, phase, CSV, 기록 추가), four numbers —
// 들어옴 − 보냄 − 빠짐 = 여유 — with the bar of where the money goes, the underline tabs 이번 달 / AI 제안 / 예정 /
// 확인할 것, and the info box on the right (할 일, 곧 나가는 돈, 다가오는 일정; a chosen number shows what makes it).
// Every item of the page before 0.1.10 keeps a place here (the parity list of S-13): the income lines are in the
// 들어옴 box, the 나갈 돈 lines are the 이번 달 rows and the 보냄 box, 여유 어디에 둘까 is the 여유 box, the payments,
// the leftover after the transfer and the plan changes are on 예정. The money is `monthMoney` (src/lib/home.ts).
const now = localToday()
const router = useRouter()
const ym = computed({ get: () => view.ym, set: (v: string) => { if (v) view.ym = v } })
const year = computed(() => Number(view.ym.slice(0, 4)))
const month = computed(() => Number(view.ym.slice(5, 7)))
const h = useHome(ym)
const fig = h.fig
const dist = h.dist
const dates = h.dates
const monthName = computed(() => (lang.value === 'en' ? monthLong(month.value) : month.value))
const monthTitle = computed(() => t('dashboard.monthText', { year: year.value, month: monthName.value }))
// the dates the month stands for, shown next to its name when the basis is not the calendar (spec 018 S-3)
const period = computed(() => periodLabel(ym.value))
const isNow = computed(() => ym.value === ymOfDay(ymd(now)))
// the phase chip reads as 돈의 흐름's ('1단계 이름', kit `curPh`) and takes its colour by the number
const phaseNo = computed(() => (dist.value.phase ? phaseNumbers(store.phases)[dist.value.phase.id] ?? 0 : 0))
const phaseText = computed(() => (dist.value.phase ? t('flow.phaseChip', { n: phaseNo.value, name: dist.value.phase.name }) : t('shell.outOfPhase')))
// the chip's tooltip: its whole text (the chip has a fixed slot and may end in …, A-79, A-84) and the month's dates
const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))

// ---------- the four numbers and the bar (S-13, S-14) ----------
const sel = ref<HomeSel | ''>('')
const pick = (k: HomeSel) => { sel.value = sel.value === k ? '' : k }
interface Kpi { k: HomeSel; icon: string; tone: Tone; op: string; label: string; amount: string; sub?: string; parts?: string[]; bad?: boolean; subWarn?: boolean }
const kpis = computed<Kpi[]>(() => {
  const f = fig.value
  const waiting = h.salary.value.received === null
  const diff = h.income.value.diff
  const inSub = waiting ? t('dashboard.home.kpi.inWait') : diff === 0 ? t('dashboard.home.kpi.asExpected') : t('dashboard.home.vsExpected', { amount: signed(diff) })
  return [
    { k: 'inc', icon: 'in', tone: 'in', op: '', label: t('dashboard.home.kpi.in'), amount: fmtMoney(f.in), sub: inSub, subWarn: waiting },
    { k: 'send', icon: 'out', tone: 'out', op: '−', label: t('dashboard.home.kpi.send'), amount: fmtMoney(f.send), sub: t('dashboard.home.kpi.sendSub', { day: Number(dates.value.transfer.date.slice(8)), n: h.sends.value.length }) },
    { k: 'out', icon: 'receipt', tone: 'spend', op: '−', label: t('dashboard.home.kpi.out'), amount: fmtMoney(f.out), sub: t('dashboard.home.kpi.outSub', { n: h.outs.value.length + h.payOuts.value.length }) },
    { k: 'rest', icon: 'wallet', tone: f.short ? 'warn' : 'rest', op: '=', label: t('dashboard.home.kpi.rest'), amount: fmtMoney(f.rest), bad: f.short,
      parts: [t('dashboard.home.kpi.left', { amount: fmtMoney(f.left) }), t('dashboard.home.kpi.spent', { amount: f.out ? `−${fmtMoney(f.out)}` : fmtMoney(0) })] },
  ]
})
const kpiAria = (k: Kpi) => t('dashboard.home.kpi.aria', { label: k.label, amount: k.amount, sub: (k.parts ?? [k.sub ?? '']).join(', ') })
// the bar by label (rc2-10 item 3, spec 019 S-25): the same parts, names and colours as 돈의 흐름's
const barParts = computed<RatioPart[]>(() => homeBar(h.money.value).map((p) => {
  const name = barName(p.key)
  const more = p.key === 'spend' && fig.value.out > 0 ? t('dashboard.home.barSpendTip', { amount: fmtMoney(fig.value.out) }) : undefined
  // RatioBar adds the share (shareText) after the tip: '생활 ₩560,000 · 19%'
  return { label: name, amount: fmtMoney(p.value), value: p.value, tone: BAR_TONE[p.key], color: barColor(p.key), tip: `${name} ${fmtMoney(p.value)}`, more }
}))
const barLabel = computed(() => t('dashboard.home.barLabel', { month: monthShort(month.value), list: barParts.value.map((p) => `${p.label} ${p.amount}`).join(', ') || '—' }))

// ---------- phone: the chosen number opens in a bottom sheet ----------
const phoneMq = window.matchMedia('(max-width: 760px)')
const phone = ref(phoneMq.matches)
const onMq = () => { phone.value = phoneMq.matches }
phoneMq.addEventListener('change', onMq)
onBeforeUnmount(() => phoneMq.removeEventListener('change', onMq))
const sheetOpen = computed({ get: () => phone.value && !!sel.value, set: (o: boolean) => { if (!o) sel.value = '' } })
const boxKey = (k: HomeSel) => `dashboard.home.box.${k}Title` as MessageKey
const sheetTitle = computed(() => (sel.value ? t(boxKey(sel.value)) : ''))

// ---------- payments (예정 tab and 곧 나가는 돈) ----------
// What is due in the next 31 days: subscription charges and the rounds of one-off spendings (spec 011 S-8), by date.
interface Pay { key: string; date: Date; name: string; sub: string; krw: number; dday: number; icon: string }
const pays = computed<Pay[]>(() => [
  ...upcomingPayments(store.subscriptions, store.planChanges, pricedSettings(), now, 31).map((p) => ({ key: p.sub.id + p.date.getTime(), date: p.date, name: p.sub.name, sub: p.sub.plan || '—', krw: p.krw, dday: p.dday, icon: 'repeat' })),
  ...upcomingSpendRounds(store.spendings, now, 31).map((d) => ({ key: `${d.spending.id}-${d.round.no}`, date: d.date, name: d.spending.name, sub: roundSuffix(d.spending, d.round) || t('dashboard.spendOne'), krw: d.krw, dday: d.dday, icon: 'receipt' })),
].sort((a, b) => a.date.getTime() - b.date.getTime()))
const paysSum = computed(() => pays.value.reduce((a, p) => a + p.krw, 0))
const soon = computed(() => pays.value.filter((p) => p.dday <= 7))
const later = computed(() => paysAfter31(store.subscriptions, store.planChanges, pricedSettings(), now))
// The closest payment when nothing falls in the next 31 days.
const nearest = computed(() => (pays.value.length ? null : upcomingPayments(store.subscriptions, store.planChanges, pricedSettings(), now, 800)[0] ?? null))

// Holidays for the day shift: the month before and after are needed too (a shift moves at most 31 days).
const off = computed<ReadonlySet<string>>(() => {
  if (!needsHolidays(store.settings, store.schedules)) return new Set()
  return offDays(store.holidaySets, `${addYm(ym.value, -2)}-01`, `${addYm(ym.value, 3)}-01`) ?? new Set()
})
const moved = (s: 'before' | 'after' | null) => (s === 'before' ? t('dashboard.movedBefore') : s === 'after' ? t('dashboard.movedAfter') : '')
/** The note after a monthly date: moved, or no business day within the limit (review 2, F3). */
const note = (x: { shifted: 'before' | 'after' | null; unresolved?: true }) =>
  x.unresolved ? ` (${t('calendar.noBizDay')})` : x.shifted === 'before' ? ` (${t('calendar.before')})` : x.shifted === 'after' ? ` (${t('calendar.after')})` : ''
const md = (s: string) => { const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})` }
/**
 * The cards' own bills this month's money pays (rc2-10 item 1, S-28: the data's dates, never the settings' day alone): the
 * nearest in the head, every card with its date in the tooltip. No card, no item.
 */
const cardBills = computed(() => cardBillsIn(store.cards, ym.value, store.settings, monthBasis.value))
const cardBillsTip = computed(() => [t('dashboard.cardBillsTip'), ...cardBills.value.map(({ card, at }) => t('dashboard.cardBillLine', { name: card.name, date: md(at.date) }) + note(at))].join('\n'))
// "이체 후 남는 금액" (D-9): this transfer minus the payments until the next transfer.
const left = computed(() => leftoverAfterTransfer(store, ym.value, off.value, store.spendings))

// ---------- 이번 달: the transfer rows, the split, the trend ----------
const pct = (n: number) => (fig.value.in > 0 ? shareText(n, fig.value.in) : '—')
const share = (n: number) => (fig.value.in > 0 ? `${Math.min(100, Math.max(0, (n / fig.value.in) * 100))}%` : '0%')
const restNote = computed(() => {
  const d = dist.value
  const amt = fmtMoney(fig.value.rest)
  if (fig.value.short) return t('dashboard.home.restNoteShort', { amount: amt })
  return d.remainderTarget ? t('dashboard.home.restNoteTo', { amount: amt, name: d.remainderTarget.name }) : t('dashboard.home.restNotePay', { amount: amt })
})
// Six months ahead: subscription monthly total with scheduled plan changes.
const trend = computed(() => ymRange(ym.value, 6).map((m) => {
  const x = monthMoney(store, m).transfer
  return { ym: m, v: x.monthlySum + x.yearlyMonthly }
}))
const trendMax = computed(() => Math.max(1, ...trend.value.map((x) => x.v)))
const trendLast = computed(() => trend.value.at(-1)!.ym)

// ---------- 예정 and 확인할 것 ----------
const tab = ref('month')
const horizon = computed(() => addYm(ym.value, 9))
const nextChanges = computed(() =>
  // a change belongs to the month whose period holds its date
  store.planChanges.filter((c) => c.effective && ymOfDay(c.effective) >= ym.value).sort((a, b) => (a.effective! < b.effective! ? -1 : 1)),
)
const undated = computed(() => store.planChanges.filter((c) => !c.effective))
// an event's `when` is a saved month name: it is compared as a name (spec 018 S-4)
const nextEvents = computed(() => store.events.filter((e) => e.state !== 'done' && e.when.slice(0, 7) <= horizon.value))
const openChecks = computed(() => store.checks.filter((c) => !c.done).length)
const tabs = computed(() => [
  { id: 'month', label: t('dashboard.tabMonth') },
  { id: 'pending', label: t('dashboard.tabAi'), count: store.pendingProposals, signal: true },
  { id: 'next', label: t('dashboard.tabNext'), count: pays.value.length + nextChanges.value.length + nextEvents.value.length },
  { id: 'checks', label: t('dashboard.checks'), count: openChecks.value },
])

/**
 * A change of the monthly cost (review rc2-r1 F-5): more is spending (its ink); less is no 들어옴, so it stays in the
 * plain ink. The arrow says which way it went.
 */
const deltaStyle = (d: number) => (d > 0 ? { color: ink('spend') } : undefined)

function changeDelta(id: string, eff: string) {
  // Same month's spendings on both sides: only the monthly sums are compared here, and they do not carry spendings.
  const m = ymOfDay(eff)
  const before = monthMoney({ ...store, planChanges: store.planChanges.filter((c) => c.id !== id) }, m).transfer
  const after = monthMoney(store, m).transfer
  return (after.monthlySum + after.yearlyMonthly) - (before.monthlySum + before.yearlyMonthly)
}
// The first dated plan change inside the six months shown: the note under the trend bars.
const trendChange = computed(() => {
  const c = nextChanges.value.find((x) => ymOfDay(x.effective!) <= trendLast.value)
  if (!c) return null
  return { when: mdShort(c.effective!), name: subName(c.subId), plan: c.to.plan ?? '', delta: changeDelta(c.id, c.effective!) }
})
const chkEd = useEditor('checks', () => ({ id: '', text: '', done: false }), (c) => (!c.text.trim() ? t('dashboard.needDetails') : null))

// 기록 추가 (the header button and the 확인할 것 "+ 확인할 것"): the modal opens on a record type.
const adding = ref<'todo' | 'event' | 'sub' | null>(null)

// AI 제안 tab: the waiting proposals, loaded when the tab opens.
watch(tab, (v) => { if (v === 'pending') void loadProposals() })
onActivated(() => { if (tab.value === 'pending') void loadProposals() })
const cards = computed(() => listFor('waiting'))
/** The rows a proposal card lists: each changed field, each added or removed row, and what it does to this month's transfer and remainder. */
function diffRows(p: Proposal) {
  const out: { k: string; from: string; to: string }[] = []
  for (const c of p.preview.rows) {
    if (c.op === 'update') {
      for (const f of rowFields(c)) out.push({ k: `${tableName(c.table)} · ${rowLabel(c) || fieldName(f.k, c.table)}${rowLabel(c) ? ` · ${fieldName(f.k, c.table)}` : ''}`, from: worded(f.k, f.b, c.before, c.table), to: worded(f.k, f.a, c.after, c.table) })
    } else out.push({ k: rowTitle(c), from: '', to: '' })
  }
  const m = p.preview.months[0]
  if (m) {
    const mon = monthShort(Number(m.month.slice(5)))
    if (changed(m.transferKrw)) out.push({ k: t('dashboard.propTransfer', { month: mon }), from: money(m.transferKrw.before), to: money(m.transferKrw.after) })
    const r = m.distribution.find((x) => x.kind === 'remainder')
    if (r && changed(r.amountKrw)) out.push({ k: t('dashboard.propRemainder', { month: mon, name: r.name }), from: money(r.amountKrw.before), to: money(r.amountKrw.after) })
  }
  return out
}
const cardMeta = (p: Proposal) => t('pending.meta', { key: p.keyName, at: when(p.createdAt), summary: summary(p) })
const wcls = (d: Date) => (d.getDay() === 6 ? 'sat' : d.getDay() === 0 ? 'sun' : '')

// ---------- 월급 받은 금액 (spec 020 R-5): the actual-amount dialog for the salary of the month shown ----------
// The month's one receipt is changed in it, a new one written when there is none; with several the income page's list
// holds them (it is where one of them is changed or another added).
const salaryAct = ref<ActualOf | null>(null)
const salaryReceipts = computed(() => store.incomeReceipts.filter((r) => r.itemId === null && r.ym === ym.value))
function openSalary() {
  if (salaryReceipts.value.length > 1) return void router.push('/income')
  salaryAct.value = { kind: 'income', itemId: null, ym: ym.value, receipt: salaryReceipts.value[0] ?? null }
}

// ---------- 할 일 (the info box, S-14 '여유 부족') ----------
interface Todo { key: string; title: string; sub: string; btn: string; to?: string; go?: () => void }
const todos = computed<Todo[]>(() => {
  const out: Todo[] = []
  if (h.salary.value.received === null && ym.value <= ymOfDay(ymd(now))) {
    out.push({ key: 'salary', title: t('dashboard.home.todo.salary'), sub: t('dashboard.home.todo.salarySub', { date: mdShort(dates.value.pay.date) }), btn: t('dashboard.home.todo.write'), go: openSalary })
  }
  if (store.pendingProposals > 0) out.push({ key: 'ai', title: t('dashboard.home.todo.ai', { n: store.pendingProposals }), sub: t('dashboard.home.todo.aiSub'), btn: t('dashboard.home.todo.see'), go: () => { tab.value = 'pending' } })
  if (openChecks.value > 0) out.push({ key: 'checks', title: t('dashboard.home.todo.checks', { n: openChecks.value }), sub: store.checks.find((c) => !c.done)!.text, btn: t('dashboard.home.todo.see'), go: () => { tab.value = 'checks' } })
  if (fig.value.short) out.push({ key: 'short', title: t('dashboard.home.todo.short'), sub: t('dashboard.home.todo.shortSub', { amount: fmtMoney(-fig.value.rest) }), btn: t('dashboard.home.todo.see'), go: () => { sel.value = 'rest' } })
  return out
})

// ---------- 내보내기 (spec 013 S-17): the shown month's summary as CSV ----------
// Distribution rows (target, kind, amount), the subscription transfer, the remainder (and its split), then the
// month's subscription payments (the ones dated in it) and the spending rounds it counts (date, name, amount) in date order.
function exportCsv() {
  const m = ym.value
  const H = (k: string) => t(`dashboard.csv.${k}` as MessageKey)
  const d = dist.value
  const xferDay = dates.value.transfer.date
  const rows: CsvCell[][] = [[H('section'), H('name'), H('kind'), H('date'), H('amount')]]
  // the kind column says how the amount is found, as the screen's line does (rc2-16c: by the amount mode, not the label)
  const lineOf = (key: string) => h.sends.value.find((x) => x.key === key)?.sub
  for (const r of d.rows) rows.push([H('secDist'), r.name, (r.kind === 'remainder' ? '' : lineOf(r.key)) || r.detail || kindDetail(r.kind), xferDay, wonCell(r.amount)])
  const subsTarget = store.targets.find((x) => x.kind === 'subscriptions')?.name ?? t('subscriptions.transferName')
  rows.push([H('secTransfer'), subsTarget, t('calendar.kind.transfer'), xferDay, wonCell(h.xfer.value.transfer)])
  if (d.remainderTarget) {
    rows.push([H('secRemainder'), d.remainderTarget.name, kindDetail('remainder'), xferDay, wonCell(d.remainder)])
    for (const x of h.split.value) rows.push([H('secSplit'), x.name, '', xferDay, wonCell(x.amount)])
  } else rows.push([H('secRemainder'), h.spare.value < 0 ? t('dashboard.short') : t('dashboard.spare'), '', xferDay, wonCell(h.spare.value)])
  // the charges and rounds dated in the month's period (the calendar month with the calendar basis)
  const p = periodOfYm(m)
  const first = parseDate(p.start)
  const days = Math.round((parseDate(p.end).getTime() - first.getTime()) / 86_400_000)
  const due: { date: string; row: CsvCell[] }[] = []
  for (const x of upcomingPayments(store.subscriptions, store.planChanges, pricedSettings(), first, days)) {
    if (ymOfDay(ymd(x.date)) === m) due.push({ date: ymd(x.date), row: [H('secPay'), x.sub.name, H('kindSub'), ymd(x.date), wonCell(x.krw)] })
  }
  // every round the month counts (paid or to pay; not merged, not a cancelled spending's open round): the rounds its
  // left over and transfer take (calc monthOutgo). A card bill counts with the pay before it (spec 018 S-5), so its date
  // may lie after the month's period.
  for (const { spending: s, round: r } of h.spend.value.items) {
    due.push({ date: r.date, row: [H('secRound'), s.name, roundSuffix(s, r) || t('dashboard.spendOne'), r.date, r.amount] })
  }
  for (const x of due.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) rows.push(x.row)
  downloadCsv(`allot-summary-${m}.csv`, rows)
}

const evTone = (state: string): Tone => (state === 'doing' ? 'in' : 'bal')
</script>

<template>
  <section class="home">
    <div class="hmain">
      <!-- the head, the four numbers and the bar (canvas NextHome) -->
      <section class="card hcard" :aria-label="t('dashboard.home.heroLabel')">
        <header class="ph hph">
          <h1>{{ t('shell.pages.home') }}</h1>
          <MonthField v-model="ym" class="hmonth" :aria-label="t('dashboard.monthNav')" />
          <span v-tip="phaseTip || undefined" class="phase" :style="dist.phase ? phaseColors(phaseNo) : undefined" :tabindex="phaseTip ? 0 : undefined">{{ phaseText }}</span>
          <span class="sp"></span>
          <div class="ph-a">
            <button v-tip="t('dashboard.exportLabel', { month: monthTitle })" class="btn" type="button" :aria-label="t('dashboard.exportLabel', { month: monthTitle })" @click="exportCsv"><Icon name="k-download" :size="16" />CSV</button>
            <button class="btn pri" type="button" @click="adding = 'todo'"><Icon name="k-plus" :size="16" />{{ t('shell.addRecord') }}</button>
          </div>
        </header>
        <p class="hsub">
          <span class="basis" :style="{ background: soft(h.basis.value.tone), color: ink(h.basis.value.tone) }" data-testid="home-basis"><Icon :name="h.basis.value.icon" :size="13" />{{ h.basis.value.text }}</span>
          <span class="hint num">
            <span v-if="period" data-testid="home-period">{{ period }} · </span>
            {{ t('calendar.kind.pay') }} <span v-tip="moved(dates.pay.shifted) || undefined">{{ md(dates.pay.date) }}<small v-if="note(dates.pay)">{{ note(dates.pay) }}</small></span>
            · {{ t('calendar.kind.transfer') }} <span v-tip="moved(dates.transfer.shifted) || undefined">{{ md(dates.transfer.date) }}<small v-if="note(dates.transfer)">{{ note(dates.transfer) }}</small></span>
            <template v-if="cardBills.length">· {{ t('calendar.kind.billing') }} <span v-tip="cardBillsTip" tabindex="0" data-testid="home-card-bill" :data-date="cardBills[0]!.at.date">{{ md(cardBills[0]!.at.date) }}<small v-if="note(cardBills[0]!.at)">{{ note(cardBills[0]!.at) }}</small></span></template>
            · <button class="linkish" type="button" @click="notReady('shell.lastSync')">{{ t('shell.lastSync') }} —</button>
          </span>
        </p>
        <KpiRow :n="4" :label="t('dashboard.home.kpi.group')">
          <KpiTile v-for="k in kpis" :key="k.k" :icon="k.icon" :tone="k.tone" :op="k.op" :label="k.label" :amount="k.amount" :sub="k.sub" :parts="k.parts" :bad="k.bad"
            class="kpb" :class="{ on: sel === k.k, subwarn: k.subWarn }" :data-kpi="k.k">
            <button class="kpov" type="button" :aria-pressed="sel === k.k ? 'true' : 'false'" :aria-label="kpiAria(k)" @click="pick(k.k)"></button>
          </KpiTile>
        </KpiRow>
        <RatioBar v-if="barParts.length" :parts="barParts" :label="barLabel" :height="28" />
        <p v-else class="hint">{{ t('dashboard.home.noOut') }}</p>
      </section>

      <SubTabs v-model="tab" :tabs="tabs" :aria-label="t('dashboard.viewLabel')" />

      <!-- 이번 달: the transfer rows (every target but 여유), the 여유 split and the trend -->
      <section v-if="tab === 'month'" class="card tcard" :aria-label="t('dashboard.tabMonth')">
        <div class="ch">
          <h2>{{ t('dashboard.autoSplit', { date: monthShort(Number(dates.transfer.date.slice(5, 7))) + ' ' + Number(dates.transfer.date.slice(8)) }) }}</h2>
          <span class="aux num">{{ t('dashboard.takeHome', { pay: fmtMoney(fig.in) }) }}</span>
          <span class="sp"></span>
          <RouterLink class="slink" :to="flowTo(ym)">{{ t('dashboard.home.flowLink') }}</RouterLink>
        </div>
        <RouterLink v-for="o in h.sends.value" :key="o.key" class="srow" :to="o.to" :data-kind="o.kind">
          <span class="tile" :data-icon="o.icon" :style="{ background: soft(o.tone), color: ink(o.tone) }" aria-hidden="true"><Icon :name="o.icon" :size="20" /></span>
          <span class="sn"><b class="nn">{{ o.name }}</b><small>{{ o.sub }}</small></span>
          <span class="sbar" aria-hidden="true"><i><b :style="{ width: share(o.amount), background: mark(o.tone) }"></b></i><small class="num">{{ pct(o.amount) }} · {{ barName(barKeyOf(o.kind)) }}</small></span>
          <span class="sa"><b class="num">{{ fmtMoney(o.amount) }}</b><small>{{ t('dashboard.home.monthly') }}</small></span>
        </RouterLink>
        <EmptyState v-if="!h.sends.value.length" icon="out" :text="t('dashboard.home.noOut')" />
        <div class="tsum">
          <b>{{ t('dashboard.total') }}</b><b class="num big">{{ fmtMoney(fig.send) }}</b>
          <span class="hint" :class="{ bad: fig.short }" data-testid="rest-note">{{ restNote }}</span>
        </div>
        <div class="tgrid">
          <section class="tsec" :aria-label="dist.remainderTarget ? t('dashboard.splitName', { name: dist.remainderTarget.name }) : t('dashboard.home.payAccount')">
            <div class="ch2">
              <h3>{{ dist.remainderTarget ? t('dashboard.splitName', { name: dist.remainderTarget.name }) : (h.spare.value < 0 ? t('dashboard.short') : t('dashboard.spare')) }}</h3>
              <RouterLink v-if="dist.remainderTarget" class="slink" :to="flowTo(ym)">{{ t('dashboard.manageIn', { name: dist.remainderTarget.name }) }}</RouterLink>
            </div>
            <!-- the split is the user's setting: it applies with or without a 여유 전부 target (rc2-15c, review rc2-r10 F-1) -->
            <template v-if="dist.remainderTarget || h.split.value.length">
              <div v-for="(x, i) in h.split.value" :key="x.id" class="prow"><i class="dot" :style="{ background: markStep('rest', i) }"></i><span class="grow">{{ x.name }}</span><b class="num">{{ fmtMoney(x.amount) }}</b></div>
              <div v-if="!h.split.value.length && dist.remainderTarget" class="prow"><i class="dot" :style="{ background: mark('rest') }"></i><span class="grow">{{ dist.remainderTarget.name }}</span><b class="num">{{ fmtMoney(Math.max(fig.rest, 0)) }}</b></div>
            </template>
            <div v-else class="prow"><i class="dot" :style="{ background: mark(h.spare.value < 0 ? 'warn' : 'rest') }"></i><span class="grow">{{ t('dashboard.inPayAccount') }}</span><b class="num" :style="h.spare.value < 0 ? { color: ink('warn') } : undefined">{{ fmtMoney(Math.abs(h.spare.value)) }}</b></div>
          </section>
          <section class="tsec trendsec" :aria-label="t('dashboard.trend')">
            <div class="ch2"><h3>{{ t('dashboard.trend') }}</h3><span class="hint">{{ t('dashboard.trendAux') }}</span></div>
            <div class="trend" role="group" :aria-label="t('dashboard.trendLabel', { list: trend.map((b) => `${monthShort(Number(b.ym.slice(5)))} ${fmtMoney(b.v)}`).join(', ') })">
              <div v-for="b in trend" :key="b.ym" v-tip="`${monthShort(Number(b.ym.slice(5)))} ${fmtMoney(b.v)}`" class="tb" :class="{ now: b.ym === ym }" tabindex="0" role="img" :aria-label="`${monthShort(Number(b.ym.slice(5)))} ${fmtMoney(b.v)}`">
                <span class="bw"><i :style="{ height: `${Math.max(3, (b.v / trendMax) * 100)}%` }"></i></span>
                <small>{{ monthShort(Number(b.ym.slice(5))) }}</small>
              </div>
            </div>
            <p v-if="trendChange" class="tnote"><Icon name="swap" :size="16" /><span class="grow">{{ trendChange.plan ? t('dashboard.trendNote', { date: trendChange.when, name: trendChange.name, plan: trendChange.plan }) : t('dashboard.trendNotePrice', { date: trendChange.when, name: trendChange.name }) }}</span><b class="num delta" :style="deltaStyle(trendChange.delta)"><Icon v-if="trendChange.delta" name="arrow-up" :size="14" :class="{ down: trendChange.delta < 0 }" />{{ signed(trendChange.delta) }}{{ t('dashboard.perMonth') }}</b></p>
          </section>
        </div>
      </section>

      <!-- AI 제안 -->
      <section v-if="tab === 'pending'" class="card tcard aitab" :aria-label="t('dashboard.tabAi')">
        <p class="intro">{{ t('dashboard.aiIntro') }}</p>
        <p v-if="proposals.error" class="save-err" role="alert">{{ proposals.error }} <button type="button" @click="proposals.error = ''">{{ t('common.close') }}</button></p>
        <EmptyState v-if="proposals.loaded && !cards.length" icon="sparkle" :text="t('pending.none')"><span class="hint">{{ t('pending.noneHint') }}</span></EmptyState>
        <section v-for="p in cards" :key="p.id" class="prop" :class="{ wait: p.status === 'pending' }" :data-proposal="p.id" :aria-label="summary(p)">
          <div class="ph2">
            <span class="ico" aria-hidden="true"><Icon name="sparkle" /></span>
            <div class="tt"><b>{{ proposalTitle(p) }}</b><small class="hint">{{ cardMeta(p) }}</small></div>
            <span class="pill" :class="shown(p).cls">{{ shown(p).label }}</span>
          </div>
          <table v-if="p.status === 'pending'" class="diff">
            <tbody>
              <tr v-for="(d, i) in diffRows(p)" :key="i">
                <td class="k">{{ d.k }}</td>
                <template v-if="d.to"><td class="from num">{{ d.from }}</td><td class="arr">→</td><td class="to num">{{ d.to }}</td></template>
                <td v-else colspan="3"></td>
              </tr>
            </tbody>
          </table>
          <div class="pfoot">
            <template v-if="p.status === 'pending'">
              <span class="note">{{ t('pending.expires', { at: when(p.expiresAt) }) }}<template v-if="p.confirm === 'chat'"> · {{ t('pending.inChat') }}</template></span>
              <p v-if="!p.keyUsable" class="small warn" role="note">{{ p.source === 'oauth' ? t('pending.appGone') : t('pending.keyGone') }}</p>
              <RouterLink class="btn sm ghost" to="/pending">{{ t('dashboard.detailsLink') }}</RouterLink>
              <button class="btn sm bad" type="button" :disabled="!!proposals.busy" @click="decide(p, 'reject')">{{ t('pending.rejectBtn') }}</button>
              <button class="btn sm pri" type="button" :disabled="!!proposals.busy || !p.keyUsable" @click="decide(p, 'apply')"><Icon name="k-check" :size="16" />{{ t('pending.confirmBtn') }}</button>
            </template>
            <template v-else>
              <span class="note">{{ proposals.decided[p.id] === 'reverted' ? t('pending.noteReverted') : t('pending.noteAfter') }}</span>
              <button v-if="canUndo(p)" class="btn sm" type="button" :disabled="!!proposals.busy" @click="undo(p.id)"><Icon name="undo" />{{ t('pending.undo') }}</button>
            </template>
          </div>
        </section>
      </section>

      <!-- 예정: payments in 31 days and after, the plan changes, the leftover after the transfer, the schedule -->
      <section v-if="tab === 'next'" class="card tcard paycard" :aria-label="t('dashboard.tabNext')">
        <div class="ch">
          <h2>{{ t('dashboard.upcomingPayments') }}</h2>
          <span v-if="pays.length" class="aux num">{{ t('dashboard.fromToday') }} · {{ t('dashboard.paySummary', { n: pays.length, amount: fmtMoney(paysSum) }) }}</span>
          <span class="sp"></span>
          <RouterLink to="/spend/subs" class="slink">{{ t('dashboard.allSubs') }}</RouterLink>
        </div>
        <ul v-if="pays.length" class="pays">
          <li v-for="p in pays" :key="p.key">
            <span class="dbox"><b class="d num" :class="wcls(p.date)">{{ p.date.getDate() }}</b><small>{{ monthShort(p.date.getMonth() + 1) }} <b :class="wcls(p.date)">{{ weekdayShort(p.date) }}</b></small></span>
            <span class="tile" :style="{ background: soft('spend'), color: ink('spend') }" aria-hidden="true"><Icon :name="p.icon" :size="18" /></span>
            <span class="pn"><b>{{ p.name }}</b><span>{{ p.sub }}</span></span>
            <span class="dd num" :class="{ soon: p.dday <= 3 }">D-{{ p.dday }}</span>
            <Marker state="est" :name="p.name" :tip="t('dashboard.home.markEst')" />
            <b class="num pa">{{ fmtMoney(p.krw) }}</b>
          </li>
        </ul>
        <EmptyState v-else icon="k-check" :text="t('dashboard.noPay31')">
          <span v-if="nearest" class="hint">{{ t('dashboard.nearest') }} <b class="num nb">{{ fmtDate(nearest.date) }} {{ nearest.sub.name }}</b></span>
          <span v-else class="hint">{{ t('settings.general.noPayments') }}</span>
        </EmptyState>
        <div class="tgrid">
          <div class="tsec">
            <template v-if="later.length">
              <div class="ch2"><h3>{{ t('dashboard.after31') }}</h3></div>
              <div v-for="p in later" :key="p.sub.id + p.date.getTime()" class="prow"><span class="chip num">{{ String(p.date.getMonth() + 1).padStart(2, '0') }}/{{ String(p.date.getDate()).padStart(2, '0') }}</span><span class="grow">{{ p.sub.name }} · {{ p.reason === 'yearly' ? t('dashboard.yearly') : p.sub.plan || '—' }}</span><b class="num">{{ fmtMoney(p.krw) }}</b></div>
            </template>
            <div class="ch2"><h2 class="h3">{{ t('dashboard.scheduledChanges') }}</h2><RouterLink to="/spend/subs" class="slink">{{ t('dashboard.home.spendLink') }}</RouterLink></div>
            <div v-for="c in nextChanges" :key="c.id" class="prow">
              <span class="tile sm" aria-hidden="true"><Icon name="swap" :size="16" /></span>
              <span class="grow cn"><b>{{ subName(c.subId) }}</b><small class="hint">{{ fmtDate(c.effective!) }} <b :class="wcls(parseDate(c.effective!))">{{ weekdayShort(parseDate(c.effective!)) }}</b>{{ c.note ? ` · ${c.note}` : '' }}</small></span>
              <b class="num delta" :style="deltaStyle(changeDelta(c.id, c.effective!))"><Icon v-if="changeDelta(c.id, c.effective!)" name="arrow-up" :size="14" :class="{ down: changeDelta(c.id, c.effective!) < 0 }" />{{ signed(changeDelta(c.id, c.effective!)) }}{{ t('dashboard.perMonth') }}</b>
            </div>
            <div v-for="c in undated" :key="c.id" class="prow dim">
              <span class="tile sm" aria-hidden="true"><Icon name="swap" :size="16" /></span>
              <span class="grow cn"><b>{{ subName(c.subId) }}</b><small class="hint">{{ t('dashboard.tbd') }}{{ c.note ? ` · ${c.note}` : '' }}</small></span>
              <span class="pill mute">{{ t('dashboard.notApplied') }}</span>
            </div>
            <p v-if="!nextChanges.length && !undated.length" class="hint">{{ t('dashboard.noChanges') }}</p>
          </div>
          <div class="tsec">
            <div class="ch2"><h3>{{ t('dashboard.leftTitle') }}</h3><span class="hint num">{{ left.left < 0 ? t('dashboard.leftShort') : t('dashboard.leftRange', { from: mdShort(left.from), to: mdShort(left.to) }) }}</span></div>
            <p class="lform num">{{ t('dashboard.home.leftTransfer') }} <b>{{ fmtMoney(left.transfer) }}</b> − {{ t('dashboard.home.leftPaid') }} <b :style="{ color: ink('spend') }">{{ fmtMoney(left.paid) }}</b> = <b :style="left.left < 0 ? { color: ink('warn') } : undefined" data-testid="left-after">{{ fmtMoney(left.left) }}</b></p>
            <div class="ch2"><h2 class="h3">{{ t('dashboard.upcomingEvents') }}</h2><RouterLink to="/events" class="slink">{{ t('dashboard.home.eventsLink') }}</RouterLink></div>
            <div v-for="e in nextEvents" :key="e.id" class="prow"><span class="chip num">{{ whenShort(e.when) }}</span><span class="grow">{{ e.title }}</span><span class="pill" :style="{ background: soft(evTone(e.state)), color: ink(evTone(e.state)) }">{{ e.kind }}</span></div>
            <p v-if="!nextEvents.length" class="hint">{{ t('dashboard.noEvents') }}</p>
          </div>
        </div>
        <div class="tfoot">
          <RouterLink class="btn sm" to="/spend/general?add"><Icon name="k-plus" :size="16" />{{ t('dashboard.addPayment') }}</RouterLink>
          <RouterLink class="btn sm" to="/events"><Icon name="calendar" :size="16" />{{ t('dashboard.viewCalendar') }}</RouterLink>
        </div>
      </section>

      <!-- 확인할 것 -->
      <section v-if="tab === 'checks'" class="card tcard checks" :aria-label="t('dashboard.checks')">
        <h2 class="vh">{{ t('dashboard.checks') }}</h2>
        <EditSheet v-if="chkEd.item.value" :key="chkEd.item.value.id || 'new'" :title="t('dashboard.editCheck')" :error="chkEd.error.value" :busy="chkEd.busy.value"
          :can-delete="!!chkEd.item.value.id" :delete-name="chkEd.item.value.text" @save="chkEd.save" @cancel="chkEd.close" @delete="chkEd.remove">
          <div class="field" style="grid-column:1/-1"><label for="ck-text">{{ t('dashboard.details') }}</label><input id="ck-text" v-model="chkEd.item.value.text" class="in"></div>
        </EditSheet>
        <ul class="cks">
          <li v-for="c in store.checks" :key="c.id" class="ck">
            <input :id="'chk-' + c.id" :checked="c.done" type="checkbox" @change="saveItem('checks', { ...c, done: !c.done }).catch(() => {})">
            <label :for="'chk-' + c.id" :class="{ done: c.done }">{{ c.text }}</label>
            <IconButton icon="pencil" :label="t('common.editLabel', { name: c.text })" @click="chkEd.open(c)" />
          </li>
        </ul>
        <EmptyState v-if="!store.checks.length" icon="k-check" :text="t('dashboard.noChecks')" />
        <div class="tfoot">
          <span class="hint grow">{{ t('dashboard.home.checksLeft', { n: openChecks }) }}</span>
          <button class="btn sm" type="button" :aria-label="t('dashboard.addCheckLabel')" @click="adding = 'todo'"><Icon name="k-plus" :size="16" />{{ t('dashboard.checks') }}</button>
        </div>
      </section>
    </div>

    <!-- the info box: shows only (S-6); a chosen number shows what makes it, on a phone in a bottom sheet -->
    <aside v-if="sel && !phone" class="fpanel card hbox" :aria-label="t(boxKey(sel))">
      <HomeDetail :sel="sel" :ym="ym" @close="sel = ''" @salary="openSalary" />
    </aside>
    <InfoBox v-else class="hbox" :title="isNow ? t('dashboard.tabMonth') : monthTitle" :label="t('dashboard.home.box.label')">
      <InfoSection :title="t('dashboard.home.todo.title')">
        <div v-for="x in todos" :key="x.key" class="todo" :data-todo="x.key">
          <Icon name="alert" :size="18" class="ti" />
          <span class="grow"><b>{{ x.title }}</b><small>{{ x.sub }}</small></span>
          <RouterLink v-if="x.to" class="btn sm" :to="x.to" :aria-label="`${x.title} ${x.btn}`">{{ x.btn }}</RouterLink>
          <button v-else class="btn sm" type="button" :aria-label="`${x.title} ${x.btn}`" @click="x.go!()">{{ x.btn }}</button>
        </div>
        <p v-if="!todos.length" class="hint">{{ t('dashboard.home.todo.none') }}</p>
      </InfoSection>
      <InfoSection :title="t('dashboard.home.soon')">
        <template #right><span class="hint">{{ t('dashboard.home.soonAux') }}</span></template>
        <div v-for="p in soon" :key="p.key" class="prow">
          <span class="tile sm" :style="{ background: soft('spend'), color: ink('spend') }" aria-hidden="true"><Icon :name="p.icon" :size="16" /></span>
          <span class="grow cn"><b>{{ p.name }}</b><small class="hint num">{{ monthShort(p.date.getMonth() + 1) }} {{ p.date.getDate() }} · D-{{ p.dday }}</small></span>
          <Marker state="est" :name="p.name" :tip="t('dashboard.home.markEst')" />
          <b class="num">{{ fmtMoney(p.krw) }}</b>
        </div>
        <p v-if="!soon.length" class="hint">{{ t('dashboard.home.noSoon') }}</p>
      </InfoSection>
      <InfoSection :title="t('dashboard.upcomingEvents')">
        <template #right><RouterLink to="/events" class="slink">{{ t('dashboard.home.eventsLink') }}</RouterLink></template>
        <div v-for="e in nextEvents.slice(0, 4)" :key="e.id" class="prow"><span class="chip num">{{ whenShort(e.when) }}</span><span class="grow">{{ e.title }}</span><span class="pill" :style="{ background: soft(evTone(e.state)), color: ink(evTone(e.state)) }">{{ e.kind }}</span></div>
        <p v-if="!nextEvents.length" class="hint">{{ t('dashboard.noEvents') }}</p>
      </InfoSection>
    </InfoBox>

    <Sheet v-if="phone" v-model="sheetOpen" :title="sheetTitle">
      <HomeDetail v-if="sel" :sel="sel" :ym="ym" sheet @close="sel = ''" @salary="openSalary" />
    </Sheet>
    <AddRecord v-if="adding" :start="adding" @close="adding = null" />
    <ActualDialog v-if="salaryAct" :of="salaryAct" :name="t('dashboard.home.salary')" :when="t('dashboard.home.monthlyOn', { day: store.settings.payDay })" @close="salaryAct = null" />
  </section>
</template>

<style>
/* the KPI tiles of 현황 are buttons that choose what the info box shows (kit `.kpb`); KpiTile paints the amount in its meaning's ink */
.kpb{cursor:pointer;border:2px solid transparent;transition:background-color .12s ease,border-color .12s ease}
/* kit .kpb:hover: the fill ground and the strong line (light #F1F3F2 ≈ --fill, dark #232528 = --fill; #CBD0CD / #3A3D42 = --border-strong) */
.kpb:hover{background:var(--fill);border-color:var(--border-strong)}
/* a monthly cost change: the arrow beside the amount points up for more, down for less */
.delta{display:inline-flex;align-items:center;gap:2px}
.delta .down{transform:rotate(180deg)}
.kpb.on{border-color:var(--primary);background:var(--surface)}
.kpb .kpov{position:absolute;inset:-2px;width:auto;height:auto;padding:0;border:0;border-radius:10px;background:transparent;cursor:pointer}
.kpb .kpov:focus-visible{outline:2px solid var(--primary-text);outline-offset:2px}
.kpb.subwarn .ks{color:var(--warn-text)}
/* canvas `.kpb`: the icon and the name on the first line, the amount under them on the whole width */
.kpb.kp{display:grid;grid-template-columns:28px minmax(0,1fr);align-items:center;column-gap:8px;row-gap:4px;padding:12px 14px}
.kpb.kp .ki{width:28px;height:28px}
.kpb.kp .ki svg{width:15px;height:15px}
.kpb.kp .kt{display:contents}
.kpb.kp .kt > small:first-child{grid-column:2}
.kpb.kp .kt b,.kpb.kp .kparts,.kpb.kp .ks{grid-column:1 / -1}
/* wide enough for '2026년 12월 · 지금' whole (kit: the trigger at least 186px beside three 30px steps) */
.home .hmonth.mp.fix{display:inline-flex;width:312px;flex:0 1 312px}
.home .hmain > .subtabs-w{margin-bottom:0}
@media (max-width:760px){
  .home .kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .kpb.kp{grid-template-columns:24px minmax(0,1fr);padding:10px;row-gap:2px}
  .kpb.kp .ki{width:24px;height:24px}
  .kpb.kp .kt b{font-size:17px}
  .kpb.kp .kparts{flex-direction:column!important;gap:0}
  .home .hmonth.mp.fix{flex:1 1 100%;width:100%}
  /* the phase chip has a fixed slot on the phone (the room left of CSV / 기록 추가), as 돈의 흐름's (A-77): its width
     never follows the name, so another phase's month moves no button; a long name ends in … (whole in the tooltip) */
  .hph .sp{display:none}
  .hph .phase{flex:1 1 0;min-width:96px;display:block;overflow:hidden;text-overflow:ellipsis;line-height:30px;text-align:center}
}
/* rc2-10 item 8: on a phone of 380px or less the month field's calendar icon goes, so '2026년 12월 · 지금' is whole */
@media (max-width:380px){.hph .hmonth .mptrig > svg:first-child{display:none}}
</style>

<style scoped>
.home{display:flex;flex-wrap:wrap;align-items:flex-start;gap:20px}
.hmain{flex:1 1 560px;min-width:0;display:flex;flex-direction:column;gap:12px}
.hbox{flex:0 1 360px;position:sticky;top:16px}
/* S-21: below the desktop head bar, never under it; it scrolls inside when taller than the window */
@media (min-width:761px){.hbox{top:calc(var(--topbar-h) + 16px);max-height:calc(100dvh - var(--topbar-h) - 32px);overflow-y:auto;scrollbar-width:thin}}
.hcard{display:flex;flex-direction:column;gap:12px;padding:16px;box-shadow:var(--shadow-hero)}
.hph{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0}
.hph h1{margin:0;font-size:20px;font-weight:700;letter-spacing:-.02em}
.hph .sp{flex:1}
.ph-a{display:flex;gap:8px}
/* kit NextHome `.hrow`: gap 10 and the small buttons (`.btn.sm` of the kit: 32px, 13px) so the head stays one row at 1440 */
.ph-a .btn{height:32px;padding:0 10px;font-size:13px}
/* kit `.phchip`: the colours follow the phase's number (phaseColors: 1 grey, 2 green, 3 slate) */
.phase{display:inline-flex;align-items:center;justify-content:center;height:30px;min-width:112px;padding:0 10px;border-radius:15px;background:var(--fill);color:var(--text-2);font-size:13px;font-weight:700;white-space:nowrap}
/* A-87 (supersedes A-74's wrapping and A-84's one-row slot): on a desktop the head has two fixed rows whenever the card
   holds the first — row 1 the title, the month field and CSV / 기록 추가 at the right edge; row 2, 30px high, the phase
   chip alone (one line, at least 140px, … with the whole name and the dates in its drawn tooltip; the month's dates are
   on the line under the head, as before). Nothing in row 2 can move row 1 or what is under the head. */
.hcard{container-type:inline-size}
@media (min-width:761px){
  .hph .phase{display:block;height:30px;min-width:140px;max-width:100%;padding:0 10px;line-height:30px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}
  @container (min-width:560px){
    .hph{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;grid-template-rows:40px 30px;align-items:center;column-gap:10px;row-gap:8px}
    .hph h1{grid-area:1 / 1}
    .hph .hmonth.mp.fix{grid-area:1 / 2}
    .hph .sp{display:none}
    .hph .ph-a{grid-area:1 / 4}
    .hph .phase{grid-area:2 / 1 / 3 / 5;justify-self:start}
  }
}
/* rc2-10 item 8: the phone's chip is a block (the inline-flex above centred a long name and cut both its ends, with no …) */
@media (max-width:760px){.hph .phase{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center}}
.hsub{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:0;font-size:12px}
.basis{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border-radius:11px;font-size:12px;font-weight:700;white-space:nowrap}
.hsub .hint small{font-size:11px}
.linkish{all:unset;cursor:pointer}
.linkish:hover{text-decoration:underline}
.linkish:focus-visible{outline:2px solid var(--primary-text);outline-offset:2px;border-radius:var(--r-ctl)}
.tcard{display:flex;flex-direction:column;min-width:0}
.ch{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;padding:14px 16px;border-bottom:1px solid var(--divider)}
.ch h2{margin:0;font-size:15px;font-weight:700}
.ch .aux{font-size:12px;color:var(--subtle)}
.ch .sp,.grow{flex:1;min-width:0}
.slink{font-size:12px;font-weight:600;color:var(--primary-text);text-decoration:none;white-space:nowrap}
.slink:hover{text-decoration:underline}
.slink:focus-visible{outline:2px solid var(--primary-text);outline-offset:2px;border-radius:4px}
.tile{flex:none;width:36px;height:36px;border-radius:8px;display:grid;place-items:center;background:var(--fill);color:var(--muted)}
.tile.sm{width:30px;height:30px}
.srow{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-height:66px;padding:10px 16px;border-bottom:1px solid var(--divider);color:var(--text);text-decoration:none}
.srow:hover{background:var(--surface-2)}
.sn{flex:1 1 180px;min-width:0;display:flex;flex-direction:column;gap:2px}
.nn{font-size:14px;font-weight:600;color:var(--muted);overflow-wrap:anywhere}
.sn small{font-size:12px;color:var(--subtle);overflow-wrap:anywhere}
.sbar{flex:0 1 210px;min-width:120px;display:flex;flex-direction:column;gap:4px}
.sbar i{display:block;height:6px;border-radius:3px;background:var(--fill);overflow:hidden}
.sbar i b{display:block;height:100%;border-radius:3px}
.sbar small{font-size:12px;color:var(--subtle)}
.sa{flex:none;min-width:120px;display:flex;flex-direction:column;align-items:flex-end}
.sa b{font-size:20px;font-weight:800;letter-spacing:-.02em;white-space:nowrap}
.sa small{font-size:12px;color:var(--subtle)}
.tsum{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px;padding:14px 16px;background:var(--surface-2);border-bottom:1px solid var(--divider)}
.tsum .big{font-size:17px;font-weight:800}
.tsum .hint.bad{color:var(--warn-text)}
.tgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}
.tsec{display:flex;flex-direction:column;gap:6px;padding:14px 16px;min-width:0}
.tsec + .tsec{border-left:1px solid var(--divider)}
.ch2{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-top:4px}
.ch2 h3,.ch2 .h3{margin:0;font-size:13px;font-weight:700;color:var(--text-2)}
.prow{display:flex;align-items:center;gap:10px;min-height:40px;font-size:13px}
.prow .dot{width:8px;height:8px;border-radius:50%;flex:none}
.prow b.num{white-space:nowrap}
.prow.dim{opacity:.6}
.cn{display:flex;flex-direction:column}
.cn b{font-weight:600;overflow-wrap:anywhere}
.chip{flex:none;padding:2px 6px;border-radius:4px;background:var(--fill);font-size:12px;font-weight:600;color:var(--text-2)}
.trend{display:flex;align-items:flex-end;gap:3px;height:74px}
/* kit `.kcol` (NextHome 고정 지출 추이): 74px high, bars 70% wide and at most 56px, the shown month in the spend ink, the others muted */
.tb{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%;min-width:0;outline:none;border-radius:4px}
.tb .bw{flex:1;width:100%;display:flex;align-items:flex-end;justify-content:center}
.tb i{display:block;width:70%;border-radius:4px 4px 0 0;background:var(--spend-mute)}
.tb:hover i{filter:brightness(1.1)}
.tb.now i{background:var(--spend-text)}
.tb small{font-size:11px;line-height:14px;font-weight:500;color:var(--subtle)}
.tb.now small{color:var(--spend-text);font-weight:700}
.tb:focus-visible i{outline:2px solid var(--text);outline-offset:2px}
.tnote{display:flex;align-items:center;gap:8px;margin:6px 0 0;padding:8px 10px;border-radius:8px;background:var(--surface-2);font-size:13px}
.lform{margin:0 0 6px;font-size:13px;color:var(--muted)}
.lform b{font-size:15px;font-weight:800;color:var(--text)}
.pays{list-style:none;margin:0;padding:0}
.pays > li{display:flex;align-items:center;gap:12px;min-height:66px;padding:8px 16px;border-bottom:1px solid var(--divider)}
.dbox{width:40px;flex:none;text-align:center;line-height:1.15}
.dbox .d{display:block;font-size:17px;font-weight:800}
.dbox small{font-size:11px;color:var(--subtle)}
.dbox small b{font-weight:700}
/* Saturday blue, Sunday red: the day number and the weekday only (the user, 2026-11-15; canvas) */
.dbox b.sat{color:var(--sat)}
.dbox b.sun{color:var(--sun)}
.pn{flex:1;min-width:0;display:flex;flex-direction:column}
.pn b{font-weight:600;color:var(--muted);overflow-wrap:anywhere}
.pn span{font-size:12px;color:var(--subtle);overflow-wrap:anywhere}
.dd{flex:none;padding:2px 7px;border-radius:4px;background:var(--fill);font-size:12px;font-weight:700;color:var(--text-2)}
.dd.soon{background:var(--warn-soft);color:var(--warn-text)}
.pa{flex:none;min-width:100px;text-align:right;font-size:18px;font-weight:800;white-space:nowrap}
.nb{color:var(--text-2)}
.tfoot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:12px 16px;border-top:1px solid var(--divider)}
.intro{margin:0;padding:12px 16px;font-size:13px;color:var(--muted);border-bottom:1px solid var(--divider)}
.aitab{gap:12px;padding-bottom:12px}
.prop{display:flex;flex-direction:column;margin:0 12px;border:1px solid var(--border);border-radius:var(--r-card)}
.prop.wait{border-color:var(--warn-soft);box-shadow:0 0 0 1px var(--warn-soft)}
.ph2{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--divider)}
.ico{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:8px;background:var(--rest-soft);color:var(--rest-text)}
.ico svg{width:16px;height:16px}
.tt{flex:1 1 200px;min-width:0;display:flex;flex-direction:column}
.tt b{overflow-wrap:anywhere}
.diff{width:100%;border-collapse:collapse;font-size:13px}
.diff td{padding:8px 12px;border-bottom:1px solid var(--divider)}
.diff td.k{width:40%;padding-left:14px;color:var(--muted)}
.diff td.from{color:var(--subtle);text-decoration:line-through;text-align:right}
.diff td.arr{color:var(--subtle);padding:8px 0;width:16px}
.diff td.to{padding-right:14px;font-weight:700;text-align:right}
.pfoot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:var(--surface-2);border-radius:0 0 var(--r-card) var(--r-card)}
.pfoot .note{flex:1 1 200px;font-size:12px;color:var(--muted)}
.pfoot .warn{flex-basis:100%;color:var(--warn-text);margin:0}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.cks{list-style:none;margin:0;padding:0}
.ck{display:flex;align-items:center;gap:12px;min-height:56px;padding:0 12px 0 16px;border-bottom:1px solid var(--divider)}
.ck input{width:18px;height:18px;margin:0;accent-color:var(--primary)}
.ck label{flex-grow:1;cursor:pointer;font-size:14px;overflow-wrap:anywhere}
.ck label.done{color:var(--subtle);text-decoration:line-through}
:deep(.todo){display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid var(--warn-line);border-radius:8px;background:color-mix(in srgb,var(--warn-soft) 45%,var(--surface))}
:deep(.todo .ti){flex:none;color:var(--warn-text)}
.hbox .todo .grow{display:flex;flex-direction:column}
.hbox .todo b{font-size:14px}
.hbox .todo small{font-size:12px;color:var(--warn-text);overflow-wrap:anywhere}
.hbox .prow b.num{font-size:14px;font-weight:800}
.hbox .sec p.hint{margin:0}
@media (max-width:1100px){.hbox{position:static}}
@media (max-width:760px){
  .home{gap:12px}
  .hbox{flex:1 1 100%}
  .hcard{padding:12px}
  .sbar{order:3;flex:1 1 100%;min-width:0}
  .sa{min-width:0}
  .sa b{font-size:17px}
  .srow{padding:10px 12px}
  .tsec + .tsec{border-left:0;border-top:1px solid var(--divider)}
  .pays > li{flex-wrap:wrap;gap:8px 10px;padding:8px 12px}
  .pa{min-width:0;font-size:16px}
  .diff td.k{width:auto}
}
</style>
