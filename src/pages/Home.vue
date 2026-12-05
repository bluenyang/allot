<script setup lang="ts">
// 현황 (spec 019 S-13, S-14; spec 022 R-4; spec 023 R-4: 이달 숫자 · 할 일 · 다가오는 7일, nothing else). The head: the
// date and what happens today, the month, CSV and 기록 추가; under it the basis, the phase and the month's dates. The four
// numbers 들어옴 · 보냄 · 빠짐 · 여유 — each tile one button that opens what makes it in the large dialog (a bottom sheet on a
// phone; `?box=`) — and the bar 배분. Then two cards: 할 일 (the salary to write, the AI proposals waiting, a left over
// short, and the check items, added, changed, done and deleted here) and 다가오는 7일 (payments, rounds, the pay, the
// split, plan changes and own dates by date; the actual amount is written on a payment's line). What left the screen
// lives on: every payment and the plan changes, the transfer calculation and the leftover after it in 지출 › 구독; the
// automatic transfers and where the left over goes in 흐름; the proposals in 대기 중인 변경; the dates in 일정. The
// numbers are monthMoney's (src/components/home/useHome.ts).
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import ActualDialog from '../components/ui/ActualDialog.vue'
import Button from '../components/ui/Button.vue'
import Card from '../components/ui/Card.vue'
import ChoiceCards from '../components/ui/ChoiceCards.vue'
import Dialog from '../components/ui/Dialog.vue'
import Dropdown from '../components/ui/Dropdown.vue'
import Field from '../components/ui/Field.vue'
import LedgerRow from '../components/ui/LedgerRow.vue'
import OverBar from '../components/ui/OverBar.vue'
import PageHead from '../components/ui/PageHead.vue'
import PageSub from '../components/ui/PageSub.vue'
import CardGrid from '../components/ui/CardGrid.vue'
import DetailDialog from '../components/ui/DetailDialog.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import RowActions from '../components/ui/RowActions.vue'
import { vEll } from '../lib/ell'
import StatTile from '../components/ui/StatTile.vue'
import Icon from '../components/ui/Icon.vue'
import IconButton from '../components/ui/IconButton.vue'
import KvTiles from '../components/ui/KvTiles.vue'
import MonthPicker, { type MonthBand } from '../components/ui/MonthPicker.vue'
import Note from '../components/ui/Note.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import PanelSection from '../components/ui/PanelSection.vue'
import Pill from '../components/ui/Pill.vue'
import Switch from '../components/ui/Switch.vue'
import TextButton from '../components/ui/TextButton.vue'
import TextInput from '../components/ui/TextInput.vue'
import { markOf, type Actual, type MarkView } from '../components/ui/mark'
import { mark, NONE, type Tone } from '../components/ui/tone'
import type { IconName } from '../components/ui/icons'
import { flowTo, mdShort, signed, useHome } from '../components/home/useHome'
import { deleteItem, saveItem, store, subName } from '../lib/store'
import { useEditor } from '../lib/useEditor'
import { notReady, view } from '../lib/view'
import { monthDatesOf, periodLabel, ymOfDay } from '../lib/month'
import { homeTodos, nextDays, type DuePay } from '../lib/home-lists'
import { calendarEvents, calTone, kindLabel } from '../lib/calendar-events'
import { accName, barName } from '../lib/flow-look'
import { DEFAULT_EVENT_KIND, EVENT_KINDS, eventKindLabel, roundSuffix } from '../lib/labels'
import { fmtDate, fmtMoney } from '../lib/display'
import { monthLong, monthShort, weekdayShort } from '../lib/format'
import { whenShort } from '../lib/event-when'
import { vTip } from '../lib/tooltip'
import { showToast } from '../lib/toast'
import { localToday } from '../lib/now'
import { effectOf, expectedOf, recordOf, type ActualOf } from '../lib/actuals'
import { addYm, barKeyOf, parseDate, phaseNumbers, ymd, ymOf } from '../lib/calc'
import {
  canUndo, changed, decide, fieldName, listFor, loadProposals, money, proposals, proposalTitle, rowFields, rowLabel, rowTitle, shown, summary, tableName, undo, when, worded,
  type Proposal,
} from '../lib/proposals'
import { t, lang, type MessageKey } from '../i18n'
import type { EventKind } from '../data/types'

const now = localToday()
const today = ymd(now)
const thisYm = ymOfDay(today)
const router = useRouter()
const route = useRoute()
const ym = computed({ get: () => view.ym, set: (v: string) => { if (v) view.ym = v } })
const h = useHome(ym, now)
const fig = h.fig
const dist = h.dist
const dates = h.dates
const year = computed(() => Number(ym.value.slice(0, 4)))
const month = computed(() => Number(ym.value.slice(5, 7)))
const monthTitle = computed(() => t('dashboard.monthText', { year: year.value, month: lang.value === 'en' ? monthLong(month.value) : month.value }))
const isNow = computed(() => ym.value === thisYm)

// ---------- the head: today and the month's dates, the phase ----------
const dayDiff = (iso: string) => Math.round((parseDate(iso).getTime() - parseDate(today).getTime()) / 86_400_000)
/** "12월 25일 금요일 · 오늘 월급날, 내일 분배": today and what the pay and the split do soon (this month only). */
const headDesc = computed(() => {
  if (!isNow.value) return [monthTitle.value, periodLabel(ym.value)].filter(Boolean).join(' · ')
  const dateText = now.toLocaleDateString(lang.value === 'en' ? 'en-US' : 'ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })
  const p = dayDiff(dates.value.pay.date)
  const x = dayDiff(dates.value.transfer.date)
  const bits = [p === 0 ? d22('payToday') : p > 0 && p <= 14 ? d22('payIn', { n: p }) : '', x === 0 ? d22('xferToday') : x === 1 ? d22('xferTomorrow') : x > 1 && x <= 14 ? d22('xferIn', { n: x }) : ''].filter(Boolean)
  return bits.length ? `${dateText} · ${bits.join(', ')}` : dateText
})
const period = computed(() => periodLabel(ym.value))
const phaseNo = computed(() => (dist.value.phase ? phaseNumbers(store.phases)[dist.value.phase.id] ?? 0 : 0))
const phaseText = computed(() => (dist.value.phase ? t('flow.phaseChip', { n: phaseNo.value, name: dist.value.phase.name }) : t('shell.outOfPhase')))
const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))
/** The month picker's band under each month: the phase it belongs to (as the gallery: alternate phases neutral / brand). */
const band = (m: string): MonthBand | undefined => {
  const p = store.phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
  if (!p) return undefined
  const n = phaseNumbers(store.phases)[p.id] ?? 0
  const two = n % 2 === 0
  return { color: two ? 'var(--brand)' : 'var(--c-none)', note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined, noteColor: two ? 'var(--brand)' : 'var(--ink-2)', aria: t('flow.phaseChip', { n, name: p.name }) }
}
const moved = (s: 'before' | 'after' | null) => (s === 'before' ? t('dashboard.movedBefore') : s === 'after' ? t('dashboard.movedAfter') : '')
/** The note after a monthly date: moved, or no business day within the limit (review 2, F3). */
const note = (x: { shifted: 'before' | 'after' | null; unresolved?: true }) =>
  x.unresolved ? ` (${t('calendar.noBizDay')})` : x.shifted === 'before' ? ` (${t('calendar.before')})` : x.shifted === 'after' ? ` (${t('calendar.after')})` : ''
const md = (s: string) => { const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})` }
const cardBillsTip = computed(() => [t('dashboard.cardBillsTip'), ...h.cardBills.value.map(({ card, at }) => t('dashboard.cardBillLine', { name: card.name, date: md(at.date) }) + note(at))].join('\n'))

// ---------- the four numbers and the bar ----------
type Box = 'inc' | 'send' | 'out' | 'rest'
const BOXES: readonly Box[] = ['inc', 'send', 'out', 'rest']
const box = computed<Box | ''>(() => (BOXES.includes(route.query.box as Box) ? (route.query.box as Box) : ''))
const closeBox = () => { const q: LocationQueryRaw = { ...route.query }; delete q.box; void router.replace({ query: q }) }
const openBox = (k: Box) => { void router.replace({ query: { ...route.query, box: k } }) }
const d22 = (k: string, p?: Record<string, unknown>) => t(`dashboard.home.d22.${k}` as MessageKey, p as never)
const d23 = (k: string) => t(`dashboard.home.d23.${k}` as MessageKey)
/** 빠짐's line: the month's spendings by kind (구독 · 할부 · 일반 · 생활), as the design writes it. */
const outKinds = computed(() => {
  const c = { sub: 0, inst: 0, one: 0, living: 0 }
  for (const o of h.outs.value) { if (o.spending.how === 'installment') c.inst++; else c.one++ }
  for (const o of h.payOuts.value) { if (o.kind === 'sub') c.sub++; else c.living++ }
  const parts = [[c.sub, 'kindSub'], [c.inst, 'kindInst'], [c.one, 'kindOne'], [c.living, 'kindLiving']] as const
  return parts.filter(([n]) => n > 0).map(([n, k]) => d22(k, { n })).join(' · ') || d22('noOut')
})
const tiles = computed(() => {
  const f = fig.value
  const waiting = h.salary.value.received === null
  const diff = h.income.value.diff
  const state = waiting ? d22('inExpected') : diff === 0 ? t('dashboard.home.kpi.asExpected') : t('dashboard.home.vsExpected', { amount: signed(diff) })
  return [
    { k: 'inc' as const, tone: 'in' as Tone, label: t('dashboard.home.kpi.in'), value: fmtMoney(f.in), sub: d22('inSub', { day: Number(dates.value.pay.date.slice(8)), state }), warn: '' },
    { k: 'send' as const, tone: 'out' as Tone, label: t('dashboard.home.kpi.send'), value: fmtMoney(f.send),
      sub: d22('sendSub', { n: h.sends.value.length, day: Number(dates.value.transfer.date.slice(8)) }), warn: '' },
    { k: 'out' as const, tone: 'spend' as Tone, label: t('dashboard.home.kpi.out'), value: fmtMoney(f.out), sub: outKinds.value, warn: '' },
    { k: 'rest' as const, tone: 'rest' as Tone, label: t('dashboard.home.kpi.rest'), value: fmtMoney(f.rest),
      sub: { text: d22('restSub'), tip: [t('dashboard.home.kpi.left', { amount: fmtMoney(f.left) }), t('dashboard.home.kpi.spent', { amount: f.out ? `−${fmtMoney(f.out)}` : fmtMoney(0) })].join('\n') },
      warn: f.short ? d22('shortChip') : '' },
  ]
})
/**
 * The bar of where the money goes, in the meaning colours only (user, 2026-12-03: too many colours): 보냄 · 빠짐, then
 * 여유 (or the part past 들어옴, hatched). The labels inside 보냄 (생활 · 구독 · 저축 · 투자 · 기타) are in its tooltip.
 */
const bar = computed(() => {
  const f = fig.value
  const kinds = new Map<string, number>()
  for (const o of h.sends.value) { const k = barName(barKeyOf(o.kind)); kinds.set(k, (kinds.get(k) ?? 0) + o.amount) }
  const tip = [...kinds].filter(([, v]) => v > 0).map(([k, v]) => `${k} ${fmtMoney(v)}`).join('\n')
  return [
    { label: t('dashboard.home.kpi.send'), value: f.send, color: mark('out'), tip },
    { label: t('dashboard.home.kpi.out'), value: f.out, color: mark('spend') },
  ]
})
const barLabel = computed(() => t('dashboard.home.barLabel', { month: monthShort(month.value), list: [...bar.value, { label: t('dashboard.home.kpi.rest'), value: fig.value.rest }].map((p) => `${p.label} ${fmtMoney(p.value)}`).join(', ') }))
const barHint = computed(() => {
  const outSum = fig.value.send + fig.value.out
  return outSum > fig.value.in ? d22('whereHintOut', { amount: fmtMoney(outSum) }) : d22('whereHintIn', { amount: fmtMoney(fig.value.in) })
})
const openChecks = computed(() => store.checks.filter((c) => !c.done).length)
const blockOf = (iso: string) => ({ m: monthShort(Number(iso.slice(5, 7))), d: String(Number(iso.slice(8, 10))) })

// ---------- 다가오는 7일 (R-4, D-5) ----------
const payName = (p: DuePay) => (p.kind === 'sub' ? p.sub.name : p.spending.name)
const paySub = (p: DuePay) => (p.kind === 'sub' ? p.sub.plan || '—' : roundSuffix(p.spending, p.round) || t('dashboard.spendOne'))
const payOf = (p: DuePay): ActualOf => (p.kind === 'sub' ? { kind: 'sub', sub: p.sub, ym: ymOfDay(ymd(p.date)) } : { kind: 'round', spending: p.spending, round: p.round })
const plusDays = (iso: string, n: number) => ymd(new Date(parseDate(iso).getTime() + n * 86_400_000))
const next7 = computed(() => nextDays(h.pays.value, calendarEvents(today, plusDays(today, 45), today), today, 7))
const TONE_OF: Record<string, Tone | 'ink'> = { in: 'in', send: 'out', spend: 'spend', plan: 'ink', none: 'ink' }
const nextRows = computed(() => next7.value.rows.map((x) => ({
  ...x, tone: TONE_OF[calTone(x.kind)] ?? 'ink',
  sub: x.pay ? `${kindLabel(x.kind)} · ${paySub(x.pay)}` : [kindLabel(x.kind), x.ev?.name && x.ev.title !== x.ev.name ? x.ev.title : ''].filter(Boolean).join(' · '),
  amount: x.pay ? payMark(x.pay).main : x.krw ? fmtMoney(x.krw) : '',
})))

// ---------- the actual-amount dialog (spec 020 R-3, R-5) ----------
interface ActOpen { of: ActualOf; name: string; when?: string }
const act = ref<ActOpen | null>(null)
/** The written amount of a line in the kit's words (an income: its one receipt). */
function actualOf(x: ActualOf): Actual | null {
  const r = x.kind === 'income' ? x.receipt : recordOf(x) ?? null
  return r ? { amt: r.amount, date: r.date ?? '', src: r.source, memo: r.note ?? '' } : null
}
/** The 예상 / 확인됨 mark of a line, with what is written for it. */
const markFor = (x: ActualOf, name: string): MarkView => markOf(expectedOf(x), actualOf(x), { name, income: x.kind === 'income' })
const payMark = (p: DuePay) => markFor(payOf(p), payName(p))
const openPay = (p: DuePay) => { act.value = { of: payOf(p), name: payName(p), when: md(ymd(p.date)) } }
// 월급 받은 금액 (spec 020 R-5): the month's one receipt is changed in it, a new one written when there is none; with
// several the income page's list holds them (it is where one of them is changed or another added)
const salaryReceipts = computed(() => store.incomeReceipts.filter((r) => r.itemId === null && r.ym === ym.value))
function openIncome(itemId: string | null, name: string, whenText?: string) {
  const rs = store.incomeReceipts.filter((r) => r.itemId === itemId && r.ym === ym.value)
  if (rs.length > 1) return void router.push('/income')
  act.value = { of: { kind: 'income', itemId, ym: ym.value, receipt: rs[0] ?? null }, name, when: whenText }
}
const openSalary = () => openIncome(null, t('dashboard.home.salary'), t('dashboard.home.monthlyOn', { day: store.settings.payDay }))
const monthName = (m: string) => monthLong(Number(m.slice(5, 7)))
function effectLine(amt: number) {
  if (!act.value) return null
  const e = effectOf(act.value.of, amt)
  if (e.kind === 'left') {
    const d = e.after - e.before
    return { k: t('actual.effect'), v: t('actual.leftLine', { month: monthName(e.ym), before: fmtMoney(e.before), after: fmtMoney(e.after) }), sub: t('actual.leftNote'), fg: d > 0 ? 'var(--in-ink)' : d < 0 ? 'var(--warn-ink)' : undefined }
  }
  const name = e.accountId ? accName(e.accountId) : t('actual.noAccount')
  const v = e.before !== null && e.after !== null ? t('actual.accountLine', { name, before: fmtMoney(e.before), after: fmtMoney(e.after) }) : t('actual.accountDiff', { name, amount: signed(-e.diff) })
  return { k: t('actual.effect'), v, sub: t('actual.accountNote'), fg: -e.diff > 0 ? 'var(--in-ink)' : -e.diff < 0 ? 'var(--warn-ink)' : undefined }
}
async function runAct(fn: () => Promise<unknown>) {
  try {
    await fn()
    act.value = null
  } catch (e) {
    showToast((e as Error).message, { error: true })
  }
}
function saveAct(a: Actual) {
  const x = act.value?.of
  if (!x) return
  const body = { amount: a.amt, date: a.date || null, source: a.src ?? 'manual', note: a.memo ?? '' }
  if (x.kind === 'income') return runAct(() => saveItem('incomeReceipts', { ...(x.receipt ?? { id: '', itemId: x.itemId, ym: x.ym }), ...body }))
  const rec = recordOf(x)
  if (rec) return runAct(() => saveItem('actuals', { ...rec, ...body }))
  const key = x.kind === 'sub' ? { subject: 'sub' as const, subId: x.sub.id, ym: x.ym }
    : x.spending.how === 'lump' ? { subject: 'spend' as const, spendingId: x.spending.id }
    : { subject: 'round' as const, spendingId: x.spending.id, roundNo: x.round.no }
  return runAct(() => saveItem('actuals', { id: '', ...key, ...body }))
}
function clearAct() {
  const x = act.value?.of
  if (!x) return
  const id = (x.kind === 'income' ? x.receipt : recordOf(x))?.id
  if (id) return runAct(() => deleteItem(x.kind === 'income' ? 'incomeReceipts' : 'actuals', id))
}

// ---------- the info box: 할 일 and the numbers' details ----------
// the check items are the card's own list (spec 023 R-4), not a to-do line of their own
const todos = computed(() => homeTodos({ salaryWaiting: h.salary.value.received === null, ym: ym.value, thisYm, proposals: store.pendingProposals, openChecks: 0, short: fig.value.short }).map((k) => {
  if (k === 'salary') return { key: k, title: t('dashboard.home.todo.salary'), reason: t('dashboard.home.todo.salarySub', { date: mdShort(dates.value.pay.date) }), btn: t('dashboard.home.todo.write'), go: openSalary }
  if (k === 'ai') return { key: k, title: t('dashboard.home.todo.ai', { n: store.pendingProposals }), reason: t('dashboard.home.todo.aiSub'), btn: t('dashboard.home.todo.see'), go: () => { void router.push('/pending') } }
  return { key: k, title: t('dashboard.home.todo.short'), reason: t('dashboard.home.todo.shortSub', { amount: fmtMoney(-fig.value.rest) }), btn: t('dashboard.home.todo.see'), go: () => openBox('rest') }
}))
const boxTitle = computed(() => (box.value ? t(`dashboard.home.box.${box.value}Title` as MessageKey) : ''))
/** The income lines: expected, received and the difference, with the state; then the other incomes of the month. */
const inRows = computed(() => h.income.value.rows.map((r) => {
  const item = r.key === 'salary' ? null : store.incomes.find((i) => i.id === r.key)
  const itemId = item ? item.id : null
  const dated = store.incomeReceipts.filter((x) => x.ym === ym.value && x.itemId === itemId && x.date).map((x) => x.date!).sort().at(-1)
  const name = r.name ?? t('dashboard.home.salary')
  const whenText = item?.cycle === 'yearly' && item.month ? t('dashboard.home.yearlyOn', { month: monthShort(item.month), day: r.day }) : t('dashboard.home.monthlyOn', { day: r.day })
  const state = r.received === null ? t('dashboard.home.waiting') : dated ? t('dashboard.home.gotOn', { date: mdShort(dated) }) : t('dashboard.home.got')
  const m = markOf(r.expected, r.received === null ? null : { amt: r.received, date: dated, src: 'manual' }, { name, income: true })
  return { key: r.key, itemId, name, whenText, sub: `${whenText} · ${state}`, mark: m }
}))
/** The month's spendings taken off 여유 that no target sends (rc2-11 item 1), each round once. */
const outRows = computed(() => h.outs.value.map((o) => {
  const of: ActualOf = { kind: 'round', spending: o.spending, round: o.round }
  return { key: `${o.spending.id}-${o.round.no}-${o.kind}`, name: o.spending.name, of, amount: o.amount, sub: [roundSuffix(o.spending, o.round) || t('dashboard.spendOne'), mdShort(o.round.date)].join(' · '), mark: markFor(of, o.spending.name) }
}))
/** The subscriptions paid from the pay account that no target sends (spec 019 S-31): off 여유 too. */
const payOutRows = computed(() => h.payOuts.value.map((o, i) => {
  const s = o.kind === 'sub' ? store.subscriptions.find((x) => x.id === o.id) : undefined
  const of: ActualOf | null = s ? { kind: 'sub', sub: s, ym: ym.value } : null
  return { key: `po-${o.kind}-${o.id}-${i}`, name: o.name, of, amount: o.amount, sub: t('dashboard.home.payOutSub', { date: mdShort(o.date) }), mark: of ? markFor(of, o.name) : undefined }
}))

// ---------- 확인할 것 ----------
const chkEd = useEditor('checks', () => ({ id: '', text: '', done: false }), (c) => (!c.text.trim() ? t('dashboard.needDetails') : null))
const asking = ref(false)
/** open ones first, then the done ones (each in the order they were made) */
const checksSorted = computed(() => [...store.checks.filter((c) => !c.done), ...store.checks.filter((c) => c.done)])
const toggle = (c: (typeof store.checks)[number]) => { saveItem('checks', { ...c, done: !c.done }).catch((e: Error) => showToast(e.message, { error: true })) }
async function removeCheck() { asking.value = false; await chkEd.remove() }

// ---------- 기록 추가 (spec 010 S-6): what to record first, then its fields ----------
type AddKind = 'todo' | 'event' | 'sub' | 'oneoff'
const adding = ref(false)
const addKind = ref<AddKind>('todo')
const addText = ref('')
const evTitle = ref('')
// an event's month is a calendar month (spec 018 S-3): today's, whatever the month basis names today's period
const evWhen = ref(ymOf(now))
const evKind = ref<EventKind>(DEFAULT_EVENT_KIND)
const addError = ref('')
const addBusy = ref(false)
const ADD_KINDS = computed(() => [
  { id: 'todo' as const, label: t('addRecord.todo'), desc: t('addRecord.todoHint') },
  { id: 'event' as const, label: t('addRecord.event'), desc: t('addRecord.eventHint') },
  { id: 'sub' as const, label: t('addRecord.sub'), desc: t('addRecord.subHint') },
  { id: 'oneoff' as const, label: t('addRecord.oneoff'), desc: t('addRecord.oneoffHint') },
])
const evKinds = computed(() => EVENT_KINDS.map((k) => [k, eventKindLabel(k)] as const))
function openAdd(k: AddKind) {
  addKind.value = k
  addText.value = ''
  evTitle.value = ''
  evWhen.value = ymOf(now)
  evKind.value = DEFAULT_EVENT_KIND
  addError.value = ''
  adding.value = true
}
watch(addKind, () => { addError.value = '' })
async function saveAdd() {
  addError.value = ''
  if (addKind.value === 'sub' || addKind.value === 'oneoff') {
    adding.value = false
    // the spending page opens its add editors (spec 012 S-3)
    void router.push(addKind.value === 'sub' ? '/spend/subs?add' : '/spend/general?add')
    return
  }
  if (addKind.value === 'todo' && !addText.value.trim()) return void (addError.value = t('dashboard.needDetails'))
  if (addKind.value === 'event') {
    if (!evTitle.value.trim()) return void (addError.value = t('timeline.needDetails'))
    if (!/^\d{4}-\d{2}(~\d{2})?$/.test(evWhen.value)) return void (addError.value = t('timeline.needWhen'))
  }
  addBusy.value = true
  try {
    if (addKind.value === 'todo') await saveItem('checks', { id: '', text: addText.value, done: false })
    else await saveItem('events', { id: '', when: evWhen.value, kind: evKind.value, title: evTitle.value, state: 'todo' })
    showToast(t('addRecord.saved'))
    adding.value = false
  } catch (e) {
    addError.value = (e as Error).message
  } finally {
    addBusy.value = false
  }
}
</script>

<template>
  <main class="main home" data-testid="home">
    <PageHead :title="t('shell.pages.home')" :desc="headDesc" :csv="{ label: t('dashboard.exportLabel', { month: monthTitle }) }"
      :add="{ label: t('shell.addRecord'), icon: 'plus' }" @csv="h.exportCsv" @add="openAdd('todo')">
      <template #month><MonthPicker v-model="ym" :now="thisYm" :band="band" /></template>
    </PageHead>
    <PageSub>
      <Pill :tone="h.basis.value.tone" :icon="h.basis.value.icon" data-testid="home-basis">{{ h.basis.value.text }}</Pill>
      <Pill tone="none" :tip="phaseTip" data-testid="home-phase">{{ phaseText }}</Pill>
      <span class="hint num">
        <span v-if="period" data-testid="home-period">{{ period }} · </span>
        {{ t('calendar.kind.pay') }} <span v-tip="moved(dates.pay.shifted) || undefined">{{ md(dates.pay.date) }}{{ note(dates.pay) }}</span>
        · {{ t('calendar.kind.transfer') }} <span v-tip="moved(dates.transfer.shifted) || undefined">{{ md(dates.transfer.date) }}{{ note(dates.transfer) }}</span>
        <template v-if="h.cardBills.value.length"> · {{ t('calendar.kind.billing') }} <span v-tip="cardBillsTip" tabindex="0" data-testid="home-card-bill" :data-date="h.cardBills.value[0]!.at.date">{{ md(h.cardBills.value[0]!.at.date) }}{{ note(h.cardBills.value[0]!.at) }}</span></template>
        · <TextButton @click="notReady('shell.lastSync')">{{ t('shell.lastSync') }} —</TextButton>
      </span>
    </PageSub>

    <section class="stats" :aria-label="t('dashboard.home.kpi.group')" data-testid="home-summary">
      <StatTile v-for="k in tiles" :key="k.k" :data-kpi="k.k" :tone="k.tone" :label="k.label" :value="k.value" :sub="k.sub" :warn="k.warn || undefined"
        :open="t('kit.detailOf', { name: k.label })" @open="openBox(k.k)" />
    </section>

    <Card :title="d23('bar')" :help="d23('barHelp')" data-testid="home-where">
      <div class="sec" style="border-bottom:0;gap:8px">
        <span class="hint num">{{ barHint }}</span>
        <OverBar v-if="fig.in > 0 || fig.send + fig.out > 0" :income="fig.in" :parts="bar" :rest-label="t('dashboard.home.kpi.rest')" :over-label="d22('over')"
          :income-label="t('dashboard.home.kpi.in')" rest-color="var(--rest)" :label="barLabel" />
        <p v-else class="hint" style="margin:0">{{ t('dashboard.home.noOut') }}</p>
      </div>
    </Card>

    <CardGrid :cols="2">
      <Card :title="t('dashboard.home.todo.title')" :help="d23('todoHelp')" data-testid="home-todo">
        <template #actions><IconButton icon="plus" sm :label="d23('addCheck')" data-testid="home-add-check" @click="chkEd.open()" /></template>
        <div class="sec" style="border-bottom:0;gap:6px">
          <div v-for="x in todos" :key="x.key" class="todo2" :data-todo="x.key">
            <span class="nm"><b v-ell>{{ x.title }}</b><small v-ell>{{ x.reason }}</small></span>
            <Button sm :kind="x.key === 'salary' ? 'pri' : undefined" :aria-label="`${x.title} ${x.btn}`" @click="x.go()">{{ x.btn }}</Button>
          </div>
          <b v-if="store.checks.length" style="font-size:13px;margin-top:4px">{{ d23('checks') }} <span class="num hint">{{ openChecks }}</span></b>
          <div role="list" :aria-label="d23('checks')" data-testid="home-checks">
            <div v-for="c in checksSorted" :key="c.id" role="listitem" class="ckrow" :data-check="c.id">
              <span v-ell :class="['nm', { done: c.done }]">{{ c.text }}</span>
              <Switch :model-value="c.done" :label="t('dashboard.home.checkDone', { name: c.text })" @update:model-value="toggle(c)" />
              <IconButton icon="pencil" sm :label="t('common.editLabel', { name: c.text })" @click="chkEd.open(c)" />
            </div>
          </div>
          <span v-if="!todos.length && !store.checks.length" class="hint">{{ t('dashboard.home.todo.none') }}</span>
        </div>
      </Card>

      <Card :title="d23('next7')" :help="d23('next7Help')" data-testid="home-next">
        <template #actions><OpenLink to="/events" :name="t('shell.pages.events')" testid="home-next-open" /></template>
        <div class="sec" style="border-bottom:0;gap:0">
          <span v-if="next7.nearest" class="hint" style="padding-bottom:6px">{{ d23('nearest') }}</span>
          <LedgerRow v-for="x in nextRows" :key="x.key" :data-next="x.kind" :block="blockOf(x.date)" :name="x.name" :sub="x.sub" :amount="x.amount" :tone="x.tone"
            :chip="x.pay ? { text: payMark(x.pay).label, dashed: payMark(x.pay).cls !== 'ok', tone: payMark(x.pay).cls === 'ok' ? 'in' : 'none' } : undefined">
            <RowActions v-if="x.pay" :items="[{ icon: 'receipt', label: `${x.name} ${payMark(x.pay).cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')}`, tip: payMark(x.pay).cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd'), onClick: () => openPay(x.pay!) }]" />
            <RowActions v-else-if="x.kind === 'pay' && x.date.slice(0, 7) === ym" :items="[{ icon: 'receipt', label: `${x.name} ${t('dashboard.home.todo.write')}`, tip: t('dashboard.home.todo.write'), onClick: openSalary }]" />
          </LedgerRow>
          <span v-if="!nextRows.length" class="hint">{{ d23('none') }}</span>
        </div>
      </Card>
    </CardGrid>

    <!-- a number's detail: what makes it (spec 023 R-4, R-5: the large dialog, a bottom sheet on a phone) -->
    <DetailDialog v-if="box" :title="boxTitle" :data-box="box" @close="closeBox">
      <!-- 들어온 돈 -->
      <template v-if="box === 'inc'">
        <PanelSection :title="t('dashboard.home.box.received')">
          <template #right><OpenLink to="/income" :name="d23('incomeOpen')" /></template>
          <b class="num" style="font-size:24px;font-weight:800;letter-spacing:-.02em;color:var(--in-ink)">{{ fmtMoney(h.income.value.total) }}</b>
          <span class="hint num">{{ t('dashboard.home.expected', { amount: fmtMoney(h.income.value.expected) }) }} · {{ h.income.value.diff === 0 ? t('dashboard.home.kpi.asExpected') : t('dashboard.home.vsExpected', { amount: signed(h.income.value.diff) }) }}</span>
          <span class="hint">{{ h.basis.value.text }}</span>
        </PanelSection>
        <PanelSection :title="t('dashboard.home.colItem')">
          <div>
            <PanelRow v-for="r in inRows" :key="r.key" :data-income="r.key" :name="r.name" :sub="r.sub" :dot="mark('in')" :amount="r.mark.main" :mark="r.mark" @receipt="openIncome(r.itemId, r.name, r.whenText)" />
            <PanelRow v-for="x in h.income.value.extras" :key="x.id" :name="x.name" :sub="`${mdShort(x.date)} · ${t('dashboard.home.extraIncome')}`" :dot="mark('in')" :amount="fmtMoney(x.amount)" />
          </div>
          <KvTiles :items="[{ k: `${t('dashboard.total')} · ${t('dashboard.home.colExpected')}`, v: fmtMoney(h.income.value.expected) }, { k: `${t('dashboard.total')} · ${t('dashboard.home.colReceived')}`, v: fmtMoney(h.income.value.total) }]" />
          <span v-if="h.laterIn.value" class="hint">{{ h.laterIn.value }}</span>
        </PanelSection>
      </template>
      <!-- 보내는 돈 -->
      <PanelSection v-else-if="box === 'send'" :title="t('dashboard.home.box.sendHint', { date: mdShort(dates.transfer.date) })">
        <template #right><OpenLink :to="flowTo(ym)" :name="d23('restOpen')" /></template>
        <b class="num" style="font-size:24px;font-weight:800;letter-spacing:-.02em;color:var(--send-ink)">{{ fmtMoney(fig.send) }}</b>
        <div><PanelRow v-for="o in h.sends.value" plain :key="o.key" :name="o.name" :sub="o.sub" :dot="mark('out')" :amount="fmtMoney(o.amount)" /></div>
        <span v-if="!h.sends.value.length" class="hint">{{ t('dashboard.home.noOut') }}</span>
        <span class="hint">{{ t('dashboard.home.box.sendFoot') }}</span>
      </PanelSection>
      <!-- 이 달 지출 -->
      <PanelSection v-else-if="box === 'out'" :title="t('dashboard.home.box.outHint')">
        <template #right><OpenLink to="/spend/general" :name="d23('spendOpen')" /></template>
        <b class="num" style="font-size:24px;font-weight:800;letter-spacing:-.02em;color:var(--out-ink)">{{ fmtMoney(fig.out) }}</b>
        <div>
          <PanelRow v-for="o in outRows" :key="o.key" :name="o.name" :sub="o.sub" :dot="mark('spend')" :amount="o.mark.main" :mark="o.mark" @receipt="act = { of: o.of, name: o.name, when: o.sub }" />
          <PanelRow v-for="o in payOutRows" :key="o.key" data-testid="payout-row" :name="o.name" :sub="o.sub" :dot="mark('spend')" :amount="o.mark?.main ?? fmtMoney(o.amount)" :mark="o.mark"
            @receipt="o.of && (act = { of: o.of, name: o.name, when: o.sub })" />
        </div>
        <span v-if="!outRows.length && !payOutRows.length" class="hint">{{ t('dashboard.home.box.noSpend') }}</span>
        <span class="hint">{{ fig.subsSpend > 0 ? t('dashboard.home.box.outFootSubs', { amount: fmtMoney(fig.subsSpend) }) : t('dashboard.home.box.outFoot') }}</span>
      </PanelSection>
      <!-- 여유 -->
      <template v-else>
        <PanelSection :title="t('dashboard.home.box.restHint')">
          <template #right><OpenLink :to="flowTo(ym)" :name="d23('restOpen')" /></template>
          <b class="num" data-testid="box-rest" :style="{ fontSize: '24px', fontWeight: 800, letterSpacing: '-.02em', color: fig.short ? 'var(--warn-ink)' : 'var(--rest-ink)' }">{{ fmtMoney(fig.rest) }}</b>
          <span class="hint num">{{ t('dashboard.home.kpi.left', { amount: fmtMoney(fig.left) }) }} · {{ t('dashboard.home.kpi.spent', { amount: fig.out ? `−${fmtMoney(fig.out)}` : fmtMoney(0) }) }}</span>
          <span v-if="h.why.value" class="hint" :style="fig.short ? { color: 'var(--warn-ink)' } : undefined">{{ h.why.value }}</span>
        </PanelSection>
        <PanelSection :title="t('dashboard.home.box.placeTitle')">
          <div><PanelRow v-for="x in h.places.value" plain :key="x.key" :name="x.name" :sub="x.sub" :dot="mark(fig.short ? 'warn' : 'rest')" :amount="fmtMoney(x.amount)" /></div>
        </PanelSection>
      </template>
      <template #actions>
        <template v-if="box === 'inc'">
          <Button sm icon="plus" to="/income">{{ t('dashboard.home.writeExtra') }}</Button>
          <Button sm :kind="h.salary.value.received === null ? 'pri' : undefined" icon="doc" data-testid="home-salary" @click="openSalary">{{ t('dashboard.home.writeSalary') }}</Button>
        </template>
        <Button v-else-if="box === 'rest'" sm icon="pencil" :to="flowTo(ym)">{{ t('dashboard.home.editSplit') }}</Button>
      </template>
    </DetailDialog>

    <!-- 실제 금액 넣기 (spec 020 R-3, R-5) -->
    <ActualDialog v-if="act" :key="JSON.stringify([act.of.kind, act.name])" :name="act.name" :when="act.when" :est="expectedOf(act.of)" :act="actualOf(act.of)"
      :income="act.of.kind === 'income'" :salary="act.of.kind === 'income' && act.of.itemId === null" :today="today" :effect="effectLine" @close="act = null" @save="saveAct" @clear="clearAct" />

    <!-- 기록 추가 -->
    <Dialog v-if="adding" :title="t('shell.addRecord')" :hint="t('addRecord.lead')" @close="adding = false">
      <ChoiceCards v-model="addKind" :items="ADD_KINDS" :label="t('addRecord.kindLabel')" :cols="2" />
      <Field v-if="addKind === 'todo'" v-slot="{ id }" :label="t('addRecord.content')" req><TextInput :id="id" v-model="addText" :placeholder="t('addRecord.contentPh')" /></Field>
      <template v-else-if="addKind === 'event'">
        <Field v-slot="{ id }" :label="t('addRecord.eventTitle')" req><TextInput :id="id" v-model="evTitle" :placeholder="t('addRecord.eventTitlePh')" /></Field>
        <Field v-slot="{ id, hid }" :label="t('addRecord.when')" req :hint="t('addRecord.whenHint')"><TextInput :id="id" v-model="evWhen" mono :describedby="hid" /></Field>
        <Field v-slot="{ id, lid }" :label="t('addRecord.eventKind')" as-button><Dropdown :id="id" v-model="evKind" :options="evKinds" :title="t('addRecord.eventKind')" full :labelledby="lid" /></Field>
      </template>
      <Note v-else>{{ addKind === 'sub' ? t('addRecord.subNote') : t('addRecord.oneoffNote') }}</Note>
      <Note v-if="addError" warn role="alert">{{ addError }}</Note>
      <template #foot>
        <span class="hint" style="flex-grow:1">{{ t('addRecord.foot') }}</span>
        <Button sm kind="ghost" @click="adding = false">{{ t('common.cancel') }}</Button>
        <Button sm kind="pri" :disabled="addBusy" @click="saveAdd">{{ addKind === 'sub' || addKind === 'oneoff' ? t('common.next') : t('common.save') }}</Button>
      </template>
    </Dialog>

    <!-- 확인할 것 고치기 -->
    <Dialog v-if="chkEd.item.value" :title="chkEd.item.value.id ? t('dashboard.editCheck') : d23('addCheck')" @close="chkEd.close">
      <Field v-slot="{ id }" :label="t('dashboard.details')" req><TextInput :id="id" v-model="chkEd.item.value.text" /></Field>
      <Note v-if="chkEd.error.value" warn role="alert">{{ chkEd.error.value }}</Note>
      <template #foot>
        <Button v-if="chkEd.item.value.id" sm kind="bad" icon="trash" @click="asking = true">{{ t('common.delete') }}</Button>
        <span style="flex-grow:1" />
        <Button sm kind="ghost" @click="chkEd.close">{{ t('common.cancel') }}</Button>
        <Button sm kind="pri" :disabled="chkEd.busy.value" @click="chkEd.save">{{ t('common.save') }}</Button>
      </template>
    </Dialog>
    <Dialog v-if="asking && chkEd.item.value" :title="t('common.deleteAsk', { name: chkEd.item.value.text.trim() })" :width="480" @close="asking = false">
      <Note>{{ t('common.deleteAskNote') }}</Note>
      <template #foot>
        <span style="flex-grow:1" />
        <Button sm kind="ghost" @click="asking = false">{{ t('common.cancel') }}</Button>
        <Button sm kind="danger" @click="removeCheck">{{ t('common.delete') }}</Button>
      </template>
    </Dialog>
  </main>
</template>
