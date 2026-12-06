<script setup lang="ts">
import {
  accountLine,
  adjustOf,
  adjustStart,
  baseAmount,
  limitTone,
  monthPlans,
  pctOf,
  shareOf,
  sumStatus,
  yearSent,
  type LimitTone,
} from '@allot/core/budget-page'
import {
  addYm,
  goalMonth,
  groupAt,
  groupValue,
  lastBalance,
  maturityAmount,
  maturityOf,
  monthsBetween,
  nextTransferYm,
  phaseAt,
  phaseNumbers,
  projectAccount,
  yearContribution,
  ymd,
} from '@allot/core/calc'
import type { Account, BudgetGroup, SplitMode } from '@allot/core/data/types'
import { groupSent } from '@allot/core/money-flow'
// 저축 · 투자 (spec 013 S-1, S-3, S-4, S-14, S-15; spec 022 R-4: the design's 저축 / 투자 boards, BudgetView). The menu's
// items are the bank accounts whose `group` is this menu; `groupAt` gives the month shown (amount split = each item's
// monthly or phase amount; ratio split = the phase's total for the menu's target × the item's ratio, to 1,000). The split
// is a setting (`savingSplit` / `investSplit`) saved the moment it changes, on the strip "월급에서 받는 돈" as on the
// screen before (the app's model: one split per menu, not per item). Without the menu's target the strip offers to
// create it (or, when the items already have targets of their own, says so and links to 자금 흐름). 총액 수정 opens the
// month's total dialog (이번 달만 / 구간 끝까지). Tiles — 저축: 이달 보냄 (the next transfer under it), the month-end
// balance expected (지금 and 1년 뒤 under it), 목표까지, 가까운 목표; 투자: 이달 보냄, 올해 넣은 돈 (planned), 목표 비중과
// 차이 (balance records, `weightsNow`; told only when every item has a record — the app has no 평가금), 연 한도. The aside
// shows the chosen item: 지금 (its last balance record) and the five months from the month shown, dashed, with its goal
// as a line; without a record it says so. Second tab: 저축 만기 일정 (its 만기 후 opens the editor's second step), 투자
// 월별 기록. Every value is the screen before's; only the month is the one shown (view.ym) instead of always this month.
// What the items get (이달 보냄 and its trend, the next month, 올해 넣은 돈, each item's amount, the aside, the CSV) is the
// money flow's figure (`groupSent`, spec 021 R-2, R-5; review PR #81 F-2): what really reaches each item's account. Where
// the flow agrees with the menu's own figure (`groupAt`) nothing changes; where another target sends to an item's account,
// or the menu has no target, the item shows what the flow sends, marked 흐름. The list's summary (sum line, 합계 and its
// status) is the split of the menu target's amount and stays the menu's own (review PR #81 RR-1).
import { computed, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { groupCsvRows, nearestEvent, weightsNow, type GoalEvent } from '../../lib/budget-view'
import { downloadCsv } from '../../lib/csv'
import { fmtDate, fmtMoney } from '../../lib/display'
import { manLegend, monthLong, monthShort } from '../../lib/format'
import { offDays } from '../../lib/holidays-lazy'
import { rateText } from '../../lib/labels'
import { monthDatesOf, thisYm } from '../../lib/month'
import { localToday } from '../../lib/now'
import { saveItem, saveSettings, store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { monthsAround, trendOf } from '../../lib/trend'
import { view } from '../../lib/view'
import AccountDialog from '../account/AccountDialog.vue'
import Button from '../ui/Button.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import Seg from '../ui/Seg.vue'
import { bandOf } from './band'
import BudgetView, {
  type ViewCell,
  type ViewDetail,
  type ViewRow,
  type ViewTile,
  type StatusTone,
} from './BudgetView.vue'
import HistoryTable from './HistoryTable.vue'
import MaturityTable from './MaturityTable.vue'
import TotalDialog from './TotalDialog.vue'

const props = defineProps<{ group: BudgetGroup }>()
const saving = props.group === 'saving'
const m = (key: string, vars?: Record<string, string | number>) =>
  t(`budget.${props.group}.${key}` as MessageKey, vars)
const v = (key: string, vars?: Record<string, string | number>) =>
  t(`budget.v.${key}` as MessageKey, vars)
const cat = computed(() => m('cat'))

const todayStr = ymd(localToday())
const nowYm = thisYm()
const ym = computed({
  get: () => view.ym,
  set: (x: string) => {
    if (x) view.ym = x
  },
})
const monthName = computed(() => monthLong(Number(ym.value.slice(5, 7))))
const ymText = (x: string) =>
  v('ym', { year: Number(x.slice(0, 4)), month: monthLong(Number(x.slice(5, 7))) })
// the yearly limit counts a calendar year on every month basis (spec 018 S-3): the year of the month shown
const year = computed(() => Number(ym.value.slice(0, 4)))

const g = computed(() =>
  groupAt(
    props.group,
    store.accounts,
    store.phases,
    store.targets,
    store.settings,
    ym.value,
    store.monthAdjusts,
  ),
)
const items = computed(() => g.value.rows.map((r) => r.account))
/** what really reaches each item's account this month (the flow's figure), beside the menu's own */
const reach = computed(() => groupSent(store, props.group, ym.value))
const reachOf = (id: string) => reach.value.rows.find((r) => r.account.id === id)
const phase = computed(() => phaseAt(store.phases, ym.value))
const numbers = computed(() => phaseNumbers(store.phases))
const target = computed(() => g.value.target)
/** spec 019 S-37: the items already get their money from targets of their own accounts — no total is offered then. */
const perItem = computed(() =>
  store.targets.filter(
    (x) => x.kind !== props.group && !!x.accountId && items.value.some((a) => a.id === x.accountId),
  ),
)
const ratio = computed(() => g.value.mode === 'ratio')
const adjust = computed(() =>
  target.value ? adjustOf(store.monthAdjusts, ym.value, target.value.id) : undefined,
)
const adjustBase = computed(() =>
  adjust.value && target.value ? adjustStart(store, ym.value, target.value).base : 0,
)
const targetValue = computed(() =>
  ratio.value ? g.value.total : groupValue(g.value, adjust.value),
)
/** Holidays for the dates and projections: from the oldest balance record of the menu's accounts to 14 months on. */
const off = computed(() => {
  const ids = new Set(items.value.map((a) => a.id))
  const lo = addYm(ym.value < nowYm ? ym.value : nowYm, -1)
  const first = store.balances
    .filter((b) => ids.has(b.accountId))
    .reduce((x, b) => (b.date < x ? b.date : x), `${lo}-01`)
  const hi = addYm(ym.value > nowYm ? ym.value : nowYm, 14)
  return offDays(store.holidaySets, `${first.slice(0, 7)}-01`, `${hi}-01`) ?? new Set<string>()
})
const offs = computed(() => store.off ?? off.value)
const nextYm = computed(() => nextTransferYm(todayStr, store.settings, offs.value, store.cards))
const nextDate = computed(() => monthDatesOf(nextYm.value).transfer.date)
const band = (x: string) => bandOf(store.phases, x)

// ---------- per item: the projection from the month shown, this year's payments, the maturity ----------
const proj = computed(
  () =>
    new Map(
      items.value.map((a) => [a.id, projectAccount(a, store, off.value, ym.value, 12)] as const),
    ),
)
const endOf = (a: Account) => proj.value.get(a.id)?.[0]?.end ?? null
const paid = computed(
  () =>
    new Map(
      items.value.map((a) => [a.id, yearContribution(a, store, off.value, year.value)] as const),
    ),
)
/** The month each Savings goal is reached (`goalMonth` looks up to 50 years ahead: once per change, not per use). */
const goalYm = computed(
  () =>
    new Map(
      items.value.map(
        (a) => [a.id, saving && has(a.goal) ? goalMonth(a, store, off.value) : null] as const,
      ),
    ),
)
const weights = computed(() => weightsNow(items.value, store.balances, g.value.mode))
const weightOf = (id: string) => weights.value.rows.find((r) => r.id === id) ?? null
const has = (x: number | null | undefined): x is number => x !== null && x !== undefined
const toneOf = (x: LimitTone) => (x === 'ok' ? undefined : x)

// ---------- the strip ----------
const linked = computed(() =>
  target.value?.accountId
    ? (store.accounts.find((a) => a.id === target.value!.accountId) ?? null)
    : null,
)
const cells = computed<ViewCell[]>(() => {
  const p = phase.value
  const a = linked.value
  return [
    {
      label: t('budget.fromPay', { name: target.value?.name ?? m('targetName') }),
      value: fmtMoney(targetValue.value),
      big: true,
      sub: adjust.value
        ? t('budget.adjustedSub', { amount: fmtMoney(adjustBase.value) })
        : ratio.value
          ? p
            ? t('budget.total.nowLine', { n: numbers.value[p.id] ?? 0, phase: p.name })
            : t('budget.total.noPhase')
          : t('budget.itemsTotal'),
      action: target.value
        ? { label: t('budget.editTotal'), aria: t('budget.editTotalOf', { cat: cat.value }) }
        : undefined,
    },
    {
      label: t('budget.account'),
      value: a ? a.name : t('budget.notLinked'),
      sub: a ? accountLine(a) || undefined : t('budget.itemAccounts', { n: items.value.length }),
    },
    {
      label: t('budget.day'),
      value: t('budget.dayValue', { day: store.settings.transferDay }),
      sub: t('budget.nextTransfer', { date: fmtDate(nextDate.value) }),
    },
  ]
})
const splitOpts = computed(() => [
  { id: 'amount' as SplitMode, label: t('budget.splitAmount') },
  { id: 'ratio' as SplitMode, label: t('budget.splitRatio') },
])
async function setSplit(mode: SplitMode) {
  if (mode === g.value.mode) return
  try {
    await saveSettings(saving ? { savingSplit: mode } : { investSplit: mode })
    showToast(t('budget.splitSaved'))
  } catch {
    /* the store shows why and puts the saved value back */
  }
}
const creating = ref(false)
async function createTarget() {
  creating.value = true
  try {
    // spec 019 S-34: a target is saved with an account — the menu's total names its first item's account
    const first = items.value[0]
    if (!first) return
    const saved = await saveItem('targets', {
      id: '',
      name: m('targetName'),
      kind: props.group,
      accountId: first.id,
    })
    showToast(t('budget.targetCreated', { name: saved.name }))
  } catch {
    /* shown by the store */
  } finally {
    creating.value = false
  }
}

// ---------- the tiles ----------
const nextMonth = computed(() => groupSent(store, props.group, nextYm.value))
const sending = computed(() => reach.value.rows.filter((r) => r.amount > 0).length)
const goalEvents = computed<GoalEvent[]>(() =>
  saving
    ? items.value.flatMap((a) => {
        const out: GoalEvent[] = []
        const gm = goalYm.value.get(a.id) ?? null
        if (gm && has(a.goal)) out.push({ id: a.id, ym: gm, kind: 'goal', amount: a.goal })
        const mt = maturityOf(a)
        if (mt)
          out.push({
            id: a.id,
            ym: mt.ym,
            kind: 'maturity',
            amount: maturityAmount(a, store, off.value, mt).amount,
          })
        return out
      })
    : [],
)
const tiles = computed<ViewTile[]>(() => {
  const sum = reach.value.sum
  const n = nextMonth.value
  const sent: ViewTile = {
    k: 'month',
    tone: 'out',
    label: v('tileSent'),
    value: fmtMoney(sum),
    // what this menu is sent each month: two months back and three ahead (2026-12-06)
    trend: trendOf(
      monthsAround(ym.value, 2).map((x) => ({
        ym: x,
        v: groupSent(store, props.group, x).sum,
      })),
      nowYm,
      `(${t('mf.expected')})`,
    ),
    sub: {
      text: v('sentSub', { n: sending.value, date: fmtDate(nextDate.value) }),
      tip: [
        m('kpiNext'),
        fmtDate(nextDate.value),
        m('kpiNextSub', {
          amount: fmtMoney(n.sum),
          n: n.rows.filter((r) => r.amount > 0).length,
        }),
      ].join(' · '),
    },
  }
  const list = items.value
  if (saving) {
    const withRec = list.filter((a) => proj.value.get(a.id))
    const at = (a: Account, i: number) => proj.value.get(a.id)?.[i]?.end ?? 0
    const nowBal = withRec.reduce((s, a) => s + (lastBalance(store.balances, a.id)?.amount ?? 0), 0)
    const goals = withRec.filter((a) => has(a.goal))
    const near = nearestEvent(goalEvents.value, ym.value)
    const nearName = near ? (list.find((a) => a.id === near.id)?.name ?? '') : ''
    return [
      sent,
      withRec.length
        ? {
            k: 'end',
            tone: 'bal',
            label: v('tileEnd', { month: monthName.value }),
            value: fmtMoney(withRec.reduce((s, a) => s + at(a, 0), 0)),
            // the balance ahead: the twelve months the projection gives, from this month
            trend: trendOf(
              Array.from({ length: 12 }, (_, i) => ({
                ym: addYm(ym.value, i),
                v: withRec.reduce((s, a) => s + at(a, i), 0),
              })),
              nowYm,
              `(${t('mf.expected')})`,
            ),
            sub: {
              text: v('endSub', {
                now: fmtMoney(nowBal),
                year: fmtMoney(withRec.reduce((s, a) => s + at(a, 11), 0)),
              }),
              tip: [
                m('kpiSavedSub', { n: withRec.length }),
                m('kpiYearSub', { ym: addYm(ym.value, 11) }),
              ].join(' · '),
            },
          }
        : {
            k: 'end',
            tone: 'bal',
            label: v('tileEnd', { month: monthName.value }),
            value: '—',
            sub: m('kpiNoRecord'),
          },
      goals.length
        ? {
            k: 'goal',
            tone: 'rest',
            label: m('kpiGoal'),
            value: fmtMoney(goals.reduce((s, a) => s + Math.max(0, a.goal! - at(a, 0)), 0)),
            sub: m('kpiGoalSub', { n: goals.length }),
          }
        : {
            k: 'goal',
            tone: 'rest',
            label: m('kpiGoal'),
            value: m('kpiGoalNone'),
            sub: m('kpiGoalNoneSub'),
          },
      near
        ? {
            k: 'near',
            tone: 'bal',
            label: v('tileNear'),
            value: ymText(near.ym),
            sub: v(near.kind === 'goal' ? 'nearGoal' : 'nearMaturity', {
              name: nearName,
              amount: fmtMoney(near.amount),
            }),
          }
        : { k: 'near', tone: 'bal', label: v('tileNear'), value: '—', sub: v('nearNone') },
    ]
  }
  const differs = n.sum !== sum
  sent.sub = differs
    ? {
        text: v('fromNext', {
          month: monthLong(Number(nextYm.value.slice(5, 7))),
          amount: fmtMoney(n.sum),
        }),
        tip: (sent.sub as { tip: string }).tip,
      }
    : sent.sub
  const w = weights.value
  const gapName = w.gap ? (list.find((a) => a.id === w.gap!.id)?.name ?? '') : ''
  const limited = list.filter((a) => has(a.annualLimit))
  const tones = new Set(limited.map((a) => limitTone(paid.value.get(a.id) ?? 0, a.annualLimit!)))
  const worst: LimitTone = tones.has('over') ? 'over' : tones.has('near') ? 'near' : 'ok'
  const limitTip = limited
    .map((a) => `${a.name} ${fmtMoney(paid.value.get(a.id) ?? 0)} / ${fmtMoney(a.annualLimit!)}`)
    .join('\n')
  return [
    sent,
    {
      k: 'year',
      tone: 'out',
      label: v('tileYear'),
      value: fmtMoney(yearSent(store, props.group, ym.value)),
      sub: v('yearSub', { m: Number(ym.value.slice(5)) }),
    },
    !ratio.value
      ? { k: 'weight', tone: 'bal', label: v('tileWeight'), value: '—', sub: v('weightAmount') }
      : w.missing.length
        ? {
            k: 'weight',
            tone: 'bal',
            label: v('tileWeight'),
            value: '—',
            sub: v('weightMissing', { n: w.missing.length }),
          }
        : w.gap
          ? {
              k: 'weight',
              tone: 'bal',
              label: v('tileWeight'),
              value: v('gapValue', {
                pp: `${w.gap.pp > 0 ? '+' : w.gap.pp < 0 ? '−' : '±'}${Math.abs(w.gap.pp)}`,
              }),
              sub:
                w.gap.pp === 0
                  ? v('gapNone')
                  : v(w.gap.pp > 0 ? 'gapMore' : 'gapLess', { name: gapName }),
            }
          : {
              k: 'weight',
              tone: 'bal',
              label: v('tileWeight'),
              value: '—',
              sub: v('weightNone'),
            },
    limited.length
      ? {
          k: 'limit',
          tone: 'bal',
          label: m('kpiLimit'),
          value: m(worst === 'over' ? 'limitOver' : worst === 'near' ? 'limitNear' : 'limitOk'),
          sub: { text: m('kpiLimitSub', { n: limited.length }), tip: limitTip },
          warn: worst === 'over' ? m('limitOver') : undefined,
        }
      : {
          k: 'limit',
          tone: 'bal',
          label: m('kpiLimit'),
          value: m('kpiLimitNone'),
          sub: m('kpiLimitNoneSub'),
        },
  ]
})

// ---------- the list ----------
const rows = computed<ViewRow[]>(() =>
  g.value.rows.map(({ account: a, amount }) => {
    const tags = [
      a.kind ?? '',
      ...(a.from && a.from > ym.value ? [t('budget.fromMonth', { ym: a.from })] : []),
      ...(a.stopFrom ? [t('budget.stopped', { ym: a.stopFrom })] : []),
    ].filter(Boolean)
    const base = baseAmount(a, phase.value)
    const end = endOf(a)
    // the flow sends this account something else than the menu's own figure: that is what it gets (F-2)
    const s = reachOf(a.id)
    const flowSays = !!s && s.amount !== s.own
    const row: ViewRow = {
      id: a.id,
      name: a.name,
      tags,
      acct: accountLine(a) || '—',
      end: end === null ? '—' : fmtMoney(end),
      amount: flowSays
        ? fmtMoney(s.amount)
        : ratio.value
          ? fmtMoney(amount)
          : fmtMoney(base.amount),
      amountSub: ratio.value
        ? `${pctOf(a.ratio ?? 0)}%${flowSays ? ` · ${t('mf.title')}` : ''}`
        : flowSays
          ? t('mf.title')
          : base.phased && phase.value
            ? t('budget.phaseAmount', { n: numbers.value[phase.value.id] ?? 0 })
            : t('budget.monthly'),
    }
    if (saving) {
      row.sub =
        [a.rate ? rateText(a.rate) : '', a.term ?? '', a.note ?? ''].filter(Boolean).join(' · ') ||
        undefined
      row.goal = savingGoal(a)
    } else {
      const p = paid.value.get(a.id) ?? 0
      row.sub = [
        has(a.annualLimit)
          ? m('progLimit', {
              paid: fmtMoney(p),
              limit: fmtMoney(a.annualLimit),
              pct: Math.round(shareOf(p, a.annualLimit)),
            })
          : m('progYear', { paid: fmtMoney(p) }),
        a.note ?? '',
      ]
        .filter(Boolean)
        .join(' · ')
      row.goal = investGoal(a)
    }
    return row
  }),
)
function savingGoal(a: Account): ViewRow['goal'] {
  const mt = maturityOf(a)
  const text =
    [
      has(a.goal) ? m('metaGoal', { amount: fmtMoney(a.goal) }) : '',
      mt ? v('maturityAt', { ym: ymText(mt.ym) }) : '',
    ]
      .filter(Boolean)
      .join(' · ') || v('noGoal')
  const cur = endOf(a)
  if (has(a.goal) && cur !== null) {
    const gm = goalYm.value.get(a.id) ?? null
    return {
      text,
      w: shareOf(cur, a.goal),
      label: [`${Math.round(shareOf(cur, a.goal))}%`, gm ? v('goalBy', { month: ymText(gm) }) : '']
        .filter(Boolean)
        .join(' · '),
    }
  }
  if (mt) {
    const done = Math.max(0, Math.min(mt.months, monthsBetween(a.from!, ym.value) + 1))
    return {
      text,
      w: mt.months ? (done / mt.months) * 100 : null,
      label: v('rounds', { n: done, total: mt.months }),
    }
  }
  return {
    text,
    w: null,
    label: cur === null ? m('progNoRecord') : m('progSaved', { cur: fmtMoney(cur) }),
  }
}
function investGoal(a: Account): ViewRow['goal'] {
  if (ratio.value) {
    const w = weightOf(a.id)
    const tgt = w?.target ?? null
    return {
      text: tgt === null ? v('noTargetW') : v('targetW', { pct: tgt }),
      w: w?.now ?? null,
      label:
        w?.now !== null && w?.now !== undefined
          ? v('nowVsTarget', { now: w.now, target: tgt ?? 0 })
          : v('nowUnknown'),
    }
  }
  const p = paid.value.get(a.id) ?? 0
  if (!has(a.annualLimit))
    return { text: m('metaNoLimit'), w: null, label: m('progYear', { paid: fmtMoney(p) }) }
  const tone = toneOf(limitTone(p, a.annualLimit))
  return {
    text: m('metaLimit', { amount: fmtMoney(a.annualLimit) }),
    w: shareOf(p, a.annualLimit),
    label: m('progLimit', {
      paid: fmtMoney(p),
      limit: fmtMoney(a.annualLimit),
      pct: Math.round(shareOf(p, a.annualLimit)),
    }),
    warn: !!tone,
  }
}
// The list's summary — the sum line (항목 n개 · 합 / 비율 합 · 합 / total), 합계 and its status — is the split of the
// menu target's amount over the items: one figure, the menu's own (`groupAt`), never the flow's (review PR #81 RR-1).
const sumLine = computed(() =>
  ratio.value
    ? t('budget.sumRatio', {
        pct: pctOf(g.value.ratioSum),
        sum: fmtMoney(g.value.sum),
        total: fmtMoney(g.value.total),
      })
    : t('budget.sumItems', { n: rows.value.length, amount: fmtMoney(g.value.sum) }),
)
const total = computed(() => {
  const s = sumStatus(g.value, phase.value)
  const c = cat.value
  const [msg, tone]: [string, StatusTone] =
    adjust.value && !ratio.value
      ? g.value.sum > 0
        ? [t('budget.status.adjusted', { amount: fmtMoney(adjust.value.amount) }), 'ok']
        : [t('budget.status.adjustedNoItem', { amount: fmtMoney(adjust.value.amount) }), 'warn']
      : s.code === 'noTarget'
        ? [t('budget.status.noTarget', { cat: c }), 'warn']
        : s.code === 'noPhase'
          ? [t('budget.status.noPhase'), 'warn']
          : s.code === 'same'
            ? [t(s.ratio ? 'budget.status.sameRatio' : 'budget.status.same', { cat: c }), 'ok']
            : s.code === 'under'
              ? [t('budget.status.under', { amount: fmtMoney(s.amount) }), 'warn']
              : s.code === 'over'
                ? [t('budget.status.over', { amount: fmtMoney(s.amount), cat: c }), 'bad']
                : s.code === 'ratioUnder'
                  ? [t('budget.status.ratioUnder', { pct: s.pct, rest: s.rest }), 'warn']
                  : s.code === 'ratioOver'
                    ? [t('budget.status.ratioOver', { pct: s.pct, over: s.over }), 'bad']
                    : [t('budget.status.living'), 'muted']
  return { amount: fmtMoney(g.value.sum), msg, tone }
})

// ---------- the chosen item and the aside ----------
const selected = ref<string | null>(null)
watch(
  rows,
  (r) => {
    if (!r.some((x) => x.id === selected.value)) selected.value = r[0]?.id ?? null
  },
  { immediate: true },
)
const detail = computed<ViewDetail | null>(() => {
  const a = items.value.find((x) => x.id === selected.value)
  if (!a) return null
  const amount = reachOf(a.id)?.amount ?? 0
  const rec = lastBalance(store.balances, a.id)
  const p = proj.value.get(a.id)
  const tip = (label: string, value: number) => `${label} · ${fmtMoney(value)}`
  const bars =
    rec && p
      ? [
          {
            label: v('legNowShort'),
            value: rec.amount,
            current: true,
            top: manLegend(rec.amount),
            tip: tip(v('nowOn', { date: fmtDate(rec.date) }), rec.amount),
          },
          ...p.slice(0, 5).map((x) => ({
            label: monthShort(Number(x.ym.slice(5, 7))),
            value: x.end,
            projected: true,
            top: manLegend(x.end),
            tip: tip(v('endOfMonth', { month: ymText(x.ym) }), x.end),
          })),
        ]
      : []
  const row = rows.value.find((r) => r.id === a.id)
  const end = endOf(a)
  const out: ViewDetail['rows'] = []
  if (saving) {
    const mt = maturityOf(a)
    out.push(
      { k: v('rowGoal'), v: has(a.goal) ? fmtMoney(a.goal) : v('noGoal') },
      { k: v('rowProg'), v: row?.goal?.label ?? '—' },
    )
    if (mt)
      out.push({
        k: t('budget.maturity.colWhen'),
        v: [
          ymText(mt.ym),
          a.afterMaturity?.trim()
            ? `${t('budget.maturity.colAfter')} ${a.afterMaturity.trim()}`
            : '',
        ]
          .filter(Boolean)
          .join(' · '),
      })
  } else {
    const w = weightOf(a.id)
    if (ratio.value)
      out.push(
        {
          k: v('rowTargetW'),
          v: w?.target === null || w?.target === undefined ? '—' : `${w.target}%`,
        },
        {
          k: v('rowNowW'),
          v: w?.now === null || w?.now === undefined ? v('nowUnknown') : `${w.now}%`,
        },
      )
    out.push(
      { k: v('rowYear', { year: year.value }), v: fmtMoney(paid.value.get(a.id) ?? 0) },
      {
        k: t('budget.editor.limit'),
        v: has(a.annualLimit) ? fmtMoney(a.annualLimit) : m('metaNoLimit'),
      },
    )
  }
  out.push({
    k: v('rowEnd', { month: monthName.value }),
    v: end === null ? '—' : fmtMoney(end),
    strong: true,
  })
  return {
    kicker: v('projKicker'),
    name: a.name,
    line: [accountLine(a), v('monthlyIs', { amount: fmtMoney(amount) })]
      .filter(Boolean)
      .join(' · '),
    bars,
    chartLabel: v('chartLabel', { name: a.name }),
    goal: has(a.goal)
      ? { value: a.goal, label: v('goalLine', { amount: manLegend(a.goal) }) }
      : undefined,
    legend: { solid: v('legNow'), projected: v('legProj'), goal: v('legGoal') },
    noChart: m('kpiNoRecord'),
    rows: out,
    editLabel: v('editName', { name: a.name }),
  }
})

// ---------- CSV ----------
function exportCsv() {
  const H = (k: string) => v(`csv.${k}`)
  const head = {
    name: H('name'),
    kind: H('kind'),
    bank: H('bank'),
    last4: H('last4'),
    amount: H('amount'),
    ratio: H('ratio'),
    month: H('month'),
    from: H('from'),
    stop: H('stop'),
    rate: H('rate'),
    term: H('term'),
    goal: H('goal'),
    limit: H('limit'),
    afterMaturity: H('afterMaturity'),
    balance: H('balance'),
    end: H('end'),
    note: H('note'),
  }
  const list = reach.value.rows.map((r) => ({
    account: r.account,
    amount: r.amount,
    balance: lastBalance(store.balances, r.account.id)?.amount ?? null,
    end: endOf(r.account),
  }))
  downloadCsv(`allot-${props.group}-${ym.value}.csv`, groupCsvRows(head, list))
}

// ---------- editors ----------
/** undefined = closed, null = a new item. */
const editing = ref<Account | null | undefined>(undefined)
const editStep = ref(1)
const openEdit = (id: string, step = 1) => {
  editStep.value = step
  editing.value = store.accounts.find((a) => a.id === id) ?? undefined
}
const openNew = () => {
  editStep.value = 1
  editing.value = null
}
const totalOpen = ref(false)

// ---------- the second tab (S-15) ----------
const tab = ref('list')
const tabs = computed(() => [
  { id: 'list', label: m('tabList'), count: rows.value.length },
  saving
    ? { id: 'maturity', label: t('budget.tabMaturity') }
    : { id: 'history', label: t('budget.tabHistory') },
])
const plans = computed(() => (saving ? [] : monthPlans(store, 'invest', ym.value)))
</script>

<template>
  <BudgetView
    v-model:ym="ym"
    v-model:tab="tab"
    v-model:selected="selected"
    :data-testid="`budget-${props.group}`"
    :title="m('title')"
    :desc="
      v(saving ? 'descSaving' : 'descInvest', { n: items.length, day: store.settings.transferDay })
    "
    :add-label="m('addLabel')"
    :csv-label="v('csvLabel', { month: monthName })"
    :now="nowYm"
    :band="band"
    :tiles="tiles"
    :cells="cells"
    :split-label="t('budget.split')"
    :tabs="tabs"
    :list-title="m('listTitle')"
    :list-hint="v('pickHint')"
    :sum-line="sumLine"
    :cols="{
      name: m('colName'),
      amount: ratio ? t('budget.colRatioAmount') : t('budget.colAmount'),
      acct: v('colAcct'),
      goal: v(saving ? 'colGoal' : ratio ? 'colWeight' : 'colLimit'),
      end: v('colEnd', { month: monthName }),
    }"
    :rows="rows"
    :end-label="v('colEnd', { month: monthName })"
    :total="total"
    :note="m(ratio ? 'noteRatio' : 'noteAmount')"
    :empty="t('budget.empty', { add: m('addLabel') })"
    :detail="detail"
    @add="openNew"
    @edit="openEdit"
    @action="totalOpen = true"
    @csv="exportCsv"
  >
    <template
      v-if="!target"
      #notice
    >
      <div class="px-4.5 pt-3.5 pb-0">
        <Note
          v-if="perItem.length"
          data-testid="per-item-targets"
        >
          {{ t('budget.perItemNote', { cat, n: perItem.length }) }}
          <OpenLink
            to="/flow"
            :name="t('mf.title')"
            class="ml-2!"
          />
        </Note>
        <Note
          v-else
          warn
          data-testid="no-target"
        >
          {{ t('budget.noTargetNote', { cat }) }}
          <Button
            sm
            kind="pri"
            :disabled="creating || !items.length"
            class="ml-2!"
            @click="createTarget"
            >{{ t('budget.createTarget', { cat }) }}</Button
          >
          <span
            v-if="!items.length"
            class="mt-1.5 block text-12 text-ink-3"
            data-testid="no-target-first"
            >{{ t('budget.createTargetFirst') }}</span
          >
        </Note>
      </div>
    </template>
    <template #split>
      <Seg
        :model-value="g.mode"
        :items="splitOpts"
        :label="t('budget.split')"
        data-testid="budget-split"
        @update:model-value="setSplit"
      />
      <span class="text-12 text-ink-3">{{ m(ratio ? 'ratioHint' : 'amountHint') }}</span>
    </template>
    <template #tab>
      <MaturityTable
        v-if="saving"
        :items="items"
        :now="nowYm"
        @edit="openEdit($event, 2)"
      />
      <HistoryTable
        v-else
        :title="t('budget.history.titleInvest')"
        :rows="plans"
        :now="nowYm"
        :cols="[
          t('budget.history.colMonth'),
          t('budget.history.colPlan'),
          t('budget.history.colSent'),
          t('budget.history.colDiff'),
        ]"
        :note="target ? '' : t('budget.history.noTarget', { cat })"
      />
    </template>
    <AccountDialog
      v-if="editing !== undefined"
      :key="editing?.id ?? 'new'"
      :use="props.group"
      :initial="editing"
      :total="g.total"
      :start-step="editStep"
      @close="editing = undefined"
    />
    <TotalDialog
      v-if="totalOpen && target"
      :target="target"
      :ym="ym"
      @close="totalOpen = false"
    />
  </BudgetView>
</template>
