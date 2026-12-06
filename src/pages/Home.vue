<script setup lang="ts">
import { addYm, barKeyOf, incomeAt, parseDate, phaseNumbers, ymd, ymOf } from '@allot/core/calc'
import type { EventKind } from '@allot/core/data/types'
import { whenParts, whenShort } from '@allot/core/event-when'
import { moneyFlow } from '@allot/core/money-flow'
// 현황 (spec 019 S-13, S-14; spec 022 R-4: the design canvas's layout). The head: the date and what happens today, the
// month, CSV and 기록 추가; under it the basis, the phase and the month's dates. The four numbers 들어옴 · 보냄 · 빠짐 · 여유,
// the bar of where the money goes (a line at 들어옴, the part past it hatched), this month's automatic transfers and where
// 여유 goes (or, when it is short, the ways to cover it). Under them the tabs 예정 / AI 제안 / 확인할 것 / 고정 지출 추이 (kept
// from the screen before, spec 022 R-4). Beside them the aside (할 일, 곧 나가는 돈, 다가오는 일정), which shows what makes a
// number when its "자세히" is chosen (`?box=`; on a phone as a bottom sheet). Every input opens in a dialog. The numbers
// are monthMoney's (src/components/home/useHome.ts).
import { computed, onActivated, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'

import { flowTo, mdShort, signed, useHome } from '../components/home/useHome'
import ActualDialog from '../components/ui/ActualDialog.vue'
import Button from '../components/ui/Button.vue'
import CapList from '../components/ui/CapList.vue'
import Card from '../components/ui/Card.vue'
import ChoiceCards from '../components/ui/ChoiceCards.vue'
import Dialog from '../components/ui/Dialog.vue'
import Dropdown from '../components/ui/Dropdown.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Field from '../components/ui/Field.vue'
import Icon from '../components/ui/Icon.vue'
import IconButton from '../components/ui/IconButton.vue'
import type { IconName } from '../components/ui/icons'
import InfoPanel from '../components/ui/InfoPanel.vue'
import KvTiles from '../components/ui/KvTiles.vue'
import LedgerRow from '../components/ui/LedgerRow.vue'
import ListBox from '../components/ui/ListBox.vue'
import ListRow from '../components/ui/ListRow.vue'
import { markOf, type Actual, type MarkView } from '../components/ui/mark'
import MiniBars from '../components/ui/MiniBars.vue'
import MonthPicker, { type MonthBand } from '../components/ui/MonthPicker.vue'
import Note from '../components/ui/Note.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import OverBar from '../components/ui/OverBar.vue'
import PageHead from '../components/ui/PageHead.vue'
import PageSub from '../components/ui/PageSub.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import PanelSection from '../components/ui/PanelSection.vue'
import Pill from '../components/ui/Pill.vue'
import ProposalCard from '../components/ui/ProposalCard.vue'
import ResultBox from '../components/ui/ResultBox.vue'
import RowActions from '../components/ui/RowActions.vue'
import SettingsRow from '../components/ui/SettingsRow.vue'
import StatTile from '../components/ui/StatTile.vue'
import Switch from '../components/ui/Switch.vue'
import Tabs from '../components/ui/Tabs.vue'
import TextButton from '../components/ui/TextButton.vue'
import TextInput from '../components/ui/TextInput.vue'
import { HUE, mark, NONE, type Tone } from '../components/ui/tone'
import { t, lang, type MessageKey } from '../i18n'
import { effectOf, expectedOf, recordOf, type ActualOf } from '../lib/actuals'
import { fmtDate, fmtMoney } from '../lib/display'
import { vEll } from '../lib/ell'
import { accName, barName } from '../lib/flow-look'
import { monthLong, monthShort, weekdayShort } from '../lib/format'
import { homeFigures } from '../lib/home'
import { homeTodos, type DuePay } from '../lib/home-lists'
import { DEFAULT_EVENT_KIND, EVENT_KINDS, eventKindLabel, roundSuffix } from '../lib/labels'
import { monthDatesOf, periodLabel, ymOfDay } from '../lib/month'
import { localToday } from '../lib/now'
import {
  canUndo,
  changed,
  decide,
  fieldName,
  listFor,
  loadProposals,
  money,
  proposals,
  proposalTitle,
  rowFields,
  rowLabel,
  rowTitle,
  shown,
  summary,
  tableName,
  undo,
  when,
  worded,
  type Proposal,
} from '../lib/proposals'
import { deleteItem, saveItem, store, subName } from '../lib/store'
import { showToast } from '../lib/toast'
import { vTip } from '../lib/tooltip'
import { monthsAround, trendOf } from '../lib/trend'
import { useEditor } from '../lib/useEditor'
import { notReady, view } from '../lib/view'

const now = localToday()
const today = ymd(now)
const thisYm = ymOfDay(today)
const router = useRouter()
const route = useRoute()
const ym = computed({
  get: () => view.ym,
  set: (v: string) => {
    if (v) view.ym = v
  },
})
const h = useHome(ym, now)
const fig = h.fig
const dist = h.dist
const dates = h.dates
const year = computed(() => Number(ym.value.slice(0, 4)))
const month = computed(() => Number(ym.value.slice(5, 7)))
const monthTitle = computed(() =>
  t('dashboard.monthText', {
    year: year.value,
    month: lang.value === 'en' ? monthLong(month.value) : month.value,
  }),
)
const isNow = computed(() => ym.value === thisYm)
/** A link's words without the arrow the kit's small link draws itself. */
const bare = (s: string) => s.replace(/\s*→$/, '')

// ---------- the head: today and the month's dates, the phase ----------
const dayDiff = (iso: string) =>
  Math.round((parseDate(iso).getTime() - parseDate(today).getTime()) / 86_400_000)
/** "12월 25일 금요일 · 오늘 월급날, 내일 분배": today and what the pay and the split do soon (this month only). */
const headDesc = computed(() => {
  if (!isNow.value) return [monthTitle.value, periodLabel(ym.value)].filter(Boolean).join(' · ')
  const dateText = now.toLocaleDateString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })
  const p = dayDiff(dates.value.pay.date)
  const x = dayDiff(dates.value.transfer.date)
  const bits = [
    p === 0 ? d22('payToday') : p > 0 && p <= 14 ? d22('payIn', { n: p }) : '',
    x === 0
      ? d22('xferToday')
      : x === 1
        ? d22('xferTomorrow')
        : x > 1 && x <= 14
          ? d22('xferIn', { n: x })
          : '',
  ].filter(Boolean)
  return bits.length ? `${dateText} · ${bits.join(', ')}` : dateText
})
const period = computed(() => periodLabel(ym.value))
const phaseNo = computed(() =>
  dist.value.phase ? (phaseNumbers(store.phases)[dist.value.phase.id] ?? 0) : 0,
)
const phaseText = computed(() =>
  dist.value.phase
    ? t('flow.phaseChip', { n: phaseNo.value, name: dist.value.phase.name })
    : t('shell.outOfPhase'),
)
const phaseTip = computed(() => [phaseText.value, period.value].filter(Boolean).join('\n'))
/** The month picker's band under each month: the phase it belongs to (as the gallery: alternate phases neutral / brand). */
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
const moved = (s: 'before' | 'after' | null) =>
  s === 'before' ? t('dashboard.movedBefore') : s === 'after' ? t('dashboard.movedAfter') : ''
/** The note after a monthly date: moved, or no business day within the limit (review 2, F3). */
const note = (x: { shifted: 'before' | 'after' | null; unresolved?: true }) =>
  x.unresolved
    ? ` (${t('calendar.noBizDay')})`
    : x.shifted === 'before'
      ? ` (${t('calendar.before')})`
      : x.shifted === 'after'
        ? ` (${t('calendar.after')})`
        : ''
const md = (s: string) => {
  const d = parseDate(s)
  return `${d.getMonth() + 1}/${d.getDate()}(${weekdayShort(d)})`
}
const cardBillsTip = computed(() =>
  [
    t('dashboard.cardBillsTip'),
    ...h.cardBills.value.map(
      ({ card, at }) =>
        t('dashboard.cardBillLine', { name: card.name, date: md(at.date) }) + note(at),
    ),
  ].join('\n'),
)

// ---------- the four numbers and the bar ----------
type Box = 'inc' | 'send' | 'out' | 'rest'
const BOXES: ReadonlySet<Box> = new Set<Box>(['inc', 'send', 'out', 'rest'])
const box = computed<Box | ''>(() =>
  BOXES.has(route.query.box as Box) ? (route.query.box as Box) : '',
)
const boxTo = (k: Box) => {
  const q: LocationQueryRaw = { ...route.query }
  if (box.value === k) delete q.box
  else q.box = k
  return { query: q }
}
const closeBox = () => {
  const q: LocationQueryRaw = { ...route.query }
  delete q.box
  void router.replace({ query: q })
}
const openBox = (k: Box) => {
  void router.replace({ query: { ...route.query, box: k } })
}
const d22 = (k: string, p?: Record<string, unknown>) =>
  t(`dashboard.home.d22.${k}` as MessageKey, p as never)
/** 빠짐's line: the month's spendings by kind (구독 · 할부 · 일반 · 생활), as the design writes it. */
const outKinds = computed(() => {
  const c = { sub: 0, inst: 0, one: 0, living: 0 }
  for (const o of h.outs.value) {
    if (o.spending.how === 'installment') c.inst++
    else c.one++
  }
  for (const o of h.payOuts.value) {
    if (o.kind === 'sub') c.sub++
    else c.living++
  }
  const parts = [
    [c.sub, 'kindSub'],
    [c.inst, 'kindInst'],
    [c.one, 'kindOne'],
    [c.living, 'kindLiving'],
  ] as const
  return (
    parts
      .filter(([n]) => n > 0)
      .map(([n, k]) => d22(k, { n }))
      .join(' · ') || d22('noOut')
  )
})
const tiles = computed(() => {
  const f = fig.value
  const waiting = h.salary.value.received === null
  const diff = h.income.value.diff
  const state = waiting
    ? d22('inExpected')
    : diff === 0
      ? t('dashboard.home.kpi.asExpected')
      : t('dashboard.home.vsExpected', { amount: signed(diff) })
  const more = (k: Box) => ({ label: t('dashboard.detailsLink'), to: boxTo(k) })
  return [
    {
      k: 'inc' as const,
      tone: 'in' as Tone,
      label: t('dashboard.home.kpi.in'),
      value: fmtMoney(f.in),
      sub: d22('inSub', { day: Number(dates.value.pay.date.slice(8)), state }),
      link: more('inc'),
      warn: '',
    },
    {
      k: 'send' as const,
      tone: 'out' as Tone,
      label: t('dashboard.home.kpi.send'),
      value: fmtMoney(f.send),
      sub: d22('sendSub', {
        n: h.sends.value.length,
        day: Number(dates.value.transfer.date.slice(8)),
      }),
      link: more('send'),
      warn: '',
    },
    {
      k: 'out' as const,
      tone: 'spend' as Tone,
      label: t('dashboard.home.kpi.out'),
      value: fmtMoney(f.out),
      sub: outKinds.value,
      link: more('out'),
      warn: '',
    },
    {
      k: 'rest' as const,
      tone: 'rest' as Tone,
      label: t('dashboard.home.kpi.rest'),
      value: fmtMoney(f.rest),
      sub: {
        text: d22('restSub'),
        tip: [
          t('dashboard.home.kpi.left', { amount: fmtMoney(f.left) }),
          t('dashboard.home.kpi.spent', { amount: f.out ? `−${fmtMoney(f.out)}` : fmtMoney(0) }),
        ].join('\n'),
      },
      link: more('rest'),
      warn: f.short ? d22('shortChip') : '',
    },
  ]
})
// each tile's last six months as a spark line under its number (2026-12-06, finance dashboards' KPI card)
const series = computed(() =>
  monthsAround(ym.value, 5).map((m) => ({ ym: m, f: homeFigures(moneyFlow(store, m).money) })),
)
const trendFor = (k: Box) => {
  const key = k === 'inc' ? 'in' : k
  return trendOf(
    series.value.map(({ ym: m, f }) => ({ ym: m, v: f[key] })),
    thisYm,
    `(${t('mf.expected')})`,
  )
}
/**
 * The bar of where the money goes, in the meaning colours only (user, 2026-12-03: too many colours): 보냄 · 빠짐, then
 * 여유 (or the part past 들어옴, hatched). The labels inside 보냄 (생활 · 구독 · 저축 · 투자 · 기타) are in its tooltip.
 */
const bar = computed(() => {
  const f = fig.value
  const kinds = new Map<string, number>()
  for (const o of h.sends.value) {
    const k = barName(barKeyOf(o.kind))
    kinds.set(k, (kinds.get(k) ?? 0) + o.amount)
  }
  const tip = [...kinds]
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k} ${fmtMoney(v)}`)
    .join('\n')
  return [
    { label: t('dashboard.home.kpi.send'), value: f.send, color: mark('out'), tip },
    { label: t('dashboard.home.kpi.out'), value: f.out, color: mark('spend') },
  ]
})
const barLabel = computed(() =>
  t('dashboard.home.barLabel', {
    month: monthShort(month.value),
    list: [...bar.value, { label: t('dashboard.home.kpi.rest'), value: fig.value.rest }]
      .map((p) => `${p.label} ${fmtMoney(p.value)}`)
      .join(', '),
  }),
)
const barHint = computed(() => {
  const outSum = fig.value.send + fig.value.out
  return outSum > fig.value.in
    ? d22('whereHintOut', { amount: fmtMoney(outSum) })
    : d22('whereHintIn', { amount: fmtMoney(fig.value.in) })
})
/** This month's automatic transfers: each target but 여유, on the transfer day (or a regular transfer's own day). */
const autoRows = computed(() =>
  h.sends.value.map((o) => ({
    ...o,
    day: d22('dayN', {
      n: Number(
        (o.key.startsWith('po-')
          ? (h.flow.value.plan.payOut.items.find((i) => `po-${i.id}` === o.key)?.date ??
            dates.value.transfer.date)
          : dates.value.transfer.date
        ).slice(8),
      ),
    }),
    kindText: `${barName(barKeyOf(o.kind))} · ${o.sub}`,
  })),
)

// phone: the chosen number opens as a bottom sheet (kit `.fpanel.sheet`)
const phoneMq = window.matchMedia('(max-width: 760px)')
const phone = ref(phoneMq.matches)
const onMq = () => {
  phone.value = phoneMq.matches
}
phoneMq.addEventListener('change', onMq)
onBeforeUnmount(() => phoneMq.removeEventListener('change', onMq))

// ---------- tabs ----------
type Tab = 'next' | 'pending' | 'checks' | 'trend'
const tab = ref<Tab>('next')
const horizon = computed(() => addYm(ym.value, 9))
// a change belongs to the month whose period holds its date
const nextChanges = computed(() =>
  store.planChanges
    .filter((c) => c.effective && ymOfDay(c.effective) >= ym.value)
    .sort((a, b) => (a.effective! < b.effective! ? -1 : 1)),
)
const undated = computed(() => store.planChanges.filter((c) => !c.effective))
// an event's `when` is a saved month name: it is compared as a name (spec 018 S-4)
const nextEvents = computed(() =>
  store.events.filter((e) => e.state !== 'done' && e.when.slice(0, 7) <= horizon.value),
)
const openChecks = computed(() => store.checks.filter((c) => !c.done).length)
/** The date block of an upcoming row: the month and the day. */
const blockOf = (iso: string) => ({
  m: monthShort(Number(iso.slice(5, 7))),
  d: String(Number(iso.slice(8, 10))),
})
/**
 * An event has a month or a range of months, never a day (spec 013 S-18): its block shows the year over the month (a
 * range: `1~2`) and it sorts after the dated rows of its first month; a text that is no month sorts last.
 */
function eventSlot(text: string): { sort: string; block: { m: string; d: string } } {
  const p = whenParts(text)
  if (p.mode === 'raw') return { sort: '9999-99-99', block: { m: '', d: '—' } }
  const n = (key: string) => Number(key.slice(5, 7))
  const range = p.mode === 'range' && p.to !== p.from
  return {
    sort: `${p.from}-99`,
    block: {
      m: p.from.slice(0, 4),
      d: range ? `${n(p.from)}~${n(p.to)}` : monthShort(n(p.from)),
    },
  }
}
/** 다가오는 일정 (spec 022 R-4): the next pay and split, the dated plan changes and the events, soonest first (5 at most). */
const schedRows = computed(() => {
  const rows: {
    key: string
    sort: string
    block: { m: string; d: string }
    name: string
    note: string
  }[] = []
  const dated = (key: string, date: string, title: string, line: string) =>
    rows.push({ key, sort: date, block: blockOf(date), name: title, note: line })
  const d = dates.value
  if (d.transfer.date >= today)
    dated(
      'xfer',
      d.transfer.date,
      d22('evXfer'),
      t('dashboard.home.kpi.sendSub', {
        day: Number(d.transfer.date.slice(8)),
        n: h.sends.value.length,
      }),
    )
  // the next pay day still to come: this month's, else the next month's; none when the month shown is long past
  // (a past date is never listed as upcoming). The amount is the salary's own, of the month that pays it.
  for (const m of [ym.value, addYm(ym.value, 1)]) {
    const pay = monthDatesOf(m).pay.date
    if (pay < today) continue
    const salary =
      m === ym.value ? h.salary.value : incomeAt(store, m).rows.find((r) => r.key === 'salary')
    dated('pay', pay, d22('evPay'), fmtMoney(salary?.expected ?? 0))
    break
  }
  for (const c of nextChanges.value.slice(0, 3))
    dated(
      `c-${c.id}`,
      c.effective!,
      d22('evChange'),
      d22('evPlan', { name: subName(c.subId), note: c.to.plan || c.note || '' }).replace(
        / · $/,
        '',
      ),
    )
  for (const e of nextEvents.value.slice(0, 3)) {
    const slot = eventSlot(e.when)
    rows.push({
      key: `e-${e.id}`,
      sort: slot.sort,
      block: slot.block,
      name: e.title,
      note: `${whenShort(e.when)} · ${e.kind}`,
    })
  }
  return rows.sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0)).slice(0, 5)
})
const tabs = computed(() => [
  {
    id: 'next' as const,
    label: t('dashboard.tabNext'),
    count: h.pays.value.length + nextChanges.value.length + nextEvents.value.length,
  },
  { id: 'pending' as const, label: t('dashboard.tabAi'), count: store.pendingProposals },
  { id: 'checks' as const, label: t('dashboard.checks'), count: openChecks.value },
  { id: 'trend' as const, label: t('dashboard.trend') },
])
watch(tab, (v) => {
  if (v === 'pending') void loadProposals()
})
onActivated(() => {
  if (tab.value === 'pending') void loadProposals()
})

// ---------- 이번 달 ----------
const restNote = computed(() => {
  const amt = fmtMoney(fig.value.rest)
  if (fig.value.short) return t('dashboard.home.restNoteShort', { amount: amt })
  return dist.value.remainderTarget
    ? t('dashboard.home.restNoteTo', { amount: amt, name: dist.value.remainderTarget.name })
    : t('dashboard.home.restNotePay', { amount: amt })
})
/** The card of where this month's 여유 goes (user, 2026-12-03: "{target} 나누기" was unclear); its rows name the targets. */
const splitTitle = computed(() =>
  !dist.value.remainderTarget && h.spare.value < 0 ? t('dashboard.short') : t('dashboard.restGoes'),
)
const splitRows = computed(() => {
  const d = dist.value
  if (d.remainderTarget || h.split.value.length) {
    if (h.split.value.length)
      return h.split.value.map((x) => ({
        key: x.id,
        name: x.name,
        amount: x.amount,
        dot: mark('rest'),
      }))
    return [
      {
        key: d.remainderTarget!.id,
        name: d.remainderTarget!.name,
        amount: Math.max(fig.value.rest, 0),
        dot: mark('rest'),
      },
    ]
  }
  return [
    {
      key: 'pay',
      name: t('dashboard.inPayAccount'),
      amount: Math.abs(h.spare.value),
      dot: mark(h.spare.value < 0 ? 'warn' : 'rest'),
    },
  ]
})
const trendBars = computed(() =>
  h.trend.value.map((b) => {
    const name = monthShort(Number(b.ym.slice(5)))
    return {
      label: name,
      value: b.v,
      current: b.ym === ym.value,
      tip: `${name} ${fmtMoney(b.v)}`,
    }
  }),
)
const trendLabel = computed(() =>
  t('dashboard.trendLabel', { list: trendBars.value.map((b) => b.tip).join(', ') }),
)
const trendChange = computed(() => {
  const last = h.trend.value.at(-1)!.ym
  const c = nextChanges.value.find((x) => ymOfDay(x.effective!) <= last)
  if (!c) return null
  return {
    when: mdShort(c.effective!),
    name: subName(c.subId),
    plan: c.to.plan ?? '',
    delta: h.changeDelta(c.id, c.effective!),
  }
})

// ---------- AI 제안 ----------
const cards = computed(() => listFor('waiting'))
/** The rows a proposal lists: each changed field, each added or removed row, and what it does to this month's transfer and remainder. */
function diffRows(p: Proposal) {
  const out: { k: string; from: string; to: string }[] = []
  for (const c of p.preview.rows) {
    if (c.op === 'update') {
      for (const f of rowFields(c))
        out.push({
          k: `${tableName(c.table)} · ${rowLabel(c) || fieldName(f.k, c.table)}${rowLabel(c) ? ` · ${fieldName(f.k, c.table)}` : ''}`,
          from: worded(f.k, f.b, c.before, c.table),
          to: worded(f.k, f.a, c.after, c.table),
        })
    } else out.push({ k: rowTitle(c), from: '', to: '' })
  }
  const m = p.preview.months[0]
  if (m) {
    const mon = monthShort(Number(m.month.slice(5)))
    if (changed(m.transferKrw))
      out.push({
        k: t('dashboard.propTransfer', { month: mon }),
        from: money(m.transferKrw.before),
        to: money(m.transferKrw.after),
      })
    const r = m.distribution.find((x) => x.kind === 'remainder')
    if (r && changed(r.amountKrw))
      out.push({
        k: t('dashboard.propRemainder', { month: mon, name: r.name }),
        from: money(r.amountKrw.before),
        to: money(r.amountKrw.after),
      })
  }
  return out
}
const cardMeta = (p: Proposal) =>
  t('pending.meta', { key: p.keyName, at: when(p.createdAt), summary: summary(p) })

// ---------- 예정 ----------
const paysSum = computed(() => h.pays.value.reduce((a, p) => a + p.krw, 0))
const soon = computed(() => h.pays.value.filter((p) => p.dday <= 7))
const payName = (p: DuePay) => (p.kind === 'sub' ? p.sub.name : p.spending.name)
const paySub = (p: DuePay) =>
  p.kind === 'sub' ? p.sub.plan || '—' : roundSuffix(p.spending, p.round) || t('dashboard.spendOne')
const payOf = (p: DuePay): ActualOf =>
  p.kind === 'sub'
    ? { kind: 'sub', sub: p.sub, ym: ymOfDay(ymd(p.date)) }
    : { kind: 'round', spending: p.spending, round: p.round }
/** An event's dot: neutral (a colour there would mean money in or out); one in progress darker. */
const evDot = (state: string) => (state === 'doing' ? HUE['none-ink'].mark : NONE.mark)

// ---------- the actual-amount dialog (spec 020 R-3, R-5) ----------
interface ActOpen {
  of: ActualOf
  name: string
  when?: string
}
const act = ref<ActOpen | null>(null)
/** The written amount of a line in the kit's words (an income: its one receipt). */
function actualOf(x: ActualOf): Actual | null {
  const r = x.kind === 'income' ? x.receipt : (recordOf(x) ?? null)
  return r ? { amt: r.amount, date: r.date ?? '', src: r.source, memo: r.note ?? '' } : null
}
/** The 예상 / 확인됨 mark of a line, with what is written for it. */
const markFor = (x: ActualOf, name: string): MarkView =>
  markOf(expectedOf(x), actualOf(x), { name, income: x.kind === 'income' })
const payMark = (p: DuePay) => markFor(payOf(p), payName(p))
const openPay = (p: DuePay) => {
  act.value = { of: payOf(p), name: payName(p), when: md(ymd(p.date)) }
}
// 월급 받은 금액 (spec 020 R-5): the month's one receipt is changed in it, a new one written when there is none; with
// several the income page's list holds them (it is where one of them is changed or another added)
const salaryReceipts = computed(() =>
  store.incomeReceipts.filter((r) => r.itemId === null && r.ym === ym.value),
)
function openIncome(itemId: string | null, name: string, whenText?: string) {
  const rs = store.incomeReceipts.filter((r) => r.itemId === itemId && r.ym === ym.value)
  if (rs.length > 1) return void router.push('/income')
  act.value = {
    of: { kind: 'income', itemId, ym: ym.value, receipt: rs[0] ?? null },
    name,
    when: whenText,
  }
}
const openSalary = () =>
  openIncome(
    null,
    t('dashboard.home.salary'),
    t('dashboard.home.monthlyOn', { day: store.settings.payDay }),
  )
const monthName = (m: string) => monthLong(Number(m.slice(5, 7)))
function effectLine(amt: number) {
  if (!act.value) return null
  const e = effectOf(act.value.of, amt)
  if (e.kind === 'left') {
    const d = e.after - e.before
    return {
      k: t('actual.effect'),
      v: t('actual.leftLine', {
        month: monthName(e.ym),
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
    act.value = null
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
  if (x.kind === 'income')
    return runAct(() =>
      saveItem('incomeReceipts', {
        ...(x.receipt ?? { id: '', itemId: x.itemId, ym: x.ym }),
        ...body,
      }),
    )
  const rec = recordOf(x)
  if (rec) return runAct(() => saveItem('actuals', { ...rec, ...body }))
  const key =
    x.kind === 'sub'
      ? { subject: 'sub' as const, subId: x.sub.id, ym: x.ym }
      : x.spending.how === 'lump'
        ? { subject: 'spend' as const, spendingId: x.spending.id }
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
const todos = computed(() =>
  homeTodos({
    salaryWaiting: h.salary.value.received === null,
    ym: ym.value,
    thisYm,
    proposals: store.pendingProposals,
    openChecks: openChecks.value,
    short: fig.value.short,
  }).map((k) => {
    if (k === 'salary')
      return {
        key: k,
        title: t('dashboard.home.todo.salary'),
        reason: t('dashboard.home.todo.salarySub', { date: mdShort(dates.value.pay.date) }),
        btn: t('dashboard.home.todo.write'),
        go: openSalary,
      }
    if (k === 'ai')
      return {
        key: k,
        title: t('dashboard.home.todo.ai', { n: store.pendingProposals }),
        reason: t('dashboard.home.todo.aiSub'),
        btn: t('dashboard.home.todo.see'),
        go: () => {
          tab.value = 'pending'
        },
      }
    if (k === 'checks')
      return {
        key: k,
        title: t('dashboard.home.todo.checks', { n: openChecks.value }),
        reason: store.checks.find((c) => !c.done)!.text,
        btn: t('dashboard.home.todo.see'),
        go: () => {
          tab.value = 'checks'
        },
      }
    return {
      key: k,
      title: t('dashboard.home.todo.short'),
      reason: t('dashboard.home.todo.shortSub', { amount: fmtMoney(-fig.value.rest) }),
      btn: t('dashboard.home.todo.see'),
      go: () => openBox('rest'),
    }
  }),
)
const boxTitle = computed(() =>
  box.value ? t(`dashboard.home.box.${box.value}Title` as MessageKey) : '',
)
/** The income lines: expected, received and the difference, with the state; then the other incomes of the month. */
const inRows = computed(() =>
  h.income.value.rows.map((r) => {
    const item = r.key === 'salary' ? null : store.incomes.find((i) => i.id === r.key)
    const itemId = item ? item.id : null
    const dated = store.incomeReceipts
      .filter((x) => x.ym === ym.value && x.itemId === itemId && x.date)
      .map((x) => x.date!)
      .sort()
      .at(-1)
    const name = r.name ?? t('dashboard.home.salary')
    const whenText =
      item?.cycle === 'yearly' && item.month
        ? t('dashboard.home.yearlyOn', { month: monthShort(item.month), day: r.day })
        : t('dashboard.home.monthlyOn', { day: r.day })
    const state =
      r.received === null
        ? t('dashboard.home.waiting')
        : dated
          ? t('dashboard.home.gotOn', { date: mdShort(dated) })
          : t('dashboard.home.got')
    const m = markOf(
      r.expected,
      r.received === null ? null : { amt: r.received, date: dated, src: 'manual' },
      { name, income: true },
    )
    return { key: r.key, itemId, name, whenText, sub: `${whenText} · ${state}`, mark: m }
  }),
)
/** The month's spendings taken off 여유 that no target sends (rc2-11 item 1), each round once. */
const outRows = computed(() =>
  h.outs.value.map((o) => {
    const of: ActualOf = { kind: 'round', spending: o.spending, round: o.round }
    return {
      key: `${o.spending.id}-${o.round.no}-${o.kind}`,
      name: o.spending.name,
      of,
      amount: o.amount,
      sub: [
        roundSuffix(o.spending, o.round) || t('dashboard.spendOne'),
        mdShort(o.round.date),
      ].join(' · '),
      mark: markFor(of, o.spending.name),
    }
  }),
)
/** The subscriptions paid from the pay account that no target sends (spec 019 S-31): off 여유 too. */
const payOutRows = computed(() =>
  h.payOuts.value.map((o, i) => {
    const s = o.kind === 'sub' ? store.subscriptions.find((x) => x.id === o.id) : undefined
    const of: ActualOf | null = s ? { kind: 'sub', sub: s, ym: ym.value } : null
    return {
      key: `po-${o.kind}-${o.id}-${i}`,
      name: o.name,
      of,
      amount: o.amount,
      sub: t('dashboard.home.payOutSub', { date: mdShort(o.date) }),
      mark: of ? markFor(of, o.name) : undefined,
    }
  }),
)

// ---------- 확인할 것 ----------
const chkEd = useEditor(
  'checks',
  () => ({ id: '', text: '', done: false }),
  (c) => (!c.text.trim() ? t('dashboard.needDetails') : null),
)
const asking = ref(false)
const toggle = (c: (typeof store.checks)[number]) => {
  saveItem('checks', { ...c, done: !c.done }).catch((e: Error) =>
    showToast(e.message, { error: true }),
  )
}
async function removeCheck() {
  asking.value = false
  await chkEd.remove()
}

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
watch(addKind, () => {
  addError.value = ''
})
async function saveAdd() {
  addError.value = ''
  if (addKind.value === 'sub' || addKind.value === 'oneoff') {
    adding.value = false
    // the spending page opens its add editors (spec 012 S-3)
    void router.push(addKind.value === 'sub' ? '/spend/subs?add' : '/spend/general?add')
    return
  }
  if (addKind.value === 'todo' && !addText.value.trim())
    return void (addError.value = t('dashboard.needDetails'))
  if (addKind.value === 'event') {
    if (!evTitle.value.trim()) return void (addError.value = t('timeline.needDetails'))
    if (!/^\d{4}-\d{2}(~\d{2})?$/.test(evWhen.value))
      return void (addError.value = t('timeline.needWhen'))
  }
  addBusy.value = true
  try {
    if (addKind.value === 'todo')
      await saveItem('checks', { id: '', text: addText.value, done: false })
    else
      await saveItem('events', {
        id: '',
        when: evWhen.value,
        kind: evKind.value,
        title: evTitle.value,
        state: 'todo',
      })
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
  <main
    class="home mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="home"
  >
    <PageHead
      :title="t('shell.pages.home')"
      :desc="headDesc"
      :csv="{ label: t('dashboard.exportLabel', { month: monthTitle }) }"
      :add="{ label: t('shell.addRecord'), icon: 'plus' }"
      @csv="h.exportCsv"
      @add="openAdd('todo')"
    >
      <template #month
        ><MonthPicker
          v-model="ym"
          :now="thisYm"
          :band="band"
      /></template>
    </PageHead>
    <PageSub>
      <Pill
        :tone="h.basis.value.tone"
        :icon="h.basis.value.icon"
        data-testid="home-basis"
        >{{ h.basis.value.text }}</Pill
      >
      <Pill
        tone="none"
        :tip="phaseTip"
        data-testid="home-phase"
        >{{ phaseText }}</Pill
      >
      <span class="text-12 text-ink-3 tabular-nums">
        <span
          v-if="period"
          data-testid="home-period"
          >{{ period }} ·
        </span>
        {{ t('calendar.kind.pay') }}
        <span v-tip="moved(dates.pay.shifted) || undefined"
          >{{ md(dates.pay.date) }}{{ note(dates.pay) }}</span
        >
        · {{ t('calendar.kind.transfer') }}
        <span v-tip="moved(dates.transfer.shifted) || undefined"
          >{{ md(dates.transfer.date) }}{{ note(dates.transfer) }}</span
        >
        <template v-if="h.cardBills.value.length">
          · {{ t('calendar.kind.billing') }}
          <span
            v-tip="cardBillsTip"
            tabindex="0"
            data-testid="home-card-bill"
            :data-date="h.cardBills.value[0]!.at.date"
            >{{ md(h.cardBills.value[0]!.at.date) }}{{ note(h.cardBills.value[0]!.at) }}</span
          ></template
        >
        · <TextButton @click="notReady('shell.lastSync')">{{ t('shell.lastSync') }} —</TextButton>
      </span>
    </PageSub>

    <div
      class="flex flex-wrap items-start gap-5 max-[760px]:gap-4 [&:has(>_.fpanel)]:grid [&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)] [&:has(>_.paside)]:grid [&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)]"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <section
          class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5"
          :aria-label="t('dashboard.home.kpi.group')"
          data-testid="home-summary"
        >
          <StatTile
            v-for="k in tiles"
            :key="k.k"
            :data-kpi="k.k"
            :tone="k.tone"
            :label="k.label"
            :value="k.value"
            :sub="k.sub"
            :link="k.link"
            :warn="k.warn || undefined"
            :trend="trendFor(k.k)"
          />
        </section>

        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="home-where"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 class="m-0 text-15 font-bold">{{ d22('whereTitle') }}</h2>
            <span class="text-12 text-ink-3 tabular-nums">{{ barHint }}</span>
          </div>
          <OverBar
            v-if="fig.in > 0 || fig.send + fig.out > 0"
            :income="fig.in"
            :parts="bar"
            :rest-label="t('dashboard.home.kpi.rest')"
            :over-label="d22('over')"
            :income-label="t('dashboard.home.kpi.in')"
            rest-color="bg-rest"
            :label="barLabel"
          />
          <p
            v-else
            class="m-0 text-12 text-ink-3"
          >
            {{ t('dashboard.home.noOut') }}
          </p>
        </section>

        <div class="flex flex-wrap items-stretch gap-5 max-[760px]:gap-4">
          <section
            class="scard flex min-w-0 [flex:3_1_360px] flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
            data-testid="home-auto"
          >
            <!-- rule 5 (user 2026-12-04): four rows, the link to the whole list stays -->
            <CapList
              :rows="autoRows"
              :max="4"
              :key-of="(o) => o.key"
              :title="d22('autoTitle')"
              :more-to="flowTo(ym)"
              :more-label="d22('autoLink')"
            >
              <template #default="{ row: o }"
                ><LedgerRow
                  :data-kind="o.kind"
                  :lead="o.day"
                  :name="o.name"
                  :sub="o.kindText"
                  :chip="{ text: d22('monthly'), icon: 'repeat' }"
                  :amount="fmtMoney(o.amount)"
                  tone="out"
                  pick
                  :label="`${o.name} ${fmtMoney(o.amount)}`"
                  @pick="router.push(o.to)"
              /></template>
            </CapList>
            <EmptyState
              v-if="!autoRows.length"
              :title="t('dashboard.home.noOut')"
            />
            <div
              class="flex flex-wrap items-center justify-between gap-2.5 border-t border-t-line pt-2"
            >
              <b
                >{{ t('dashboard.total') }}
                <span class="tabular-nums">{{ fmtMoney(fig.send) }}</span></b
              >
              <span
                :class="fig.short ? 'text-warn-ink' : undefined"
                class="text-12 text-ink-3"
                data-testid="rest-note"
                >{{ restNote }}</span
              >
            </div>
          </section>

          <section
            class="scard flex min-w-0 [flex:2_1_280px] flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
            data-testid="home-rest"
          >
            <div
              data-testid="sch"
              class="sch flex flex-wrap items-baseline justify-between gap-2"
            >
              <h2 class="m-0 text-15 font-bold">{{ splitTitle }}</h2>
              <OpenLink
                v-if="dist.remainderTarget"
                :to="flowTo(ym)"
                :name="t('mf.title')"
              />
            </div>
            <template v-if="fig.short">
              <div
                class="flex items-start gap-2.5 rounded-[10px] bg-warn-soft p-3 text-13 leading-[1.5]"
                role="note"
              >
                <Icon
                  class="mt-0.25 text-warn-ink"
                  name="alert"
                  :size="18"
                /><span>{{ d22('shortNote', { amount: fmtMoney(-fig.rest) }) }}</span>
              </div>
              <RouterLink
                class="flex w-full items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline hover:border-brand"
                :to="flowTo(ym)"
                data-fill="cut"
                ><span
                  data-testid="nm"
                  class="nm flex flex-col gap-0.5"
                  ><b class="text-14 font-semibold">{{ d22('fillCut') }}</b
                  ><small class="text-12 text-ink-3">{{ d22('fillCutSub') }}</small></span
                ><b class="text-rest-ink tabular-nums">{{ fmtMoney(-fig.rest) }}</b></RouterLink
              >
              <span
                class="flex w-full cursor-default items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline opacity-65 hover:border-line"
                aria-disabled="true"
                data-fill="emg"
                ><span
                  data-testid="nm"
                  class="nm flex flex-col gap-0.5"
                  ><b class="text-14 font-semibold">{{ d22('fillEmg') }}</b
                  ><small class="text-12 text-ink-3">{{ t('shell.soon') }}</small></span
                ></span
              >
              <span
                class="flex w-full cursor-default items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline opacity-65 hover:border-line"
                aria-disabled="true"
                data-fill="next"
                ><span
                  data-testid="nm"
                  class="nm flex flex-col gap-0.5"
                  ><b class="text-14 font-semibold">{{ d22('fillNext') }}</b
                  ><small class="text-12 text-ink-3">{{ t('shell.soon') }}</small></span
                ></span
              >
            </template>
            <div v-else>
              <PanelRow
                v-for="x in splitRows"
                plain
                :key="x.key"
                :name="x.name"
                :dot="x.dot"
                :amount="fmtMoney(x.amount)"
              />
            </div>
          </section>
        </div>

        <div class="flex flex-col gap-3">
          <Tabs
            v-model="tab"
            :items="tabs"
            :label="t('dashboard.viewLabel')"
          />

          <!-- AI 제안 -->
          <section
            v-if="tab === 'pending'"
            :aria-label="t('dashboard.tabAi')"
            class="flex flex-col gap-3"
          >
            <Note>{{ t('dashboard.aiIntro') }}</Note>
            <Note
              v-if="proposals.error"
              warn
              >{{ proposals.error }}
              <TextButton @click="proposals.error = ''">{{ t('common.close') }}</TextButton></Note
            >
            <div
              v-if="proposals.loaded && !cards.length"
              class="card rounded-card border border-line bg-card"
            >
              <EmptyState
                big
                icon="sparkles"
                :title="t('pending.none')"
                :hint="t('pending.noneHint')"
              />
            </div>
            <ProposalCard
              v-for="p in cards"
              :key="p.id"
              :data-proposal="p.id"
              icon="sparkles"
              tone="rest"
              :title="proposalTitle(p)"
              :sub="cardMeta(p)"
              :state="shown(p).label"
              :label="summary(p)"
            >
              <div
                v-if="p.status === 'pending'"
                class="overflow-x-auto"
              >
                <table class="tbl w-full border-collapse text-14">
                  <tbody>
                    <tr
                      v-for="(d, i) in diffRows(p)"
                      :key="i"
                    >
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                      >
                        {{ d.k }}
                      </td>
                      <template v-if="d.to"
                        ><td
                          class="r border-b border-b-pale px-2.5 py-2 text-right align-middle text-ink-3 tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                        >
                          {{ d.from }}
                        </td>
                        <td
                          class="border-b border-b-pale px-2.5 py-2 align-middle text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                          aria-hidden="true"
                        >
                          →
                        </td>
                        <td
                          class="r border-b border-b-pale px-2.5 py-2 text-right align-middle font-bold tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                        >
                          {{ d.to }}
                        </td></template
                      >
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                        v-else
                        colspan="3"
                      />
                    </tr>
                  </tbody>
                </table>
              </div>
              <template #foot>
                <template v-if="p.status === 'pending'">
                  <span class="[flex:1_1_200px] text-12 text-ink-3"
                    >{{ t('pending.expires', { at: when(p.expiresAt) })
                    }}<template v-if="p.confirm === 'chat'">
                      · {{ t('pending.inChat') }}</template
                    ></span
                  >
                  <Note
                    v-if="!p.keyUsable"
                    warn
                    class="[flex:1_1_100%]!"
                    >{{ p.source === 'oauth' ? t('pending.appGone') : t('pending.keyGone') }}</Note
                  >
                  <Button
                    sm
                    kind="ghost"
                    to="/pending"
                    >{{ t('dashboard.detailsLink') }}</Button
                  >
                  <Button
                    sm
                    kind="bad"
                    :disabled="!!proposals.busy"
                    @click="decide(p, 'reject')"
                    >{{ t('pending.rejectBtn') }}</Button
                  >
                  <Button
                    sm
                    kind="pri"
                    icon="check"
                    :disabled="!!proposals.busy || !p.keyUsable"
                    @click="decide(p, 'apply')"
                    >{{ t('pending.confirmBtn') }}</Button
                  >
                </template>
                <template v-else>
                  <span class="[flex:1_1_200px] text-12 text-ink-3">{{
                    proposals.decided[p.id] === 'reverted'
                      ? t('pending.noteReverted')
                      : t('pending.noteAfter')
                  }}</span>
                  <Button
                    v-if="canUndo(p)"
                    sm
                    icon="undo"
                    :disabled="!!proposals.busy"
                    @click="undo(p.id)"
                    >{{ t('pending.undo') }}</Button
                  >
                </template>
              </template>
            </ProposalCard>
          </section>

          <!-- 예정: payments in 31 days and after, the plan changes, the leftover after the transfer, the schedule -->
          <template v-if="tab === 'next'">
            <ListBox :label="t('dashboard.upcomingPayments')">
              <template #tool>
                <b>{{ t('dashboard.upcomingPayments') }}</b>
                <span
                  v-if="h.pays.value.length"
                  class="text-12 text-ink-3 tabular-nums"
                  >{{ t('dashboard.fromToday') }} ·
                  {{
                    t('dashboard.paySummary', { n: h.pays.value.length, amount: fmtMoney(paysSum) })
                  }}</span
                >
                <span class="grow" />
                <OpenLink
                  to="/spend/subs"
                  :name="t('mf.kind.subs')"
                />
              </template>
              <!-- rule 5: the next five; the head says how many there are, the link goes to the whole list -->
              <ListRow
                v-for="p in h.pays.value.slice(0, 5)"
                :key="p.key"
                :icon="p.kind === 'sub' ? 'repeat' : 'receipt'"
                tone="spend"
                :name="payName(p)"
                :sub="paySub(p)"
                :side="[md(ymd(p.date)), `D-${p.dday}`]"
                :mark="payMark(p)"
                :amount="payMark(p).main"
                receipt
                @pick="router.push(p.kind === 'sub' ? '/spend/subs' : '/spend/general')"
                @receipt="openPay(p)"
              />
              <EmptyState
                v-if="!h.pays.value.length"
                :title="t('dashboard.noPay31')"
                :hint="
                  h.nearest.value
                    ? `${t('dashboard.nearest')} ${fmtDate(h.nearest.value.date)} ${h.nearest.value.sub.name}`
                    : t('settings.general.noPayments')
                "
              />
            </ListBox>
            <Card :label="t('dashboard.tabNext')">
              <PanelSection
                v-if="h.later.value.length"
                :title="t('dashboard.after31')"
              >
                <template #right
                  ><OpenLink
                    to="/spend/subs"
                    :name="t('mf.kind.subs')"
                /></template>
                <div>
                  <PanelRow
                    v-for="p in h.later.value.slice(0, 3)"
                    plain
                    :key="p.sub.id + p.date.getTime()"
                    :name="p.sub.name"
                    :sub="`${md(ymd(p.date))} · ${p.reason === 'yearly' ? t('dashboard.yearly') : p.sub.plan || '—'}`"
                    :dot="mark('spend')"
                    :amount="fmtMoney(p.krw)"
                  />
                </div>
              </PanelSection>
              <PanelSection :title="t('dashboard.scheduledChanges')">
                <template #right
                  ><OpenLink
                    to="/spend/subs"
                    :name="t('shell.pages.spend')"
                /></template>
                <div>
                  <PanelRow
                    v-for="c in nextChanges.slice(0, 3)"
                    plain
                    :key="c.id"
                    :name="subName(c.subId)"
                    :sub="`${md(c.effective!)}${c.note ? ` · ${c.note}` : ''}`"
                    :dot="mark('spend')"
                    :amount="`${signed(h.changeDelta(c.id, c.effective!))}${t('dashboard.perMonth')}`"
                  />
                  <PanelRow
                    v-for="c in undated.slice(0, Math.max(0, 3 - nextChanges.length))"
                    plain
                    :key="c.id"
                    :name="subName(c.subId)"
                    :sub="`${t('dashboard.tbd')}${c.note ? ` · ${c.note}` : ''}`"
                    :dot="NONE.mark"
                    :amount="t('dashboard.notApplied')"
                  />
                </div>
                <span
                  v-if="!nextChanges.length && !undated.length"
                  class="text-12 text-ink-3"
                  >{{ t('dashboard.noChanges') }}</span
                >
              </PanelSection>
              <PanelSection :title="t('dashboard.leftTitle')">
                <ResultBox
                  :label="`${t('dashboard.home.leftTransfer')} ${fmtMoney(h.left.value.transfer)} − ${t('dashboard.home.leftPaid')} ${fmtMoney(h.left.value.paid)}`"
                  :value="fmtMoney(h.left.value.left)"
                  :color="h.left.value.left < 0 ? 'text-warn-ink' : undefined"
                  data-testid="left-after"
                  :hint="
                    h.left.value.left < 0
                      ? t('dashboard.leftShort')
                      : t('dashboard.leftRange', {
                          from: mdShort(h.left.value.from),
                          to: mdShort(h.left.value.to),
                        })
                  "
                />
              </PanelSection>
              <PanelSection :title="t('dashboard.upcomingEvents')">
                <template #right
                  ><OpenLink
                    to="/events"
                    :name="t('shell.pages.events')"
                /></template>
                <div>
                  <PanelRow
                    v-for="e in nextEvents.slice(0, 3)"
                    plain
                    :key="e.id"
                    :name="e.title"
                    :sub="`${whenShort(e.when)} · ${e.kind}`"
                    :dot="evDot(e.state)"
                    amount=""
                  />
                </div>
                <span
                  v-if="!nextEvents.length"
                  class="text-12 text-ink-3"
                  >{{ t('dashboard.noEvents') }}</span
                >
              </PanelSection>
              <div
                class="flex items-center gap-2 rounded-[0_0_var(--r-card)_var(--r-card)] bg-hover px-4 py-3"
              >
                <Button
                  sm
                  icon="plus"
                  to="/spend/general?add"
                  >{{ t('dashboard.addPayment') }}</Button
                >
                <Button
                  sm
                  icon="calendar"
                  to="/events"
                  >{{ t('dashboard.viewCalendar') }}</Button
                >
              </div>
            </Card>
          </template>

          <!-- 확인할 것 -->
          <ListBox
            v-if="tab === 'checks'"
            :label="t('dashboard.checks')"
          >
            <SettingsRow
              v-for="c in store.checks"
              :key="c.id"
              role="listitem"
              :title="c.text"
              :data-check="c.id"
            >
              <Switch
                :model-value="c.done"
                :label="t('dashboard.home.checkDone', { name: c.text })"
                @update:model-value="toggle(c)"
              />
              <IconButton
                icon="pencil"
                :label="t('common.editLabel', { name: c.text })"
                @click="chkEd.open(c)"
              />
            </SettingsRow>
            <EmptyState
              v-if="!store.checks.length"
              :title="t('dashboard.noChecks')"
            />
            <template #foot>
              <span class="grow text-12 text-ink-3">{{
                t('dashboard.home.checksLeft', { n: openChecks })
              }}</span>
              <Button
                sm
                icon="plus"
                @click="openAdd('todo')"
                >{{ t('dashboard.checks') }}</Button
              >
            </template>
          </ListBox>

          <template v-if="tab === 'trend'">
            <Card
              :title="t('dashboard.trend')"
              :desc="t('dashboard.trendAux')"
              data-testid="home-trend"
            >
              <div
                class="sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
              >
                <MiniBars
                  :bars="trendBars"
                  :label="trendLabel"
                  width="100%"
                  current="none-ink"
                />
                <Note v-if="trendChange"
                  >{{
                    trendChange.plan
                      ? t('dashboard.trendNote', {
                          date: trendChange.when,
                          name: trendChange.name,
                          plan: trendChange.plan,
                        })
                      : t('dashboard.trendNotePrice', {
                          date: trendChange.when,
                          name: trendChange.name,
                        })
                  }}
                  ·
                  <b class="tabular-nums"
                    >{{ signed(trendChange.delta) }}{{ t('dashboard.perMonth') }}</b
                  ></Note
                >
              </div>
            </Card>
          </template>
        </div>
      </div>

      <!-- the aside: shows only; a chosen number shows what makes it (on a phone as a bottom sheet) -->
      <template v-if="box">
        <div
          data-testid="sheetbg"
          v-if="phone"
          class="hidden max-[760px]:fixed max-[760px]:inset-0 max-[760px]:z-65 max-[760px]:block max-[760px]:bg-scrim"
          aria-hidden="true"
          @click="closeBox"
        />
        <InfoPanel
          :title="boxTitle"
          :class="{
            'sheet max-[760px]:fixed max-[760px]:right-0 max-[760px]:bottom-0 max-[760px]:left-0 max-[760px]:z-66 max-[760px]:max-h-[85vh] max-[760px]:overflow-y-auto max-[760px]:rounded-[12px_12px_0_0] max-[760px]:border max-[760px]:border-line-2 max-[760px]:shadow-[0_16px_40px_var(--sh-18)] max-[760px]:[border-bottom:0]':
              phone,
          }"
          :data-sheet="phone ? '' : undefined"
          :data-box="box"
        >
          <template #actions
            ><IconButton
              icon="x"
              :label="t('common.close')"
              @click="closeBox"
          /></template>
          <!-- 들어온 돈 -->
          <template v-if="box === 'inc'">
            <PanelSection :title="t('dashboard.home.box.received')">
              <template #right
                ><OpenLink
                  to="/income"
                  :name="t('shell.pages.income')"
              /></template>
              <b class="text-24 font-extrabold tracking-[-0.02em] text-income-ink tabular-nums">{{
                fmtMoney(h.income.value.total)
              }}</b>
              <span class="text-12 text-ink-3 tabular-nums"
                >{{ t('dashboard.home.expected', { amount: fmtMoney(h.income.value.expected) }) }} ·
                {{
                  h.income.value.diff === 0
                    ? t('dashboard.home.kpi.asExpected')
                    : t('dashboard.home.vsExpected', { amount: signed(h.income.value.diff) })
                }}</span
              >
              <span class="text-12 text-ink-3">{{ h.basis.value.text }}</span>
            </PanelSection>
            <PanelSection :title="t('dashboard.home.colItem')">
              <div>
                <PanelRow
                  v-for="r in inRows"
                  :key="r.key"
                  :data-income="r.key"
                  :name="r.name"
                  :sub="r.sub"
                  :dot="mark('in')"
                  :amount="r.mark.main"
                  :mark="r.mark"
                  @receipt="openIncome(r.itemId, r.name, r.whenText)"
                />
                <PanelRow
                  v-for="x in h.income.value.extras"
                  :key="x.id"
                  :name="x.name"
                  :sub="`${mdShort(x.date)} · ${t('dashboard.home.extraIncome')}`"
                  :dot="mark('in')"
                  :amount="fmtMoney(x.amount)"
                />
              </div>
              <KvTiles
                :items="[
                  {
                    k: `${t('dashboard.total')} · ${t('dashboard.home.colExpected')}`,
                    v: fmtMoney(h.income.value.expected),
                  },
                  {
                    k: `${t('dashboard.total')} · ${t('dashboard.home.colReceived')}`,
                    v: fmtMoney(h.income.value.total),
                  },
                ]"
              />
              <span
                v-if="h.laterIn.value"
                class="text-12 text-ink-3"
                >{{ h.laterIn.value }}</span
              >
            </PanelSection>
          </template>
          <!-- 보내는 돈 -->
          <PanelSection
            v-else-if="box === 'send'"
            :title="t('dashboard.home.box.sendHint', { date: mdShort(dates.transfer.date) })"
          >
            <b class="text-24 font-extrabold tracking-[-0.02em] text-send-ink tabular-nums">{{
              fmtMoney(fig.send)
            }}</b>
            <div>
              <PanelRow
                v-for="o in h.sends.value"
                plain
                :key="o.key"
                :name="o.name"
                :sub="o.sub"
                :dot="mark('out')"
                :amount="fmtMoney(o.amount)"
              />
            </div>
            <span
              v-if="!h.sends.value.length"
              class="text-12 text-ink-3"
              >{{ t('dashboard.home.noOut') }}</span
            >
          </PanelSection>
          <!-- 이 달 지출 -->
          <PanelSection
            v-else-if="box === 'out'"
            :title="t('dashboard.home.box.outHint')"
          >
            <b class="text-24 font-extrabold tracking-[-0.02em] text-spend-ink tabular-nums">{{
              fmtMoney(fig.out)
            }}</b>
            <div>
              <PanelRow
                v-for="o in outRows"
                :key="o.key"
                :name="o.name"
                :sub="o.sub"
                :dot="mark('spend')"
                :amount="o.mark.main"
                :mark="o.mark"
                @receipt="act = { of: o.of, name: o.name, when: o.sub }"
              />
              <PanelRow
                v-for="o in payOutRows"
                :key="o.key"
                data-testid="payout-row"
                :name="o.name"
                :sub="o.sub"
                :dot="mark('spend')"
                :amount="o.mark?.main ?? fmtMoney(o.amount)"
                :mark="o.mark"
                @receipt="o.of && (act = { of: o.of, name: o.name, when: o.sub })"
              />
            </div>
            <span
              v-if="!outRows.length && !payOutRows.length"
              class="text-12 text-ink-3"
              >{{ t('dashboard.home.box.noSpend') }}</span
            >
          </PanelSection>
          <!-- 여유 -->
          <template v-else>
            <PanelSection :title="t('dashboard.home.box.restHint')">
              <b
                :class="fig.short ? 'text-warn-ink' : 'text-rest-ink'"
                class="tabular-nums"
                data-testid="box-rest"
                :style="{ fontSize: '24px', fontWeight: 800, letterSpacing: '-.02em' }"
                >{{ fmtMoney(fig.rest) }}</b
              >
              <span class="text-12 text-ink-3 tabular-nums"
                >{{ t('dashboard.home.kpi.left', { amount: fmtMoney(fig.left) }) }} ·
                {{
                  t('dashboard.home.kpi.spent', {
                    amount: fig.out ? `−${fmtMoney(fig.out)}` : fmtMoney(0),
                  })
                }}</span
              >
              <span
                :class="fig.short ? 'text-warn-ink' : undefined"
                v-if="h.why.value"
                class="text-12 text-ink-3"
                >{{ h.why.value }}</span
              >
            </PanelSection>
            <PanelSection :title="t('dashboard.home.box.placeTitle')">
              <div>
                <PanelRow
                  v-for="x in h.places.value"
                  plain
                  :key="x.key"
                  :name="x.name"
                  :sub="x.sub"
                  :dot="mark(fig.short ? 'warn' : 'rest')"
                  :amount="fmtMoney(x.amount)"
                />
              </div>
            </PanelSection>
          </template>
          <template #foot>
            <template v-if="box === 'inc'">
              <Button
                sm
                icon="plus"
                to="/income"
                >{{ t('dashboard.home.writeExtra') }}</Button
              >
              <span class="grow" />
              <Button
                sm
                :kind="h.salary.value.received === null ? 'pri' : undefined"
                icon="doc"
                data-testid="home-salary"
                @click="openSalary"
                >{{ t('dashboard.home.writeSalary') }}</Button
              >
            </template>
            <template v-else-if="box === 'send'">
              <span class="flex-1 text-12 text-ink-3">{{ t('dashboard.home.box.sendFoot') }}</span>
              <Button
                sm
                icon="swap"
                :to="flowTo(ym)"
                >{{ t('dashboard.home.box.flow') }}</Button
              >
            </template>
            <template v-else-if="box === 'out'">
              <span class="flex-1 text-12 text-ink-3">{{
                fig.subsSpend > 0
                  ? t('dashboard.home.box.outFootSubs', { amount: fmtMoney(fig.subsSpend) })
                  : t('dashboard.home.box.outFoot')
              }}</span>
              <Button
                sm
                icon="doc"
                to="/spend/general"
                >{{ t('dashboard.home.box.spend') }}</Button
              >
            </template>
            <template v-else>
              <span class="grow" />
              <Button
                sm
                icon="pencil"
                :to="flowTo(ym)"
                >{{ t('dashboard.home.editSplit') }}</Button
              >
            </template>
          </template>
        </InfoPanel>
      </template>
      <aside
        v-else
        class="paside flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="t('dashboard.home.box.label')"
        data-box=""
      >
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="home-todo"
        >
          <h2 class="m-0 text-15 font-bold">
            {{ t('dashboard.home.todo.title') }}
            <span
              v-if="todos.length"
              class="text-13 font-semibold text-warn-ink tabular-nums"
              >{{ todos.length }}</span
            >
          </h2>
          <div
            v-for="x in todos"
            :key="x.key"
            class="flex items-center gap-2.5 rounded-[10px] bg-soft p-2.5"
            :data-todo="x.key"
          >
            <span
              data-testid="nm"
              class="nm flex min-w-0 flex-1 flex-col gap-0.5"
              ><b
                class="block max-w-full min-w-0 overflow-hidden text-14 font-semibold text-ellipsis whitespace-nowrap"
                v-ell
                >{{ x.title }}</b
              ><small
                class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
                v-ell
                >{{ x.reason }}</small
              ></span
            >
            <Button
              sm
              :kind="x.key === 'salary' ? 'pri' : undefined"
              :aria-label="`${x.title} ${x.btn}`"
              @click="x.go()"
              >{{ x.btn }}</Button
            >
          </div>
          <span
            v-if="!todos.length"
            class="text-12 text-ink-3"
            >{{ t('dashboard.home.todo.none') }}</span
          >
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="home-soon"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <h2 class="m-0 text-15 font-bold">{{ t('dashboard.home.soon') }}</h2>
            <span class="text-12 text-ink-3">{{ t('dashboard.home.soonAux') }}</span>
          </div>
          <div>
            <LedgerRow
              v-for="p in soon"
              :key="p.key"
              :name="payName(p)"
              :sub="`${monthShort(p.date.getMonth() + 1)} ${p.date.getDate()} · D-${p.dday}`"
              :chip="{
                text: payMark(p).label,
                dashed: payMark(p).cls !== 'ok',
                tone: payMark(p).cls === 'ok' ? 'in' : 'none',
              }"
              :amount="payMark(p).main"
              tone="spend"
            >
              <RowActions
                :items="[
                  {
                    icon: 'receipt',
                    label: `${payName(p)} ${payMark(p).cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')}`,
                    tip: payMark(p).cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd'),
                    onClick: () => openPay(p),
                  },
                ]"
              />
            </LedgerRow>
          </div>
          <span
            v-if="!soon.length"
            class="text-12 text-ink-3"
            >{{ t('dashboard.home.noSoon') }}</span
          >
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="home-events"
        >
          <CapList
            :rows="schedRows"
            :max="3"
            :key-of="(e) => e.key"
            :title="t('dashboard.upcomingEvents')"
            more-to="/events"
            :more-label="bare(t('dashboard.home.eventsLink'))"
          >
            <template #default="{ row: e }"
              ><LedgerRow
                :block="e.block"
                :name="e.name"
                :sub="e.note"
            /></template>
          </CapList>
        </section>
      </aside>
    </div>

    <!-- 실제 금액 넣기 (spec 020 R-3, R-5) -->
    <ActualDialog
      v-if="act"
      :key="JSON.stringify([act.of.kind, act.name])"
      :name="act.name"
      :when="act.when"
      :est="expectedOf(act.of)"
      :act="actualOf(act.of)"
      :income="act.of.kind === 'income'"
      :salary="act.of.kind === 'income' && act.of.itemId === null"
      :today="today"
      :effect="effectLine"
      :busy="actBusy"
      @close="act = null"
      @save="saveAct"
      @clear="clearAct"
    />

    <!-- 기록 추가 -->
    <Dialog
      v-if="adding"
      :title="t('shell.addRecord')"
      :hint="t('addRecord.lead')"
      @close="adding = false"
    >
      <ChoiceCards
        v-model="addKind"
        :items="ADD_KINDS"
        :label="t('addRecord.kindLabel')"
        :cols="2"
      />
      <Field
        class="gap-2!"
        v-if="addKind === 'todo'"
        v-slot="{ id }"
        :label="t('addRecord.content')"
        req
        ><TextInput
          :id="id"
          v-model="addText"
          :placeholder="t('addRecord.contentPh')"
      /></Field>
      <template v-else-if="addKind === 'event'">
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="t('addRecord.eventTitle')"
          req
          ><TextInput
            :id="id"
            v-model="evTitle"
            :placeholder="t('addRecord.eventTitlePh')"
        /></Field>
        <Field
          class="gap-2!"
          v-slot="{ id, hid }"
          :label="t('addRecord.when')"
          req
          :hint="t('addRecord.whenHint')"
          ><TextInput
            :id="id"
            v-model="evWhen"
            mono
            :describedby="hid"
        /></Field>
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="t('addRecord.eventKind')"
          as-button
          ><Dropdown
            :id="id"
            v-model="evKind"
            :options="evKinds"
            :title="t('addRecord.eventKind')"
            full
            :labelledby="lid"
        /></Field>
      </template>
      <Note v-else>{{
        addKind === 'sub' ? t('addRecord.subNote') : t('addRecord.oneoffNote')
      }}</Note>
      <Note
        v-if="addError"
        warn
        role="alert"
        >{{ addError }}</Note
      >
      <template #foot>
        <span class="grow text-13 text-ink-3">{{ t('addRecord.foot') }}</span>
        <Button
          sm
          kind="ghost"
          @click="adding = false"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          sm
          kind="pri"
          :disabled="addBusy"
          @click="saveAdd"
          >{{
            addKind === 'sub' || addKind === 'oneoff' ? t('common.next') : t('common.save')
          }}</Button
        >
      </template>
    </Dialog>

    <!-- 확인할 것 고치기 -->
    <Dialog
      v-if="chkEd.item.value"
      :title="t('dashboard.editCheck')"
      @close="chkEd.close"
    >
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('dashboard.details')"
        req
        ><TextInput
          :id="id"
          v-model="chkEd.item.value.text"
      /></Field>
      <Note
        v-if="chkEd.error.value"
        warn
        role="alert"
        >{{ chkEd.error.value }}</Note
      >
      <template #foot>
        <Button
          v-if="chkEd.item.value.id"
          sm
          kind="bad"
          icon="trash"
          @click="asking = true"
          >{{ t('common.delete') }}</Button
        >
        <span class="grow" />
        <Button
          sm
          kind="ghost"
          @click="chkEd.close"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          sm
          kind="pri"
          :disabled="chkEd.busy.value"
          @click="chkEd.save"
          >{{ t('common.save') }}</Button
        >
      </template>
    </Dialog>
    <Dialog
      v-if="asking && chkEd.item.value"
      :title="t('common.deleteAsk', { name: chkEd.item.value.text.trim() })"
      :width="480"
      @close="asking = false"
    >
      <Note>{{ t('common.deleteAskNote') }}</Note>
      <template #foot>
        <span class="grow" />
        <Button
          sm
          kind="ghost"
          @click="asking = false"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          sm
          kind="danger"
          @click="removeCheck"
          >{{ t('common.delete') }}</Button
        >
      </template>
    </Dialog>
  </main>
</template>
