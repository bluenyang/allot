<script setup lang="ts">
import { addYm, incomeNextYm, monthMoney, parseDate, phaseNumbers, ymd } from '@allot/core/calc'
import type { IncomeExtra, IncomeItem, IncomeReceipt } from '@allot/core/data/types'
// 수입 (spec 014 S-2–S-4, spec 020 R-5; spec 022 R-4: the design canvas's layout). The head: the month, what comes in
// and when, the month picker, CSV and 실제 금액 넣기 (the first line still expected); under it the phase and the period,
// 기타 수입 and 수입 추가. Three numbers (이달 예상, 받은 돈, 차이 → 여유 with a link to 현황), the bar of what is confirmed
// against what is still expected (dashed). Tabs: 받은 돈 — a table across the last six months (incomeLedger: the salary
// on its pay day, that month's regular incomes, the money that came in once), each line with its 예상/확인됨 mark and a
// button (none yet: the actual-amount dialog; some: that month's receipts, where each one is changed or another added —
// several a month add up); 정기 수입 — the salary and the regular incomes with 실제 금액 넣기 and their editors;
// 예상과의 차이 — the last six months as two-sided bars, a month with nothing written dashed. The aside shows only: the
// salary's day, account, split and the average difference; what a changed amount does; the days money comes in;
// next month's expected amount. On a phone: one summary card, segmented tabs, a card per line, dialogs as sheets.
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import ExtraIncomeEditor from '../components/income/ExtraIncomeEditor.vue'
import IncomeEditor from '../components/income/IncomeEditor.vue'
import SalaryEditor from '../components/income/SalaryEditor.vue'
import ActualDialog from '../components/ui/ActualDialog.vue'
import Button from '../components/ui/Button.vue'
import CapList from '../components/ui/CapList.vue'
import Dialog from '../components/ui/Dialog.vue'
import DiffBars, { type DiffBar } from '../components/ui/DiffBars.vue'
import Ell from '../components/ui/Ell.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import KvList from '../components/ui/KvList.vue'
import ListRow from '../components/ui/ListRow.vue'
import { markOf, type Actual, type MarkView } from '../components/ui/mark'
import Mark from '../components/ui/Mark.vue'
import MonthPicker, { type MonthBand } from '../components/ui/MonthPicker.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import PageHead from '../components/ui/PageHead.vue'
import PageSub from '../components/ui/PageSub.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import Pill from '../components/ui/Pill.vue'
import RatioBar from '../components/ui/RatioBar.vue'
import RowActions, { type RowAct } from '../components/ui/RowActions.vue'
import StatTile from '../components/ui/StatTile.vue'
import SumLine from '../components/ui/SumLine.vue'
import Tabs from '../components/ui/Tabs.vue'
import { mark, soft } from '../components/ui/tone'
import { t, type MessageKey } from '../i18n'
import { effectOf, expectedOf, type ActualOf } from '../lib/actuals'
import { downloadCsv, wonCell, type CsvCell } from '../lib/csv'
import { fmtDate, fmtMoney } from '../lib/display'
import { vEll } from '../lib/ell'
import { accName } from '../lib/flow-look'
import { manLegend, monthLong, monthShort, weekdayShort } from '../lib/format'
import {
  averageDiff,
  incomeFigures,
  incomeHistory,
  incomeLedger,
  isWritten,
  monthLines,
  newExtraDate,
  receiptsOf,
  type LedgerLine,
} from '../lib/income-page'
import { incomeTab } from '../lib/income-tab'
import { dayOfYm, monthDatesOf, periodLabel, periodOfYm, ymOfDay } from '../lib/month'
import { localToday } from '../lib/now'
import { deleteItem, saveItem, store } from '../lib/store'
import { showToast } from '../lib/toast'
import { monthsAround, trendOf } from '../lib/trend'
import { view } from '../lib/view'

const now = localToday()
const today = ymd(now)
const thisYm = ymOfDay(today)
const ym = computed({
  get: () => view.ym,
  set: (v: string) => {
    if (v) view.ym = v
  },
})
const month = computed(() => Number(ym.value.slice(5, 7)))
const monthName = computed(() => monthLong(month.value))
const monthNameOf = (m: string) => monthLong(Number(m.slice(5, 7)))
const ymText = (x: string) => t('income.ym', { year: Number(x.slice(0, 4)), month: monthNameOf(x) })

const money = computed(() => monthMoney(store, ym.value))
const income = computed(() => money.value.income)
const left = computed(() => money.value.dist.remainder)
const fig = computed(() => incomeFigures(income.value))
// the tiles' trend (2026-12-06): what was expected, what came in and the difference, the last six months
const incSeries = computed(() =>
  monthsAround(ym.value, 5).map((m) => ({ ym: m, x: monthMoney(store, m).income })),
)
const incTrend = (k: 'expected' | 'total' | 'diff') =>
  trendOf(
    incSeries.value.map(({ ym: m, x }) => ({ ym: m, v: x[k] })),
    thisYm,
    `(${t('mf.expected')})`,
  )

// phone: segmented tabs and cards instead of the table (the design's MIncome)
const phoneMq = window.matchMedia('(max-width: 760px)')
const phone = ref(phoneMq.matches)
const onMq = () => {
  phone.value = phoneMq.matches
}
phoneMq.addEventListener('change', onMq)
onBeforeUnmount(() => phoneMq.removeEventListener('change', onMq))

// ---------- the head: the month's line, the phase, the month's dates ----------
const phase = computed(() => money.value.dist.phase)
const phaseNo = computed(() =>
  phase.value ? (phaseNumbers(store.phases)[phase.value.id] ?? 0) : 0,
)
const phaseText = computed(() =>
  phase.value
    ? t('flow.phaseChip', { n: phaseNo.value, name: phase.value.name })
    : t('shell.outOfPhase'),
)
// the dates the month stands for, next to its name when the basis is not the calendar (spec 018 S-3)
const period = computed(() => periodLabel(ym.value))
const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))
/** The month picker's band under each month: the phase it belongs to (as 현황's). */
const band = (m: string): MonthBand | undefined => {
  const p = store.phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
  if (!p) return undefined
  const n = phaseNumbers(store.phases)[p.id] ?? 0
  const two = n % 2 === 0
  return {
    color: two ? 'bg-brand' : 'bg-neutral',
    note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined,
    noteColor: two ? 'text-brand' : 'text-ink-2',
    aria: t('flow.phaseChip', { n, name: p.name }),
  }
}
const payDate = computed(() => monthDatesOf(ym.value).pay.date)
/** "12월 · 정기 수입 1건 · 오늘 월급 들어올 날" */
const headDesc = computed(() => {
  const bits = [monthName.value, t('income.regularN', { n: fig.value.regular })]
  if (ym.value === thisYm) {
    const salary = income.value.rows.find((r) => r.key === 'salary')
    const d = Math.round(
      (parseDate(payDate.value).getTime() - parseDate(today).getTime()) / 86_400_000,
    )
    if (salary?.received !== null && salary?.received !== undefined) bits.push(t('income.payGot'))
    else if (d === 0) bits.push(t('income.payToday'))
    else if (d > 0) bits.push(t('income.payIn', { n: d }))
  }
  return bits.join(' · ')
})

const mdd = (s: string) => {
  const d = parseDate(s)
  return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})`
}
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtMoney(Math.abs(n))
/** A month's difference goes to its 여유: in 여유's ink, a shortfall in the warning ink, none plain (a line's own
 *  difference is the kit mark's, under its amount). */
const diffInk = (n: number) => (n > 0 ? 'text-rest-ink' : n < 0 ? 'text-warn-ink' : 'text-ink')
const accountName = (id: string | null | undefined) =>
  id ? (store.accounts.find((a) => a.id === id)?.name ?? '') : ''
const itemOf = (id: string) => store.incomes.find((x) => x.id === id) ?? null
const cycleText = (i: Pick<IncomeItem, 'cycle' | 'month' | 'day'>) =>
  i.cycle === 'yearly' && i.month
    ? t('income.yearly', { month: monthLong(i.month), day: i.day })
    : t('income.monthly', { day: i.day })
const salaryName = computed(() => t('income.salary'))
const shiftText = computed(() =>
  t(`income.aside.shift.${store.settings.payShift ?? 'none'}` as MessageKey),
)
const salaryRule = computed(
  () => `${t('income.monthly', { day: store.settings.payDay })} · ${shiftText.value}`,
)

// ---------- the three numbers and the bar ----------
/** The 받은 돈 tile's line: short, as the other tiles' lines; the full sentence is its tooltip. */
const receivedNote = computed(() => {
  const f = fig.value
  const ex = f.extras ? t('income.extrasN', { n: f.extras }) : ''
  const text = [
    f.waiting ? t('income.waitingShort', { n: f.waiting }) : t('income.gotAll', { n: f.confirmed }),
    ex,
  ]
    .filter(Boolean)
    .join(' · ')
  const tip = [
    f.waiting ? t('income.waiting', { n: f.waiting }) : t('income.gotAll', { n: f.confirmed }),
    ex,
  ]
    .filter(Boolean)
    .join(' · ')
  return f.waiting ? { text, tip } : text
})
/** The 차이 tile's line: 여유 before → after once something is in, else that writing it changes 여유 at once. */
const diffNote = computed(() =>
  fig.value.confirmed || fig.value.extras
    ? t('income.diffNoteLeft', {
        before: fmtMoney(left.value - income.value.diff),
        after: fmtMoney(left.value),
      })
    : t('income.diffNoteWait'),
)
const bar = computed(() => [
  { label: t('income.barGot'), value: fig.value.got, color: mark('in') },
  {
    label: t('income.barEst'),
    value: fig.value.est,
    color: mark('in'),
    dashed: true,
    bg: soft('in'),
  },
])

// ---------- tabs (kept outside the page: the shell re-creates it when the month basis moves) ----------
const tab = incomeTab
const tabs = computed(() => [
  { id: 'got' as const, label: t('income.tabGot') },
  { id: 'regular' as const, label: t('income.tabRegular'), count: store.incomes.length + 1 },
  { id: 'diff' as const, label: t('income.tabDiff6') },
])
/** a table or card row's one icon action (rule 6): 실제 금액 (receipt) while it is open, else 고치기 (pencil) */
const rowAct = (r: Row): RowAct =>
  r.open
    ? {
        icon: 'receipt',
        label: t('actual.writeName', { name: rowName(r) }),
        tip: t('income.writeActual'),
        kind: 'pri',
        onClick: () => openRow(r),
      }
    : {
        icon: 'pencil',
        label: r.extra
          ? t('income.fixName', { name: r.name })
          : t('actual.fixName', { name: rowName(r) }),
        tip: t('kit.edit'),
        onClick: () => openRow(r),
      }

// ---------- the 받은 돈 table: the last six months ----------
interface Row {
  key: string
  ym: string
  date: string
  name: string
  note: string
  accountId: string | null
  expected: string
  got: string
  mark: MarkView
  open: boolean
  line?: LedgerLine
  extra?: IncomeExtra
  current: boolean
}
const lineDate = (l: LedgerLine) =>
  l.itemId === null ? monthDatesOf(l.ym).pay.date : (l.date ?? dayOfYm(l.ym, l.day))
const lineName = (l: LedgerLine) => (l.itemId === null ? salaryName.value : (l.name ?? ''))
const lineAccount = (l: LedgerLine) =>
  l.itemId === null ? store.settings.payAccountId || null : (itemOf(l.itemId)?.accountId ?? null)
const lineWhen = (l: LedgerLine) => {
  const it = l.itemId ? itemOf(l.itemId) : null
  return l.itemId === null
    ? t('income.monthly', { day: store.settings.payDay })
    : it
      ? cycleText(it)
      : ''
}
function lineMark(l: LedgerLine, name: string): MarkView {
  const last = l.receipts.at(-1)
  const act: Actual | null =
    l.received === null
      ? null
      : {
          amt: l.received,
          date: l.got ?? '',
          src: last?.source ?? 'manual',
          memo: l.receipts.length === 1 ? (last?.note ?? '') : '',
        }
  return markOf(l.expected, act, { name, income: true })
}
/** A once-only income is in: 확인됨, its tooltip says what it is. */
const extraMark = (x: IncomeExtra): MarkView => ({
  ...markOf(x.amount, { amt: x.amount }, { name: x.name, income: true }),
  tip: t('income.extraMark'),
  aria: `${x.name} ${t('income.extraMark')}`,
})
/** How many months the 받은 돈 table shows: six, and six more each time 더 보기 is pressed (back to six on another month). */
const ledgerMonths = ref(6)
watch(ym, () => {
  ledgerMonths.value = 6
})
const ledger = computed(() => incomeLedger(store, ym.value, ledgerMonths.value))
/** A regular line as a row of the table (and of 정기 수입). */
function lineRow(l: LedgerLine, current: boolean): Row {
  const name = lineName(l)
  const memo =
    l.receipts.length === 1
      ? (l.receipts[0]!.note ?? '')
      : l.receipts.length > 1
        ? t('income.receiptsN', { n: l.receipts.length })
        : ''
  const note = [
    lineWhen(l) || t('income.noteRegular'),
    current ? t('income.noteThisMonth') : '',
    l.got ? t('dashboard.home.gotOn', { date: mdd(l.got) }) : '',
    memo,
  ]
    .filter(Boolean)
    .join(' · ')
  return {
    key: `${l.ym}:${l.key}`,
    ym: l.ym,
    date: lineDate(l),
    name,
    note,
    accountId: lineAccount(l),
    expected: fmtMoney(l.expected),
    got: l.received === null ? '—' : fmtMoney(l.received),
    mark: lineMark(l, name),
    open: l.received === null,
    line: l,
    current,
  }
}
const rows = computed<Row[]>(() =>
  ledger.value.flatMap((m) => {
    const current = m.ym === ym.value
    const lines = m.lines.map((l) => lineRow(l, current))
    const extras = m.extras.map((x): Row => ({
      key: `${m.ym}:x:${x.id}`,
      ym: m.ym,
      date: x.date,
      name: x.name,
      note: `${t('income.extraPill')} · ${t('income.once')}`,
      accountId: null,
      expected: '—',
      got: fmtMoney(x.amount),
      mark: extraMark(x),
      open: false,
      extra: x,
      current,
    }))
    return [...lines, ...extras].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  }),
)
const monthRows = computed(() => rows.value.filter((r) => r.current && r.line))
/** The month's lines that expect ₩0 and have nothing written: not in the table, but their 정기 수입 row takes an actual amount. */
const zeroRows = computed(() =>
  monthLines(store, ym.value)
    .filter((l) => !isWritten(l))
    .map((l) => lineRow(l, true)),
)
const regularRow = (itemId: string | null) =>
  monthRows.value.find((r) => r.line!.itemId === itemId) ??
  zeroRows.value.find((r) => r.line!.itemId === itemId)
/** a line's name in its buttons: the month's own lines by name, an earlier month's with its date */
const rowName = (r: Row) => (r.current ? r.name : `${r.name} ${mdd(r.date)}`)

// ---------- regular incomes (salary first) ----------
// A yearly income's next month is the one that counts it: the month shown when its date lies in this month's period,
// else the month incomeAt's `later` names (spec 018 S-4, review 6 finding 3).
const nextYm = (i: IncomeItem) => incomeNextYm(income.value, i.id, ym.value) ?? ym.value
const regular = computed(() => [
  {
    id: null as string | null,
    name: salaryName.value,
    rule: salaryRule.value,
    accountId: store.settings.payAccountId || null,
    amount: store.settings.netPay,
    row: regularRow(null),
  },
  ...store.incomes.map((i) => ({
    id: i.id as string | null,
    name: i.name,
    accountId: i.accountId,
    rule: [cycleText(i), i.cycle === 'yearly' ? t('income.next', { ym: ymText(nextYm(i)) }) : '']
      .filter(Boolean)
      .join(' · '),
    amount: i.amount,
    row: regularRow(i.id),
  })),
])

// ---------- the last six months: two-sided bars (more / less than expected), each month's numbers in its tooltip ----------
const history = computed(() => incomeHistory(store, ym.value))
const hist = computed<DiffBar[]>(() =>
  history.value.map((h) => ({
    label: monthShort(Number(h.ym.slice(5, 7))),
    value: h.diff,
    current: h.ym === ym.value,
    none: !h.written,
    short: h.diff === 0 ? '0' : (h.diff > 0 ? '+' : '−') + manLegend(Math.abs(h.diff)),
    tip: h.written
      ? t('income.histTip', {
          ym: ymText(h.ym),
          expected: fmtMoney(h.expected),
          total: fmtMoney(h.total),
          diff: signed(h.diff),
        })
      : t('income.histTipNone', { ym: ymText(h.ym), expected: fmtMoney(h.expected) }),
  })),
)
const histUp = computed(() => ({ label: t('income.histUp'), color: mark('rest') }))
const histDown = computed(() => ({ label: t('income.histDown'), color: mark('warn') }))
const avg = computed(() => averageDiff(history.value))

// ---------- the aside ----------
const days = computed(() =>
  [...monthRows.value].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
)
const next = computed(() => monthMoney(store, addYm(ym.value, 1)).income)
const transferDay = computed(() => Number(monthDatesOf(ym.value).transfer.date.slice(8)))
const sends = computed(
  () => money.value.dist.rows.filter((r) => r.kind !== 'remainder' && r.amount > 0).length,
)
const salaryKv = computed(() => [
  { k: t('income.aside.payDay'), v: salaryRule.value },
  {
    k: t('income.aside.account'),
    v: accountName(store.settings.payAccountId) || t('income.aside.noAccount'),
  },
  {
    k: t('income.aside.split'),
    v: t('income.aside.splitV', { day: transferDay.value, n: sends.value }),
  },
  avg.value
    ? {
        k: t('income.aside.avg', { n: avg.value.n }),
        v: signed(avg.value.avg),
        color: diffInk(avg.value.avg),
        strong: true,
        testid: 'income-avg',
      }
    : { k: t('income.aside.avgK'), v: t('income.aside.avgNone'), testid: 'income-avg' },
])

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
interface RcRow {
  itemId: string | null
  name: string
  when: string
  ym: string
}
const rcList = ref<RcRow | null>(null)
const act = ref<{ row: RcRow; of: Extract<ActualOf, { kind: 'income' }>; back: boolean } | null>(
  null,
)
const listed = computed(() =>
  rcList.value ? receiptsOf(store, rcList.value.itemId, rcList.value.ym) : [],
)
const listedSum = computed(() => listed.value.reduce((a, r) => a + r.amount, 0))
const ofReceipt = (row: RcRow, receipt: IncomeReceipt | null) => ({
  kind: 'income' as const,
  itemId: row.itemId,
  ym: row.ym,
  receipt,
})
function openLine(l: LedgerLine) {
  const row = { itemId: l.itemId, name: lineName(l), when: lineWhen(l), ym: l.ym }
  if (receiptsOf(store, l.itemId, l.ym).length) rcList.value = row
  else act.value = { row, of: ofReceipt(row, null), back: false }
}
const openRow = (r: Row) => {
  if (r.line) openLine(r.line)
  else if (r.extra) extraEdit.value = r.extra
}
/** The head's 실제 금액 넣기: the first line of the month still expected, else the salary's line. */
function writeFirst() {
  const r =
    monthRows.value.find((x) => x.open && x.line!.expected > 0) ??
    zeroRows.value.find((x) => x.open) ??
    monthRows.value.find((x) => x.line!.itemId === null) ??
    monthRows.value[0]
  if (r?.line) openLine(r.line)
  else salaryOpen.value = true
}
function openReceipt(receipt: IncomeReceipt | null) {
  const row = rcList.value!
  rcList.value = null
  act.value = { row, of: ofReceipt(row, receipt), back: true }
}
function actClosed() {
  const e = act.value
  act.value = null
  if (e?.back && receiptsOf(store, e.row.itemId, e.row.ym).length) rcList.value = e.row
}
const srcText = (r: IncomeReceipt) => t(`actual.src.${r.source ?? 'manual'}`)
const actOf = (r: IncomeReceipt | null): Actual | null =>
  r ? { amt: r.amount, date: r.date ?? '', src: r.source ?? 'manual', memo: r.note ?? '' } : null
/** The other amounts written for the same line that month (the dialog adds this one to them). */
const others = computed(() =>
  act.value
    ? receiptsOf(store, act.value.of.itemId, act.value.of.ym)
        .filter((r) => r.id !== act.value!.of.receipt?.id)
        .reduce((a, r) => a + r.amount, 0)
    : 0,
)
function effectLine(amt: number) {
  if (!act.value) return null
  const e = effectOf(act.value.of, amt)
  if (e.kind === 'left') {
    const d = e.after - e.before
    return {
      k: t('actual.effect'),
      v: t('actual.leftLine', {
        month: monthNameOf(e.ym),
        before: fmtMoney(e.before),
        after: fmtMoney(e.after),
      }),
      sub: t('actual.leftNote'),
      fg: d > 0 ? 'text-income-ink' : d < 0 ? 'text-warn-ink' : undefined,
    }
  }
  const name = e.accountId ? accName(e.accountId) : t('actual.noAccount')
  const v =
    e.before !== null && e.after !== null
      ? t('actual.accountLine', { name, before: fmtMoney(e.before), after: fmtMoney(e.after) })
      : t('actual.accountDiff', { name, amount: signed(-e.diff) })
  return {
    k: t('actual.effect'),
    v,
    sub: t('actual.accountNote'),
    fg: -e.diff > 0 ? 'text-income-ink' : -e.diff < 0 ? 'text-warn-ink' : undefined,
  }
}
/** A save or revert of an actual is on its way: the dialog's buttons are off, so a second click records no second receipt. */
const actBusy = ref(false)
async function runAct(fn: () => Promise<unknown>) {
  if (actBusy.value) return
  actBusy.value = true
  try {
    await fn()
    actClosed()
  } catch (e) {
    showToast((e as Error).message, { error: true })
  } finally {
    actBusy.value = false
  }
}
function saveAct(a: Actual) {
  const x = act.value?.of
  if (!x) return
  const body = {
    amount: a.amt,
    date: a.date || null,
    source: a.src ?? 'manual',
    note: a.memo ?? '',
  }
  return runAct(() =>
    saveItem('incomeReceipts', {
      ...(x.receipt ?? { id: '', itemId: x.itemId, ym: x.ym }),
      ...body,
    }),
  )
}
function clearAct() {
  const id = act.value?.of.receipt?.id
  if (id) return runAct(() => deleteItem('incomeReceipts', id))
}

// ---------- CSV (spec 022 R-7): the 받은 돈 table as shown, then the regular incomes ----------
function exportCsv() {
  const H = (k: string) => t(`income.csv.${k}` as MessageKey)
  const out: CsvCell[][] = [
    [
      H('section'),
      H('ym'),
      H('date'),
      H('name'),
      H('account'),
      H('expected'),
      H('received'),
      H('state'),
      H('note'),
    ],
  ]
  for (const r of rows.value) {
    const l = r.line
    out.push([
      r.extra ? H('extra') : H('got'),
      r.ym,
      r.date,
      r.name,
      accountName(r.accountId),
      l ? wonCell(l.expected) : null,
      l ? (l.received === null ? null : wonCell(l.received)) : wonCell(r.extra!.amount),
      r.mark.cls === 'ok' ? H('confirmed') : H('expectedState'),
      l && l.receipts.length > 1
        ? t('income.receiptsN', { n: l.receipts.length })
        : (l?.receipts[0]?.note ?? ''),
    ])
  }
  for (const g of regular.value)
    out.push([
      H('regular'),
      '',
      '',
      g.name,
      accountName(g.accountId),
      wonCell(g.amount),
      null,
      '',
      g.rule,
    ])
  downloadCsv(`allot-income-${ym.value}.csv`, out)
}
</script>

<template>
  <main
    class="income mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="income"
  >
    <PageHead
      :title="t('income.title')"
      :desc="headDesc"
      :csv="{ label: t('income.csvLabel', { month: monthName }), testid: 'income-csv' }"
      :add="{ label: t('income.writeActual'), icon: 'plus', testid: 'income-write' }"
      @csv="exportCsv"
      @add="writeFirst"
    >
      <template #month
        ><MonthPicker
          v-model="ym"
          :now="thisYm"
          :band="band"
          :group="t('income.monthNav')"
      /></template>
    </PageHead>
    <PageSub>
      <Pill
        tone="none"
        :tip="phaseTip"
        data-testid="income-phase"
        >{{ phaseText }}</Pill
      >
      <span
        v-if="period"
        class="text-12 text-ink-3 tabular-nums"
        data-testid="income-period"
        >{{ period }}</span
      >
      <template #actions>
        <Button
          sm
          icon="plus"
          data-testid="income-add-extra"
          @click="extraEdit = null"
          >{{ t('income.addExtra') }}</Button
        >
        <Button
          sm
          icon="plus"
          data-testid="income-add"
          @click="incEdit = null"
          >{{ t('income.add') }}</Button
        >
      </template>
    </PageSub>

    <div
      class="flex flex-wrap items-start gap-5 max-[760px]:gap-4 [&:has(>_.fpanel)]:grid [&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)] [&:has(>_.paside)]:grid [&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)]"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <!-- the three numbers and the bar (a phone: one card) -->
        <section
          v-if="phone"
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="income-summary"
          :aria-label="t('income.summaryLabel', { month: monthName })"
        >
          <div
            data-testid="isum"
            class="grid grid-cols-[repeat(3,_minmax(0,_1fr))] gap-2"
          >
            <span
              class="flex min-w-0 flex-col gap-0.75"
              data-kpi="expected"
              ><small class="text-12 font-semibold text-ink-3">{{
                t('income.expectedShort')
              }}</small
              ><b class="text-15 font-bold whitespace-nowrap tabular-nums">{{
                fmtMoney(income.expected)
              }}</b></span
            >
            <span
              class="flex min-w-0 flex-col gap-0.75"
              data-kpi="received"
              ><small class="text-12 font-semibold text-ink-3">{{ t('income.received') }}</small
              ><b class="text-15 font-bold whitespace-nowrap text-income-ink tabular-nums">{{
                fmtMoney(income.total)
              }}</b></span
            >
            <span
              class="flex min-w-0 flex-col gap-0.75"
              data-kpi="diff"
              ><small class="text-12 font-semibold text-ink-3">{{ t('income.diffToLeft') }}</small
              ><b
                :class="diffInk(income.diff)"
                class="text-15 font-bold whitespace-nowrap tabular-nums"
                >{{ signed(income.diff) }}</b
              ></span
            >
          </div>
          <span class="text-12 text-ink-3 tabular-nums">{{ diffNote }}</span>
          <RatioBar
            v-if="fig.got + fig.est > 0"
            :parts="bar"
            :label="t('income.barLabel', { month: monthName })"
          />
        </section>
        <template v-else>
          <section
            class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5"
            data-testid="income-summary"
            :aria-label="t('income.summaryLabel', { month: monthName })"
          >
            <StatTile
              data-kpi="expected"
              tone="in"
              :label="t('income.expected', { month: monthName })"
              :value="fmtMoney(income.expected)"
              :sub="t('income.regularN', { n: fig.regular })"
              :trend="incTrend('expected')"
            />
            <StatTile
              data-kpi="received"
              tone="in"
              :label="t('income.received')"
              :value="fmtMoney(income.total)"
              :sub="receivedNote"
              :trend="incTrend('total')"
            />
            <StatTile
              data-kpi="diff"
              :tone="income.diff < 0 ? 'warn' : 'rest'"
              :label="t('income.diffToLeft')"
              :value="signed(income.diff)"
              :sub="diffNote"
              :link="{ label: t('income.seeLeftShort'), to: '/' }"
              :trend="incTrend('diff')"
            />
          </section>
          <section
            class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
            data-testid="income-bar"
          >
            <div
              data-testid="sch"
              class="sch flex flex-wrap items-baseline justify-between gap-2"
            >
              <h2 class="m-0 text-15 font-bold">
                {{ t('income.barTitle') }}<HelpButton :text="t('income.barHelp')" />
              </h2>
              <span class="text-12 text-ink-3 tabular-nums">{{
                t('income.barBase', { amount: fmtMoney(income.expected) })
              }}</span>
            </div>
            <RatioBar
              v-if="fig.got + fig.est > 0"
              :parts="bar"
              :label="t('income.barLabel', { month: monthName })"
            />
            <span
              v-else
              class="text-12 text-ink-3"
              >{{ t('income.barNone') }}</span
            >
          </section>
        </template>

        <!-- rule 4 (user 2026-12-04): the page's tabs, outside the card, the same on a phone -->
        <Tabs
          v-model="tab"
          :items="tabs"
          :label="t('income.tabsLabel')"
        />
        <section
          :class="
            phone
              ? 'flex flex-col gap-2.5'
              : 'scard tcard flex min-w-0 flex-col gap-0 overflow-visible rounded-card border border-line bg-card p-0'
          "
        >
          <!-- 받은 돈: the last six months -->
          <div
            v-if="tab === 'got'"
            data-testid="income-month"
            :class="phone ? 'flex flex-col gap-2.5' : ''"
          >
            <div
              v-if="!phone"
              class="overflow-x-auto"
            >
              <table class="tbl itbl w-full border-collapse text-14">
                <thead>
                  <tr>
                    <th
                      class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                      scope="col"
                    >
                      {{ t('income.colDate') }}
                    </th>
                    <th
                      class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                      scope="col"
                    >
                      {{ t('income.colName') }}
                    </th>
                    <th
                      class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                      scope="col"
                    >
                      {{ t('income.colAccount') }}
                    </th>
                    <th
                      scope="col"
                      class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                    >
                      {{ t('income.colExpected') }}
                    </th>
                    <th
                      scope="col"
                      class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                    >
                      {{ t('income.colGot') }}
                    </th>
                    <th
                      class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                      scope="col"
                    >
                      {{ t('income.colState') }}
                    </th>
                    <th
                      class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                      scope="col"
                    >
                      <span class="sr-only">{{ t('income.colAction') }}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="r in rows"
                    :key="r.key"
                    :data-testid="
                      r.line
                        ? r.current
                          ? `inc-row-${r.line.key}`
                          : `inc-row-${r.ym}-${r.line.key}`
                        : `inc-extra-${r.extra!.id}`
                    "
                    :class="{ cur: r.current }"
                  >
                    <td
                      class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap text-ink-3 tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 [.tbl_tr.cur_&]:bg-hover"
                    >
                      {{ mdd(r.date) }}
                    </td>
                    <td
                      class="nmc w-full max-w-0 border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 [.tbl_tr.cur_&]:bg-hover"
                    >
                      <b
                        data-testid="nm"
                        v-ell
                        class="nm block max-w-full min-w-0 overflow-hidden font-semibold wrap-anywhere break-keep text-ellipsis whitespace-nowrap"
                        >{{ r.name }}</b
                      ><small
                        v-ell
                        class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
                        >{{ r.note }}</small
                      >
                    </td>
                    <td
                      class="w-[60%] max-w-0 min-w-26 border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 [.tbl_tr.cur_&]:bg-hover"
                    >
                      <Ell :text="accountName(r.accountId) || '—'" />
                    </td>
                    <td
                      class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap text-ink-3 tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 [.tbl_tr.cur_&]:bg-hover"
                    >
                      {{ r.expected }}
                    </td>
                    <td
                      class="r border-b border-b-pale px-4 py-3 text-right align-middle font-semibold whitespace-nowrap text-income-ink tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 [.tbl_tr.cur_&]:bg-hover"
                    >
                      {{ r.got }}
                    </td>
                    <td
                      class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 [.tbl_tr.cur_&]:bg-hover"
                    >
                      <Mark
                        :mark="r.mark"
                        focusable
                      />
                    </td>
                    <td
                      class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 [.tbl_tr.cur_&]:bg-hover"
                    >
                      <RowActions
                        :slots="1"
                        :items="[rowAct(r)]"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <template v-else>
              <div
                v-for="r in rows"
                :key="r.key"
                class="rcard flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3"
                :data-testid="
                  r.line
                    ? r.current
                      ? `inc-row-${r.line.key}`
                      : `inc-row-${r.ym}-${r.line.key}`
                    : `inc-extra-${r.extra!.id}`
                "
              >
                <div class="flex items-start justify-between gap-2.5">
                  <span
                    data-testid="nm"
                    class="nm flex min-w-0 flex-col gap-0.5"
                    ><b
                      class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold wrap-anywhere break-keep text-ellipsis whitespace-nowrap"
                      v-ell
                      >{{ r.name }}</b
                    ><small
                      class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
                      v-ell
                      >{{ mdd(r.date) }} · {{ r.note }}</small
                    ></span
                  ><Mark
                    :mark="r.mark"
                    focusable
                  />
                </div>
                <div class="rcb flex items-center justify-between gap-2.5">
                  <span
                    data-testid="nm"
                    class="nm flex min-w-0 flex-col gap-0.5"
                    ><small class="text-12 text-ink-3"
                      >{{ t('income.colExpected') }} {{ r.expected }}</small
                    ><b
                      class="text-16 font-bold wrap-anywhere break-keep whitespace-nowrap text-income-ink tabular-nums"
                      >{{ r.got }}</b
                    ></span
                  >
                  <RowActions
                    :slots="1"
                    :items="[rowAct(r)]"
                  />
                </div>
              </div>
            </template>
            <EmptyState
              v-if="!rows.length"
              :title="t('income.noRows')"
            />
            <div class="flex items-center gap-2.5 px-5 py-3 max-[760px]:px-3.5 max-[760px]:py-3">
              <Button
                sm
                icon="chev-d"
                data-testid="inc-more"
                @click="ledgerMonths += 6"
                >{{ t('income.moreMonths', { n: 6 }) }}</Button
              ><span class="text-12 text-ink-3">{{
                t('income.shownMonths', { n: ledgerMonths })
              }}</span>
            </div>
            <div
              class="tfoot flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-5 py-3"
              data-testid="inc-total"
            >
              <span class="inline-flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
                <b
                  >{{ t('income.totalOf', { month: monthName })
                  }}<HelpButton :text="t('income.footHint')"
                /></b>
                <span class="text-12 text-ink-3"
                  >{{ t('income.colExpected') }} {{ fmtMoney(income.expected) }}</span
                >
                <b>{{ fmtMoney(income.total) }}</b>
                <b :class="diffInk(income.diff)">{{ signed(income.diff) }}</b>
                <span
                  class="text-12 text-ink-3"
                  data-testid="confirmed-n"
                  >{{ t('income.confirmedN', { n: fig.confirmed, m: monthRows.length }) }}</span
                >
              </span>
              <span class="grow" />
              <Button
                sm
                icon="plus"
                @click="extraEdit = null"
                >{{ t('income.writeExtra') }}</Button
              >
            </div>
          </div>

          <!-- 정기 수입 -->
          <div
            v-if="tab === 'regular'"
            data-testid="income-regular"
            :class="phone ? 'flex flex-col gap-2.5' : ''"
          >
            <div
              :class="
                phone
                  ? 'flex items-center gap-2'
                  : 'tfoot top flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-b-line px-5 py-3 [border-top:0]'
              "
            >
              <b>{{ t('income.regularTitle') }}</b><span class="grow" />
              <Button
                sm
                icon="plus"
                @click="incEdit = null"
                >{{ t('income.regularAdd') }}</Button
              >
            </div>
            <div
              v-for="g in regular"
              :key="g.id ?? 'salary'"
              :class="
                phone
                  ? 'rcard flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3'
                  : 'rgrow flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-t-line px-5 py-3.5 max-[760px]:px-3.5 max-[760px]:py-3 [.tfoot.top+&]:[border-top:0]'
              "
              :data-testid="g.id === null ? 'reg-salary' : `reg-${g.id}`"
            >
              <span
                data-testid="nm"
                class="nm [.rcard_&]:flex [.rcard_&]:min-w-0 [.rcard_&]:flex-col [.rcard_&]:gap-0.5 [.rgrow_&]:flex [.rgrow_&]:min-w-0 [.rgrow_&]:[flex:1_1_220px] [.rgrow_&]:flex-col [.rgrow_&]:gap-0.5"
                ><b
                  class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap [.rcard_.nm_&]:text-15 [.rcard_.nm_&]:font-semibold [.rcard_.nm_&]:wrap-anywhere [.rcard_.nm_&]:break-keep [.rgrow_.nm_&]:text-15 [.rgrow_.nm_&]:font-semibold [.rgrow_.nm_&]:wrap-anywhere [.rgrow_.nm_&]:break-keep"
                  v-ell
                  >{{ g.name }}</b
                ><small
                  class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap [.rcard_.nm_&]:text-12 [.rcard_.nm_&]:text-ink-3 [.rgrow_.nm_&]:text-12 [.rgrow_.nm_&]:text-ink-3"
                  v-ell
                  >{{ g.rule
                  }}<template v-if="phone && accountName(g.accountId)">
                    · {{ accountName(g.accountId) }}</template
                  ></small
                ></span
              >
              <span
                v-if="!phone"
                class="[flex:1_1_140px] text-12 text-ink-3"
                ><Ell :text="accountName(g.accountId) || '—'"
              /></span>
              <b class="text-15 font-semibold whitespace-nowrap text-income-ink tabular-nums">{{
                fmtMoney(g.amount)
              }}</b>
              <RowActions
                :slots="2"
                :items="[
                  g.row?.open
                    ? {
                        icon: 'receipt',
                        label: t('actual.writeName', { name: g.name }),
                        tip: t('income.writeActual'),
                        kind: 'pri',
                        onClick: () => openRow(g.row!),
                      }
                    : g.row
                      ? {
                          icon: 'receipt',
                          label: t('actual.fixName', { name: g.name }),
                          tip: t('actual.fix'),
                          onClick: () => openRow(g.row!),
                        }
                      : null,
                  {
                    icon: 'pencil',
                    label: t('income.fixName', { name: g.name }),
                    tip: t('kit.edit'),
                    onClick: () => editRegular(g.id),
                  },
                ]"
              />
            </div>
          </div>

          <!-- 예상과의 차이: the last six months -->
          <div
            v-if="tab === 'diff'"
            :class="
              phone
                ? 'scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3'
                : '[.tcard_&]:flex [.tcard_&]:flex-col [.tcard_&]:gap-3.5 [.tcard_&]:px-5 [.tcard_&]:pt-4.5 [.tcard_&]:pb-5'
            "
            data-testid="income-history"
          >
            <DiffBars
              :bars="hist"
              :up="histUp"
              :down="histDown"
              :empty="{ label: t('income.histNone') }"
              :side="phone ? 80 : 96"
              data-testid="income-history-bars"
              :label="
                t('income.historyLabel', {
                  list: hist
                    .map((h) => `${h.label} ${h.none ? t('income.histNone') : h.short}`)
                    .join(', '),
                })
              "
            />
            <span class="text-12 text-ink-3 tabular-nums"
              ><template v-if="avg"
                >{{ t('income.avgLine', { n: avg.n }) }}
                <b :class="diffInk(avg.avg)">{{ signed(avg.avg) }}</b></template
              ><HelpButton :text="t('income.historyNote')"
            /></span>
          </div>
        </section>
      </div>

      <!-- the aside: shows only -->
      <aside
        class="paside flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="t('income.box.title', { month: monthName })"
        data-testid="income-box"
      >
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="income-salary"
        >
          <h2 class="m-0 text-15 font-bold">{{ salaryName }}</h2>
          <KvList :items="salaryKv" />
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 class="m-0 text-15 font-bold">
              {{ t('income.aside.changeTitle') }}<HelpButton :text="t('income.aside.changeText')" />
            </h2>
            <OpenLink
              to="/"
              :name="t('shell.pages.home')"
            />
          </div>
          <span class="text-12 text-ink-3 tabular-nums"
            >{{ t('income.aside.leftNow') }}
            <b
              :class="left < 0 ? 'text-warn-ink' : 'text-rest-ink'"
              data-testid="box-left"
              >{{ fmtMoney(left) }}</b
            ></span
          >
          <span class="text-12 text-ink-3 tabular-nums"
            >{{ t('income.box.leftTitle') }}
            <b
              :class="diffInk(income.diff)"
              data-testid="box-diff"
              >{{ signed(income.diff) }}</b
            ></span
          >
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <!-- rule 5: the next three days; the link opens the 받은 돈 tab, which lists them all -->
          <CapList
            :rows="days"
            :max="3"
            :key-of="(r) => r.key"
            :title="t('income.box.days')"
            :hint="t('income.box.count', { n: days.length })"
            :more-label="t('income.box.daysAll')"
            @more="tab = 'got'"
          >
            <template #default="{ row: r }"
              ><PanelRow
                :data-income="r.line!.key"
                :name="r.name"
                :sub="`${mdd(r.date)} · ${r.accountId ? accountName(r.accountId) : t('income.box.toLeft')}`"
                :dot="mark('in')"
                :amount="r.mark.main"
                :mark="r.mark"
                @receipt="openRow(r)"
            /></template>
          </CapList>
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 class="m-0 text-15 font-bold">
              {{ t('income.box.next', { month: monthNameOf(addYm(ym, 1)) })
              }}<HelpButton :text="`${t('income.desc')}\n${t('income.box.foot')}`" />
            </h2>
            <span class="text-12 text-ink-3">{{
              t('income.box.nextHint', { n: next.rows.filter((r) => r.expected > 0).length })
            }}</span>
          </div>
          <b
            class="text-22 font-bold tabular-nums"
            data-testid="box-next"
            >{{ fmtMoney(next.expected) }}</b
          >
        </section>
      </aside>
    </div>

    <IncomeEditor
      v-if="incEdit !== undefined"
      :initial="incEdit"
      :month="month"
      @close="incEdit = undefined"
    />
    <SalaryEditor
      v-if="salaryOpen"
      @close="salaryOpen = false"
    />
    <ExtraIncomeEditor
      v-if="extraEdit !== undefined"
      :initial="extraEdit"
      :date="extraDate"
      :today="today"
      @close="extraEdit = undefined"
    />

    <!-- 실제 금액 넣기 (spec 020 R-3, R-5) -->
    <ActualDialog
      v-if="act"
      :key="act.of.receipt?.id ?? `new-${act.row.ym}-${act.row.itemId}`"
      :name="act.row.name"
      :when="act.row.when"
      :est="expectedOf(act.of)"
      :act="actOf(act.of.receipt)"
      income
      :salary="act.row.itemId === null"
      :others="others"
      :today="today"
      :effect="effectLine"
      :busy="actBusy"
      @close="actClosed"
      @save="saveAct"
      @clear="clearAct"
    />

    <!-- the month's receipts of one line -->
    <Dialog
      v-if="rcList"
      :title="t('income.receipt.title', { name: rcList.name, month: monthNameOf(rcList.ym) })"
      :hint="t('income.receipt.listDesc')"
      @close="rcList = null"
    >
      <div
        role="list"
        data-testid="receipt-list"
        class="flex flex-col"
      >
        <ListRow
          v-for="r in listed"
          :key="r.id"
          icon="receipt"
          tone="in"
          :name="r.date ? fmtDate(r.date) : t('income.receipt.noDate')"
          :sub="[srcText(r), r.note].filter(Boolean).join(' · ')"
          :amount="fmtMoney(r.amount)"
          :edit-label="t('income.receipt.editName', { amount: fmtMoney(r.amount) })"
          @pick="openReceipt(r)"
          @edit="openReceipt(r)"
        />
      </div>
      <SumLine
        :name="t('income.total')"
        :value="fmtMoney(listedSum)"
        data-testid="receipt-sum"
      />
      <template #foot>
        <Button
          sm
          icon="plus"
          @click="openReceipt(null)"
          >{{ t('income.receipt.add') }}</Button
        >
        <span class="grow" />
        <Button
          sm
          kind="ghost"
          @click="rcList = null"
          >{{ t('common.close') }}</Button
        >
      </template>
    </Dialog>
  </main>
</template>
