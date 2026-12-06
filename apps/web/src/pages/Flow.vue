<script setup lang="ts">
import { unlinkedTargets } from '@allot/core/accounts'
import { adjustable, adjustOf } from '@allot/core/budget-page'
import {
  addYm,
  drawnOf,
  flowAt,
  lastBalance,
  modeOf,
  needsHolidays,
  phaseAt,
  phaseNumbers,
  projectAccount,
  sendKind,
  ymd,
  ymLabel,
} from '@allot/core/calc'
import type {
  Account,
  AccountTransfer,
  AllocationKind,
  AllocationTarget,
  Card as CardRow,
  OutgoCard,
  Phase,
} from '@allot/core/data/types'
import { moneyFlow, type MfAccount, type MfLine, type MfOutgo } from '@allot/core/money-flow'
// 자금 흐름 (spec 021; spec 022 R-4: the design canvas's layout). The numbers are `moneyFlow`'s (src/lib/money-flow.ts):
// nothing is worked out here. The head: the month, CSV and 분배 고치기 (one dialog with 이 달만 / 이 구간 / 새 구간,
// FlowEditDialog); under it the 구간 toolbar (a phase dropdown that goes to it, the phase pill, the period, + 통장,
// + 보내기, + 구간) and the three numbers 들어옴 · 보냄 · 여유 (kept from the screen before). The map card: the legend,
// the column titles, income cards → account cards → outgo cards in as many columns as the chains need, ribbons as
// thick as their amounts, the cards in the design's look (kind line, name, amount; the pay account in the warning look
// with 모자람 when short). On a phone: the design's two-stage maps (분배: what comes in → the accounts; then each account
// that sends on, the pay account first as 여유와 지출, kit FlowMini). A picked card shows "고른 카드 내역" in the box on
// the right (a bottom sheet on a phone): its kind, name, amount, 고치기, what comes in, what goes out, what is left —
// for an outgo card its items, for a 나가는 만큼 amount its lines. The box only shows; every change is a visible button
// that opens a large dialog (src/components/flow/). Under the map: the accounts and cards, the living items and the
// split settings (FlowSetup).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AccountDialog from '../components/account/AccountDialog.vue'
import AccountSheet from '../components/flow/AccountSheet.vue'
import AdjustDialog from '../components/flow/AdjustDialog.vue'
import CalcDialog from '../components/flow/CalcDialog.vue'
import CardEditor from '../components/flow/CardEditor.vue'
import CardPayDialog from '../components/flow/CardPayDialog.vue'
import ChangeFromDialog from '../components/flow/ChangeFromDialog.vue'
import FlowEditDialog from '../components/flow/FlowEditDialog.vue'
import FlowSetup from '../components/flow/FlowSetup.vue'
import LinkDialog from '../components/flow/LinkDialog.vue'
import OutgoCardEditor from '../components/flow/OutgoCardEditor.vue'
import PayTryDialog from '../components/flow/PayTryDialog.vue'
import PhaseEditor from '../components/flow/PhaseEditor.vue'
import PickAccountDialog from '../components/flow/PickAccountDialog.vue'
import SendDialog from '../components/flow/SendDialog.vue'
import SplitDialog from '../components/flow/SplitDialog.vue'
import TargetEditor from '../components/flow/TargetEditor.vue'
import TransferEditor from '../components/flow/TransferEditor.vue'
import { kitIcon } from '../components/home/useHome'
import Button from '../components/ui/Button.vue'
import Dropdown from '../components/ui/Dropdown.vue'
import FlowMini, { type MiniCard } from '../components/ui/FlowMini.vue'
import FlowRibbons, {
  type FlowLink as RibbonLink,
  type FlowNode as RibbonNode,
} from '../components/ui/FlowRibbons.vue'
import IconButton from '../components/ui/IconButton.vue'
import type { IconName } from '../components/ui/icons'
import InfoPanel from '../components/ui/InfoPanel.vue'
import KvList from '../components/ui/KvList.vue'
import MiniBars from '../components/ui/MiniBars.vue'
import MonthPicker, { type MonthBand } from '../components/ui/MonthPicker.vue'
import Note from '../components/ui/Note.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import PageHead from '../components/ui/PageHead.vue'
import PageSub from '../components/ui/PageSub.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import PanelSection from '../components/ui/PanelSection.vue'
import Pill from '../components/ui/Pill.vue'
import RatioBar from '../components/ui/RatioBar.vue'
import StatTile from '../components/ui/StatTile.vue'
import TodoBox from '../components/ui/TodoBox.vue'
import { ink, mark, type Tone } from '../components/ui/tone'
import { t, lang } from '../i18n'
import { downloadCsv, wonCell, type CsvCell } from '../lib/csv'
import { fmtDate, fmtMoney } from '../lib/display'
import { accName, dateLabel, dayOf } from '../lib/flow-look'
import { manLegend, monthLong, monthShort } from '../lib/format'
import { offDays } from '../lib/holidays-lazy'
import { homeFigures } from '../lib/home'
import { accountIcon, targetIconOf, transferIcon } from '../lib/icon-pick'
import { periodLabel, ymOfDay } from '../lib/month'
import { localToday } from '../lib/now'
import { layoutMap } from '../lib/sankey'
import { store } from '../lib/store'
import { monthsAround, trendOf } from '../lib/trend'
import { view } from '../lib/view'

const today = ymd(localToday())
const thisYm = ymOfDay(today)
const ym = computed({
  get: () => view.ym,
  set: (v: string) => {
    if (v) {
      view.ym = v
      pick.value = null
    }
  },
})
const monthName = computed(() => monthLong(Number(ym.value.slice(5, 7))))
// 현황's links carry the month as `?ym=` (spec 019 S-12): the page opens on it
const route = useRoute()
const router = useRouter()
function ymFromQuery() {
  if (route.path !== '/flow') return
  const q = Array.isArray(route.query.ym) ? route.query.ym[0] : route.query.ym
  if (typeof q === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(q)) view.ym = q
}
ymFromQuery()
watch(() => route.query.ym, ymFromQuery)

// ---------- the month's money ----------
/** A take-home tried on this screen only (never saved); null = what comes in that month. */
const payTry = ref<number | null>(null)
const f = computed(() =>
  moneyFlow(store, ym.value, payTry.value === null ? {} : { pay: payTry.value }),
)
const fig = computed(() => homeFigures(f.value.money))
const payCard = computed(() => f.value.accounts.find((a) => a.pay)!)
const payName = computed(() =>
  f.value.payAccountId ? accName(f.value.payAccountId) : t('flow.payName'),
)

// ---------- the head ----------
const numbers = computed(() => phaseNumbers(store.phases))
const phase = computed(() => phaseAt(store.phases, ym.value))
const phaseText = computed(() =>
  phase.value
    ? t('flow.phaseChip', { n: numbers.value[phase.value.id] ?? 0, name: phase.value.name })
    : t('shell.outOfPhase'),
)
const period = computed(() => periodLabel(ym.value))
const band = (m: string): MonthBand | undefined => {
  const p = store.phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
  if (!p) return undefined
  const n = numbers.value[p.id] ?? 0
  const two = n % 2 === 0
  return {
    color: two ? 'bg-brand' : 'bg-neutral',
    note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined,
    noteColor: two ? 'text-brand' : 'text-ink-2',
    aria: t('flow.phaseChip', { n, name: p.name }),
  }
}
const sentCount = computed(
  () =>
    payCard.value.out.filter(
      (l) => (l.kind === 'target' || l.kind === 'group' || l.kind === 'transfer') && l.amount > 0,
    ).length,
)
/** The bar of where the money goes, in the four amounts' colours only (as 현황): 보냄 · 빠짐 · 여유. */
// mock 2026-12-06: 보냄 split into what the receiving accounts spend this month (outgo cards) and what they keep or pass on
const sentSpent = computed(() => {
  const x = f.value
  let spent = 0
  for (const a of x.accounts) {
    if (a.pay) continue
    const fromPay = x.links
      .filter((l) => l.to === a.id && l.from === x.pay && l.kind !== 'rest')
      .reduce((s, l) => s + l.amount, 0)
    if (!fromPay) continue
    const outgo = a.out.filter((l) => l.kind === 'outgo').reduce((s, l) => s + l.amount, 0)
    spent += Math.min(fromPay, outgo)
  }
  return Math.min(spent, fig.value.send)
})
const ko = computed(() => lang.value !== 'en')
const bar = computed(() =>
  [
    { label: ko.value ? '보내서 씀' : 'Sent, spent', value: sentSpent.value, color: mark('out') },
    {
      label: ko.value ? '보내서 둠' : 'Sent, kept',
      value: fig.value.send - sentSpent.value,
      color: mark('out'),
      dashed: true,
    },
    { label: t('dashboard.home.kpi.out'), value: fig.value.out, color: mark('spend') },
    {
      label: t('dashboard.home.kpi.rest'),
      value: Math.max(fig.value.rest, 0),
      color: mark('rest'),
    },
  ].filter((p) => p.value > 0),
)
const barLabel = computed(() =>
  t('mf.barLabel', {
    month: monthName.value,
    list: bar.value.map((p) => `${p.label} ${fmtMoney(p.value)}`).join(', ') || '—',
  }),
)

// ---------- names ----------
const targetOf = (id: string | undefined) =>
  id ? store.targets.find((x) => x.id === id) : undefined
const transferOf = (id: string | undefined) =>
  id ? store.transfers.find((x) => x.id === id) : undefined
const accountOf = (a: MfAccount) =>
  a.accountId ? store.accounts.find((x) => x.id === a.accountId) : undefined
const accTitle = (a: MfAccount) => (a.pay ? payName.value : accName(a.accountId))
const cardName = (id: string | undefined) => store.cards.find((c) => c.id === id)?.name ?? '—'
function outgoTitle(o: MfOutgo) {
  if (o.kind === 'user') return o.name
  if (o.kind === 'bill') return t('mf.billOf', { name: cardName(o.cardId) })
  return t(`mf.own.${o.kind}`)
}
const cardById = (id: string) => f.value.accounts.find((a) => a.id === id)
const outgoById = (id: string) => f.value.outgo.find((o) => o.id === id)
const incomeById = (id: string) => f.value.incomes.find((i) => i.id === id)
const incomeName = (key: string) => {
  const i = f.value.incomes.find((x) => x.key === key)
  return i?.name ?? t('flow.salary')
}
/** The name of whatever card an id is (a line's other end). */
function titleOf(id: string | undefined): string {
  if (!id) return ''
  const a = cardById(id)
  if (a) return accTitle(a)
  const o = outgoById(id)
  if (o) return outgoTitle(o)
  const i = incomeById(id)
  return i ? (i.name ?? t('flow.salary')) : ''
}
/** an account card's kind line (the design's "통장 · 생활"; the pay account "통장 · 여유") */
const accKind = (a: MfAccount) =>
  `${t('mf.ck.acc')} · ${a.pay ? t('mf.ck.rest') : t(`mf.kind.${a.kind}`)}`
const labelOf = (k: AllocationKind) =>
  t(`flow.label.${k === 'fixed' || k === 'remainder' ? 'other' : k}`)
function lineName(l: MfLine, side: 'in' | 'out'): string {
  if (l.kind === 'target' || l.kind === 'group') return targetOf(l.targetId)?.name ?? '—'
  if (l.kind === 'transfer') return transferOf(l.transferId)?.name ?? '—'
  if (l.kind === 'income') return incomeName(l.incomeKey ?? '')
  if (l.kind === 'pool')
    return side === 'out'
      ? t('mf.line.poolOut', { pay: payName.value })
      : t('mf.line.poolIn', { name: incomeName(l.incomeKey ?? '') })
  if (l.kind === 'try') return t('mf.line.try')
  if (l.kind === 'card') return t('mf.line.card')
  if (l.kind === 'rest') return t('mf.line.rest')
  return titleOf(l.peer)
}
function lineSub(l: MfLine, side: 'in' | 'out'): string {
  const where =
    l.peer && !l.peer.startsWith('in:') && l.kind !== 'outgo'
      ? side === 'in'
        ? t('mf.from', { name: titleOf(l.peer) })
        : t('mf.to', { name: titleOf(l.peer) })
      : ''
  const tg = targetOf(l.targetId)
  const label = tg
    ? `${labelOf(tg.kind)}${sendKind(tg) ? ` · ${t(`flow.mode.${modeOf(tg)}`)}` : ''}`
    : ''
  const adj = tg && adjustOf(store.monthAdjusts, ym.value, tg.id) ? t('payroll.adjusted') : ''
  return [
    l.kept ? t('mf.kept') : where,
    label,
    adj,
    l.date ? dateLabel(l.date, f.value.period) : '',
    l.apart ? t('mf.apart') : '',
    tg?.note ?? '',
  ]
    .filter(Boolean)
    .join(' · ')
}
const KIND_PATH: Partial<Record<AllocationKind, string>> = {
  living: '/living',
  subscriptions: '/spend/subs',
  saving: '/saving',
  invest: '/invest',
}
const itemType = (type: string) =>
  t(
    `flow.oc.part.${(type === 'refill' ? 'card' : type) as 'subscription' | 'living' | 'spending' | 'card'}`,
  )

// ---------- the map ----------
const phone = ref(false)
const mq = window.matchMedia('(max-width: 760px)')
const onMq = () => {
  phone.value = mq.matches
}
onMq()
const mapEl = ref<HTMLElement | null>(null)
const mapW = ref(720)
let ro: ResizeObserver | undefined
onMounted(() => {
  mq.addEventListener('change', onMq)
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      if (mapEl.value) mapW.value = mapEl.value.clientWidth || mapW.value
    })
    watch(
      mapEl,
      (el) => {
        ro!.disconnect()
        if (el) {
          ro!.observe(el)
          mapW.value = el.clientWidth || mapW.value
        }
      },
      { immediate: true },
    )
  }
})
onBeforeUnmount(() => {
  mq.removeEventListener('change', onMq)
  ro?.disconnect()
})

interface MapCard {
  tag?: string
  rows?: { label: string; value: string; color?: string; strong?: boolean }[]
  id: string
  col: number
  source?: string
  name: string
  sub: string
  amount: number
  icon: IconName
  tone: Tone | 'none'
  dashed?: boolean
  depth: number
  type: 'in' | 'acc' | 'out' | 'tg'
  kind: string
}
/** The map's ribbons: an income into its account, money between accounts, an account into its outgo cards (the pooling of an income goes back to the pay account and is said in the box, not drawn). */
const mapLinks = computed(() => f.value.links.filter((l) => l.kind !== 'pool' && l.amount > 0))
const RIBBON: Record<string, Tone> = { income: 'in', outgo: 'spend', rest: 'rest' }
const mapCards = computed<MapCard[]>(() => {
  const x = f.value
  const out: MapCard[] = []
  for (const i of x.incomes) {
    if (!i.amount) continue
    out.push({
      ...(i.extra ? {} : { tag: i.received !== null ? t('mf.received') : t('mf.expected') }),
      id: i.id,
      col: 0,
      name: i.name ?? t('flow.salary'),
      sub: dateLabel(i.date, x.period),
      amount: i.amount,
      icon: i.key === 'salary' ? 'briefcase' : i.extra ? 'gift' : 'coins',
      tone: 'in',
      depth: 0,
      type: 'in',
      kind: [
        t('mf.ck.in'),
        i.extra ? t('flow.extra') : i.received !== null ? t('mf.received') : t('mf.expected'),
      ].join(' · '),
    })
  }
  // an account's column: the longest way from the pay account (a chain of transfers moves along), the pay account 1
  const accs = x.accounts.filter((a) => a.pay || a.in.length || a.out.length || a.deposits.length)
  const col = new Map<string, number>(accs.map((a) => [a.id, 1]))
  const between = mapLinks.value.filter((l) => col.has(l.from) && col.has(l.to))
  for (let pass = 0; pass < 8; pass++) {
    let moved = false
    for (const l of between) {
      const want = Math.min(6, (col.get(l.from) ?? 1) + 1)
      if (l.to !== x.pay && want > (col.get(l.to) ?? 1)) {
        col.set(l.to, want)
        moved = true
      }
    }
    if (!moved) break
  }
  for (const a of accs) {
    const acc = accountOf(a)
    const source = mapLinks.value.find((l) => l.to === a.id)?.from
    // mock 2026-12-06: what came in and what is really left (the pay account: less the 여유 sent on to another account)
    const restSent = a.pay
      ? x.links
          .filter((l) => l.kind === 'rest' && l.from === a.id && l.to !== a.id)
          .reduce((s, l) => s + l.amount, 0)
      : 0
    const inAmt = a.inSum
    const leftAmt = a.left - restSent
    // the meaning colours: 들어옴 in the colour of where it came from (income, the 여유, money sent); 남음 in plain ink,
    // but the pay account's, which is the 여유
    const restIn = x.links.some((l) => l.kind === 'rest' && l.to === a.id && l.from !== a.id)
    const inInk = a.pay ? ink('in') : restIn ? ink('rest') : ink('out')
    const leftInk = leftAmt < 0 ? 'text-warn-ink' : a.pay ? ink('rest') : 'text-ink'
    const rows = [
      { label: ko.value ? '들어옴' : 'In', value: fmtMoney(inAmt), color: inInk },
      {
        label: ko.value ? '남음' : 'Left',
        value: fmtMoney(leftAmt),
        color: leftInk,
        strong: true,
      },
    ]
    out.push({
      rows,
      id: a.id,
      col: col.get(a.id)!,
      ...(source ? { source } : {}),
      name: accTitle(a),
      sub: t(`mf.kind.${a.kind}`),
      amount: a.pay ? a.left : a.inSum || a.outSum,
      icon: kitIcon(acc ? accountIcon(acc) : 'landmark'),
      tone: 'none',
      depth: a.pay ? 0 : Math.min(2, col.get(a.id)! - 1),
      type: 'acc',
      kind: accKind(a),
    })
  }
  for (const o of x.outgo) {
    if (!o.amount && !o.moved.length) continue
    const c = col.get(o.account) ?? 1
    out.push({
      id: o.id,
      col: c + 1,
      source: o.account,
      name: outgoTitle(o),
      sub: dateLabel(o.date, x.period),
      amount: o.amount,
      icon:
        o.kind === 'bill'
          ? 'card'
          : o.kind === 'subs'
            ? 'repeat'
            : o.kind === 'living'
              ? 'bag'
              : o.kind === 'spend'
                ? 'receipt'
                : 'doc',
      tone: 'spend',
      depth: Math.min(2, c),
      type: 'out',
      kind: `${t('mf.ck.out')} · ${t(`mf.okind.${o.kind}`)}`,
    })
  }
  // a target that wants an account and has none: a dashed card of its own (it needs 통장 고르기)
  for (const tg of unlinked.value)
    out.push({
      id: `tg:${tg.id}`,
      col: 2,
      source: x.pay,
      name: tg.name,
      sub: t('flow.unlinkedText'),
      amount: payCard.value.out.find((l) => l.targetId === tg.id)?.amount ?? 0,
      icon: 'alert',
      tone: 'warn',
      dashed: true,
      depth: 1,
      type: 'tg',
      kind: t('flow.unlinkedText'),
    })
  return out
})
/** every card the same height (the user's rule): three lines — an account's name, 들어옴, 남음; the others' name, amount, date */
const NODE_H = 82
const layout = computed(() =>
  layoutMap(
    mapCards.value.map((c) => ({
      id: c.id,
      col: c.col,
      ...(c.source ? { source: c.source } : {}),
    })),
    mapLinks.value,
    {
      width: mapW.value,
      nodeH: NODE_H,
      payH: NODE_H,
      minW: 176,
      maxW: 220,
      gapX: 64,
      maxRibbon: 48,
    },
  ),
)
const ribbonScale = computed(() => {
  const max = Math.max(0, ...mapLinks.value.map((l) => l.amount))
  let s = max > 0 ? 40 / max : 0
  for (const c of mapCards.value)
    for (const sum of [
      mapLinks.value.filter((l) => l.from === c.id).reduce((a, l) => a + l.amount, 0),
      mapLinks.value.filter((l) => l.to === c.id).reduce((a, l) => a + l.amount, 0),
    ])
      if (sum > 0) s = Math.min(s, (NODE_H - 20) / sum)
  return s
})
/** an amount's colour on a card: what comes in, what is sent, what leaves (spec 022 R-4) */
const AMOUNT_INK: Record<MapCard['type'], string> = {
  in: ink('in'),
  acc: ink('out'),
  out: ink('spend'),
  tg: ink('warn'),
}
const shortName = computed(() => t('mf.short'))
const ribbonNodes = computed<RibbonNode[]>(() =>
  layout.value.rects.map((r) => {
    const c = mapCards.value.find((x) => x.id === r.id)!
    const warn = c.id === f.value.pay && c.amount < 0
    return {
      ...(c.rows ? { rows: c.rows } : {}),
      ...(c.tag ? { tag: c.tag } : {}),
      type: t(`mf.ck.${c.type === 'acc' ? 'acc' : c.type === 'in' ? 'in' : 'out'}`),
      key: c.id,
      x: r.x,
      y: r.y,
      w: r.w,
      h: r.h,
      name: c.name,
      sub: c.sub,
      kind: c.kind,
      amount: fmtMoney(c.amount),
      amountColor: AMOUNT_INK[c.type],
      icon: c.icon,
      tone: c.tone === 'none' ? undefined : c.tone,
      ...(c.dashed ? { dashed: true } : {}),
      ...(warn ? { warn: shortName.value } : c.amount < 0 ? { bad: true } : {}),
      aria: `${c.kind}, ${c.name}, ${c.sub}, ${fmtMoney(c.amount)}${warn ? `, ${shortName.value}` : ''}`,
    }
  }),
)
/** The column titles over the map: 수입, 통장, 지출 (a column that holds both says both). */
const mapCols = computed(() => {
  const by = new Map<number, { x: number; w: number; types: Set<MapCard['type']> }>()
  for (const r of layout.value.rects) {
    const c = mapCards.value.find((x) => x.id === r.id)
    if (!c) continue
    const k = Math.round(r.x)
    const e = by.get(k) ?? { x: r.x, w: r.w, types: new Set() }
    e.types.add(c.type)
    by.set(k, e)
  }
  return [...by.values()]
    .sort((a, b) => a.x - b.x)
    .map((e) => ({
      x: e.x,
      w: e.w,
      label: [
        e.types.has('in') ? t('mf.ck.in') : '',
        e.types.has('acc') ? t('mf.ck.acc') : '',
        e.types.has('out') || e.types.has('tg') ? t('mf.ck.out') : '',
      ]
        .filter(Boolean)
        .join(' · '),
    }))
})
const ribbonLinks = computed<RibbonLink[]>(() =>
  mapLinks.value.map((l) => ({
    key: `${l.from}>${l.to}`,
    from: l.from,
    to: l.to,
    value: l.amount,
    color: mark(RIBBON[l.kind] ?? 'out'),
    tip: t('flow.ribbon', {
      from: titleOf(l.from),
      to: titleOf(l.to),
      amount: fmtMoney(l.amount),
    }),
  })),
)
const mapAria = computed(() =>
  t('mf.mapAria', {
    month: monthName.value,
    n: f.value.incomes.length,
    m: f.value.accounts.length,
    k: f.value.outgo.length,
  }),
)
/** The ribbons drawn strong while a card is picked: its own, and the way back to the incomes. */
const chain = computed<Set<string> | null>(() => {
  const p = pick.value
  if (!p || !mapCards.value.some((c) => c.id === p)) return null
  const set = new Set<string>()
  const up = [p]
  const seen = new Set<string>()
  while (up.length) {
    const id = up.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    for (const l of mapLinks.value)
      if (l.to === id) {
        set.add(`${l.from}>${l.to}`)
        up.push(l.from)
      }
  }
  for (const l of mapLinks.value) if (l.from === p) set.add(`${l.from}>${l.to}`)
  return set
})
/** The phone's two-stage maps (the design's MFlow): 분배 — what comes in to the accounts it is sent to; then each account
 *  that sends on (the pay account first, as 여유와 지출) to its cards. Every card of the map is in one of them. */
const miniMaps = computed(() => {
  const x = f.value
  const cardOf = (id: string) => mapCards.value.find((c) => c.id === id)
  const item = (id: string, amount: number): MiniCard | null => {
    const c = cardOf(id)
    if (!c) return null
    return {
      key: c.id,
      name: c.name,
      amount: fmtMoney(amount),
      value: amount,
      ...(c.dashed ? { dashed: true } : {}),
      ...(c.type === 'tg' ? { amountColor: ink('warn') } : {}),
    }
  }
  const incomes = x.incomes.filter((i) => i.amount)
  const head: MiniCard = {
    key: incomes[0]?.id ?? x.pay,
    name:
      incomes.length === 1
        ? (incomes[0]!.name ?? t('flow.salary'))
        : t('mf.incomesN', { n: incomes.length }),
    amount: fmtMoney(x.totals.in),
    value: x.totals.in,
    amountColor: ink('in'),
  }
  const sent = [
    ...mapLinks.value.filter((l) => l.from === x.pay && cardById(l.to)),
    ...mapLinks.value.filter((l) => l.from.startsWith('in:') && l.to !== x.pay),
  ]
  const split = {
    key: 'split',
    label: t('mf.miniSplit'),
    head,
    color: mark('out'),
    items: [
      ...sent.map((l) => item(l.to, l.amount)),
      ...mapCards.value.filter((c) => c.type === 'tg').map((c) => item(c.id, c.amount)),
    ].filter((m): m is MiniCard => !!m),
  }
  const accs = [...x.accounts]
    .sort((a, b) => Number(b.pay) - Number(a.pay))
    .filter((a) => cardOf(a.id) && (a.pay || mapLinks.value.some((l) => l.from === a.id)))
  const rest = accs.map((a) => {
    const c = cardOf(a.id)!
    const links = mapLinks.value.filter((l) => l.from === a.id && !(a.pay && cardById(l.to)))
    const allOut = links.every((l) => outgoById(l.to))
    const warn = a.pay && a.left < 0
    return {
      key: a.id,
      label: a.pay ? t('mf.miniRest') : c.name,
      color: mark(allOut ? 'spend' : 'out'),
      head: {
        key: a.id,
        name: c.name,
        amount: fmtMoney(c.amount),
        value: c.amount,
        ...(warn ? { warn: shortName.value } : { amountColor: ink('out') }),
      } as MiniCard,
      items: links.map((l) => item(l.to, l.amount)).filter((m): m is MiniCard => !!m),
    }
  })
  // a card no ribbon reaches (an account with only its deposit cards, a second income): under 분배, so every
  // card of the map can still be picked on a phone
  const seen = new Set<string>([
    split.head.key,
    ...split.items.map((m) => m.key),
    ...rest.flatMap((r) => [r.head.key, ...r.items.map((m) => m.key)]),
  ])
  for (const c of mapCards.value)
    if (!seen.has(c.id)) {
      const m = item(c.id, c.amount)
      if (m) split.items.push(m)
    }
  return [split, ...rest]
})

// ---------- the box ----------
/** The picked card: an income (`in:`), account (`ac:`), outgo card, a target with no account (`tg:`), or a phase (`ph:`); null = the month. */
const pick = ref<string | null>(null)
watch(f, (x) => {
  const p = pick.value
  if (!p || p.startsWith('ph:') || p.startsWith('tg:')) return
  if (
    !x.accounts.some((a) => a.id === p) &&
    !x.outgo.some((o) => o.id === p) &&
    !x.incomes.some((i) => i.id === p)
  )
    pick.value = null
})
const pickedAccount = computed(() => (pick.value ? (cardById(pick.value) ?? null) : null))
const pickedOutgo = computed(() => (pick.value ? (outgoById(pick.value) ?? null) : null))
const pickedIncome = computed(() => (pick.value ? (incomeById(pick.value) ?? null) : null))
const pickedPhase = computed(() =>
  pick.value?.startsWith('ph:')
    ? (store.phases.find((p) => `ph:${p.id}` === pick.value) ?? null)
    : null,
)
const pickedUnlinked = computed(() =>
  pick.value?.startsWith('tg:') ? (targetOf(pick.value.slice(3)) ?? null) : null,
)
const boxTitle = computed(() => {
  if (pickedAccount.value) return accTitle(pickedAccount.value)
  if (pickedOutgo.value) return outgoTitle(pickedOutgo.value)
  if (pickedIncome.value) return pickedIncome.value.name ?? t('flow.salary')
  if (pickedPhase.value) return pickedPhase.value.name
  if (pickedUnlinked.value) return pickedUnlinked.value.name
  return ym.value === thisYm ? t('flow.thisMonth') : t('mf.monthBox', { month: monthName.value })
})
const select = (id: string) => {
  pick.value = id
}

// nothing picked: 할 일, 이체 일정, 구간, 이번 달에 없음
const unlinked = computed(() =>
  unlinkedTargets(store.targets, store.accounts).filter((x) => x.kind !== 'remainder'),
)
const absent = computed(() => drawnOf(flowAt(store, ym.value)).absent)
const transfersThisMonth = computed(() =>
  f.value.accounts
    .flatMap((a) => a.out.filter((l) => l.kind === 'transfer').map((l) => ({ l, from: a })))
    .sort((a, b) => ((a.l.date ?? '') < (b.l.date ?? '') ? -1 : 1)),
)
const payTargets = computed(() =>
  payCard.value.out.filter((l) => (l.kind === 'target' || l.kind === 'group') && l.amount > 0),
)
const phaseRows = computed(() =>
  [...store.phases]
    .sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0))
    .map((p) => ({
      p,
      no: numbers.value[p.id] ?? 0,
      now: p.from <= ym.value && (p.to === null || ym.value <= p.to),
    })),
)

// a phase
const phaseView = computed(() => {
  const p = pickedPhase.value
  if (!p) return null
  const start = p.from < ym.value && (p.to === null || ym.value <= p.to) ? ym.value : p.from
  const before = phaseAt(store.phases, addYm(p.from, -1))
  const amounts = store.targets
    .filter((x) => Object.hasOwn(p.amounts, x.id))
    .map((x) => ({
      id: x.id,
      name: x.name,
      now: p.amounts[x.id] ?? 0,
      was: before && before.id !== p.id ? (before.amounts[x.id] ?? null) : null,
    }))
  const m = moneyFlow(store, start)
  const hf = homeFigures(m.money)
  return { p, no: numbers.value[p.id] ?? 0, start, amounts, fig: hf }
})

// an account: its forecast (six months from the month looked at, from its last record)
const forecast = computed(() => {
  const a = pickedAccount.value
  const acc = a ? accountOf(a) : undefined
  if (!acc) return null
  const last = lastBalance(store.balances, acc.id)
  if (!last)
    return {
      last: null,
      bars: [] as { label: string; value: number; tip: string; current?: boolean }[],
    }
  const off = needsHolidays(store.settings, store.schedules)
    ? (offDays(
        store.holidaySets,
        `${addYm(last.date.slice(0, 7), -2)}-01`,
        `${addYm(ym.value, 8)}-01`,
      ) ?? new Set<string>())
    : new Set<string>()
  const from = ym.value < last.date.slice(0, 7) ? last.date.slice(0, 7) : ym.value
  const rows = projectAccount(acc, store, off, from, 6) ?? []
  return {
    last,
    bars: rows.map((r) => ({
      label: monthShort(Number(r.ym.slice(5))),
      value: Math.max(0, r.end),
      tip: `${ymLabel(r.ym)} ${fmtMoney(r.end)}`,
      current: r.ym === ym.value,
    })),
  }
})
/** what was really paid over the expected amounts from the account (spec 020 D-3): that much less stays in it */
const actualOut = computed(() =>
  pickedAccount.value?.accountId
    ? (flowAt(store, ym.value).actualDiff[pickedAccount.value.accountId] ?? 0)
    : 0,
)
/** who sends what leaves an account: its 나가는 만큼 target, else the pay account (the left over) */
const carrierOf = (accountId: string | null) => {
  const id = accountId ? f.value.plan.carriers.get(accountId) : undefined
  return id ? (targetOf(id)?.name ?? '') : ''
}
const neededName = (l: { kind: string; outgo?: string; transferId?: string; name?: string }) =>
  l.kind === 'outgo'
    ? l.outgo
      ? titleOf(l.outgo)
      : l.name || t('mf.need.other')
    : l.kind === 'transfer'
      ? (transferOf(l.transferId)?.name ?? '—')
      : l.kind === 'transferIn'
        ? t('mf.need.in', { name: transferOf(l.transferId)?.name ?? '—' })
        : t(`mf.need.${l.kind as 'fx' | 'round' | 'adjust'}`)
const itemName = (type: string, id: string) =>
  (type === 'subscription'
    ? store.subscriptions.find((x) => x.id === id)?.name
    : type === 'living'
      ? store.livingItems.find((x) => x.id === id)?.name
      : type === 'spending'
        ? store.spendings.find((x) => x.id === id)?.name
        : cardName(id)) ?? '—'

// ---------- dialogs (undefined = closed, null = a new one) ----------
const targetEdit = ref<{ initial: AllocationTarget | null; accountId?: string | null } | null>(null)
const phaseEdit = ref<{
  initial: Phase | null
  draft?: { from: string; amounts: Record<string, number> }
} | null>(null)
const splitOpen = ref(false)
const adjusting = ref<AllocationTarget | null>(null)
const calc = ref<{ kind: AllocationKind | 'leftover'; name: string; amount: number } | null>(null)
const payOpen = ref(false)
const accEdit = ref<Account | null | undefined>(undefined)
const accView = ref<string | null>(null)
const cardEdit = ref<CardRow | null | undefined>(undefined)
const xferEdit = ref<{ initial: AccountTransfer | null; fromId?: string } | null>(null)
const sendFrom = ref<string | null>(null)
const outgoEdit = ref<{
  initial: OutgoCard | null
  source?: { accountId?: string; income?: string }
} | null>(null)
const changing = ref<{ kind: 'target' | 'transfer'; id: string } | null>(null)
const pickFor = ref<string | null>(null)
const linkOpen = ref(false)
const cardPay = ref<string | null>(null)
const editTarget = (id: string | undefined) => {
  const x = targetOf(id)
  if (x) targetEdit.value = { initial: x }
}
const editTransfer = (id: string | undefined) => {
  const x = transferOf(id)
  if (x) xferEdit.value = { initial: x }
}
const editOutgo = (id: string | undefined) => {
  const c = store.outgoCards.find((x) => x.id === id)
  if (c) outgoEdit.value = { initial: c }
}
const sourceOfAccount = (a: MfAccount) =>
  a.accountId ? { accountId: a.accountId } : { income: 'salary' }
function newAccount() {
  pickFor.value = null
  linkOpen.value = false
  accEdit.value = null
}
function viewCalc(tg: AllocationTarget | undefined, amount: number) {
  if (tg) calc.value = { kind: tg.kind, name: tg.name, amount }
}
const remainderTarget = computed(() => store.targets.find((x) => x.kind === 'remainder') ?? null)

// ---------- 분배 고치기 (spec 022 R-4): one dialog with 이 달만 / 이 구간 / 새 구간 ----------
const editOpen = ref<{ targetId: string | null } | null>(null)
function newPhaseFrom(draft: { from: string; amounts: Record<string, number> }) {
  editOpen.value = null
  phaseEdit.value = { initial: null, draft }
}
function editTargetFrom(id: string) {
  editOpen.value = null
  editTarget(id)
}

// ---------- the 구간 toolbar: a phase picked goes to it (its first month, unless the month shown is in it) ----------
const NO_PHASE = '-'
const phaseOptions = computed(() => [
  ...(phase.value ? [] : [[NO_PHASE, t('shell.outOfPhase')] as const]),
  ...phaseRows.value.map(
    (r) =>
      [
        r.p.id,
        `${t('payroll.phaseNo', { n: r.no })} ${r.p.name} · ${ymLabel(r.p.from)} ~ ${r.p.to ? ymLabel(r.p.to) : t('flow.ongoing')}`,
      ] as const,
  ),
])
const phaseModel = computed({
  get: () => phase.value?.id ?? NO_PHASE,
  set: (id: string) => {
    const p = store.phases.find((x) => x.id === id)
    if (!p) return
    if (!(p.from <= ym.value && (p.to === null || ym.value <= p.to))) ym.value = p.from
    pick.value = `ph:${p.id}`
  },
})
const phaseNote = computed(() =>
  phase.value ? t('mf.phaseNote', { amount: fmtMoney(fig.value.send) }) : t('mf.phaseNone'),
)

// ---------- the three numbers (kept from the screen before: the design has none here) ----------
// the tiles' trend (2026-12-06): 흐름 is the plan, so two months back and three ahead (a phase change shows)
const flowSeries = computed(() =>
  monthsAround(ym.value, 2).map((m) => ({ ym: m, f: homeFigures(moneyFlow(store, m).money) })),
)
const flowTrend = (k: 'in' | 'send' | 'rest') =>
  trendOf(
    flowSeries.value.map(({ ym: m, f: x }) => ({ ym: m, v: x[k] })),
    thisYm,
    `(${t('mf.expected')})`,
  )
const tiles = computed(() => [
  {
    k: 'in',
    tone: 'in' as Tone,
    label: t('flow.kIn', { n: f.value.incomes.length }),
    value: fmtMoney(f.value.totals.in),
    sub: t('mf.kInLine', { n: f.value.incomes.filter((i) => i.received !== null).length }),
  },
  {
    k: 'send',
    tone: 'out' as Tone,
    label: t('flow.kOut', { n: sentCount.value }),
    value: fmtMoney(fig.value.send),
    sub: t('mf.kSendLine', {
      date: `${Number(f.value.transferDate.slice(5, 7))}/${Number(f.value.transferDate.slice(8, 10))}`,
    }),
  },
  {
    k: 'rest',
    tone: 'rest' as Tone,
    label: t('flow.kRest'),
    value: fmtMoney(fig.value.rest),
    sub: {
      text: t('flow.kLeft', { amount: fmtMoney(fig.value.left) }),
      tip: [
        t('flow.kLeft', { amount: fmtMoney(fig.value.left) }),
        t('flow.kSpend', { amount: fig.value.out ? `−${fmtMoney(fig.value.out)}` : fmtMoney(0) }),
      ].join('\n'),
    },
    warn: fig.value.rest < 0 ? shortName.value : undefined,
  },
])

// ---------- the box's head (the design's "고른 카드 내역"): kind, name, amount, a line, 고치기; its foot line ----------
const boxHead = computed(() => {
  const a = pickedAccount.value
  if (a) {
    const short = a.pay && a.left < 0
    return {
      kind: accKind(a),
      amount: fmtMoney(a.pay ? a.left : a.inSum),
      color: short ? ink('warn') : a.pay ? ink('rest') : ink('out'),
      sub: a.pay ? t('mf.paySub') : t('mf.accSub', { n: a.in.length }),
    }
  }
  const o = pickedOutgo.value
  if (o)
    return {
      kind: `${t('mf.ck.out')} · ${t(`mf.okind.${o.kind}`)}`,
      amount: fmtMoney(o.amount),
      color: ink('spend'),
      sub: dateLabel(o.date, f.value.period),
    }
  const i = pickedIncome.value
  if (i)
    return {
      kind: t('mf.ck.in'),
      amount: fmtMoney(i.amount),
      color: ink('in'),
      sub: [
        i.extra ? t('flow.extra') : i.received !== null ? t('mf.received') : t('mf.expected'),
        dateLabel(i.date, f.value.period),
      ].join(' · '),
    }
  return null
})
/**
 * What 고치기 opens for the picked card: a target's amount (the scope dialog), an outgo card, a card, the income page. An
 * account card (spec 023 R-9) opens the amount of a target that sends to it; one that only gets the left over opens the
 * 여유 전부 target; one that gets nothing opens the account itself — never a target that does not send to it.
 */
const boxEdit = computed<(() => void) | null>(() => {
  const a = pickedAccount.value
  if (a) {
    const sends = a.in
      .filter((l) => (l.kind === 'target' || l.kind === 'group') && targetOf(l.targetId))
      .map((l) => targetOf(l.targetId)!)
    const amountOf = sends.find((x) => adjustable(x.kind))
    if (amountOf)
      return () => {
        editOpen.value = { targetId: amountOf.id }
      }
    if (sends[0]) return () => editTarget(sends[0]!.id)
    const rt = remainderTarget.value
    if (rt && (rt.accountId === a.accountId || a.in.some((l) => l.kind === 'rest')))
      return () => editTarget(rt.id)
    const acc = accountOf(a)
    return acc
      ? () => {
          accEdit.value = acc
        }
      : null
  }
  const o = pickedOutgo.value
  if (o?.kind === 'user') return () => editOutgo(o.outgoId)
  if (o?.kind === 'bill' && store.cards.find((c) => c.id === o.cardId))
    return () => {
      cardEdit.value = store.cards.find((c) => c.id === o.cardId)!
    }
  if (pickedIncome.value)
    return () => {
      void router.push('/income')
    }
  return null
})
const boxFoot = computed(() => {
  const a = pickedAccount.value
  if (a?.pay)
    return {
      warn: a.left < 0,
      items: [
        {
          k: t('mf.footRest'),
          v: a.left < 0 ? `${fmtMoney(a.left)} ${shortName.value}` : fmtMoney(a.left),
          color: a.left < 0 ? ink('warn') : ink('rest'),
          strong: true,
        },
      ],
    }
  if (a) {
    const end = forecast.value?.bars.find((b) => b.current)
    return {
      warn: false,
      items: [
        end
          ? { k: t('mf.footEnd', { month: monthName.value }), v: fmtMoney(end.value) }
          : { k: t('flow.leftHere'), v: fmtMoney(a.left) },
      ],
    }
  }
  if (pickedOutgo.value)
    return {
      warn: false,
      items: [
        { k: t('mf.footOut', { month: monthName.value }), v: fmtMoney(pickedOutgo.value.amount) },
      ],
    }
  if (pickedIncome.value)
    return {
      warn: fig.value.left < 0,
      items: [
        {
          k: t('mf.footLeft'),
          v: fmtMoney(fig.value.left),
          color: fig.value.left < 0 ? ink('warn') : undefined,
          strong: true,
        },
      ],
    }
  return null
})

// ---------- CSV (spec 022 R-7): the month's cards, then the links between them ----------
function exportCsv() {
  const H = (k: string) => t(`mf.csv.${k}` as never)
  const x = f.value
  const out: CsvCell[][] = [
    [H('section'), H('kind'), H('name'), H('from'), H('to'), H('date'), H('amount')],
  ]
  for (const c of mapCards.value)
    out.push([H('card'), c.kind, c.name, '', '', c.sub, wonCell(c.amount)])
  for (const l of mapLinks.value)
    out.push([
      H('link'),
      t(`mf.csv.lk.${l.kind}` as never),
      '',
      titleOf(l.from) || l.from,
      titleOf(l.to) || l.to,
      '',
      wonCell(l.amount),
    ])
  out.push([
    H('total'),
    t('flow.kRest'),
    payName.value,
    '',
    '',
    x.transferDate,
    wonCell(fig.value.rest),
  ])
  downloadCsv(`allot-flow-${ym.value}.csv`, out)
}
</script>

<template>
  <main
    class="flow mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="flow"
  >
    <PageHead
      :title="t('flow.title')"
      :desc="t('mf.headDesc')"
      :csv="{ label: t('mf.csvLabel', { month: monthName }), testid: 'flow-csv' }"
      :add="{ label: t('mf.editSplit'), icon: 'pencil', testid: 'flow-edit' }"
      @csv="exportCsv"
      @add="editOpen = { targetId: null }"
    >
      <template #month
        ><MonthPicker
          v-model="ym"
          :now="thisYm"
          :band="band"
          :group="t('flow.month')"
      /></template>
    </PageHead>
    <!-- the 구간 toolbar (the design's), with what the head had before: the phase pill, the period, + 통장, + 보내기 -->
    <PageSub data-testid="flow-tool">
      <span
        id="flow-seg-l"
        class="text-12 text-ink-3"
        >{{ t('mf.seg') }}</span
      >
      <Dropdown
        v-if="phaseRows.length"
        v-model="phaseModel"
        :options="phaseOptions"
        :title="t('mf.seg')"
        labelledby="flow-seg-l"
        :off="[NO_PHASE]"
        data-testid="flow-seg"
      />
      <Pill
        tone="none"
        :tip="[phaseText, period, phase ? t('mf.phaseTip') : ''].filter(Boolean).join('\n')"
        data-testid="flow-phase"
        >{{ phaseText }}</Pill
      >
      <Pill
        v-if="payTry !== null"
        tone="warn"
        data-testid="pay-temp"
        >{{ t('payroll.payTemp') }}</Pill
      >
      <span class="text-12 text-ink-3 tabular-nums"
        >{{ phaseNote
        }}<template v-if="period">
          · <span data-testid="flow-period">{{ period }}</span></template
        ></span
      >
      <template #actions>
        <Button
          sm
          icon="plus"
          data-testid="add-phase-head"
          @click="phaseEdit = { initial: null }"
          >{{ t('flow.addPhase') }}</Button
        >
        <Button
          sm
          icon="plus"
          data-testid="add-account"
          @click="accEdit = null"
          >{{ t('flow.addAccountLabel') }}</Button
        >
        <Button
          sm
          icon="plus"
          data-testid="add-send"
          @click="sendFrom = 'pay'"
          >{{ t('flow.addSend') }}</Button
        >
      </template>
    </PageSub>
    <section
      class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5"
      data-testid="flow-summary"
      :aria-label="t('mf.summaryLabel', { month: monthName })"
    >
      <StatTile
        v-for="k in tiles"
        :key="k.k"
        :data-kpi="k.k"
        :tone="k.tone"
        :label="k.label"
        :value="k.value"
        :sub="k.sub"
        :warn="k.warn"
        :trend="flowTrend(k.k as 'in' | 'send' | 'rest')"
      />
    </section>

    <div
      class="flex flex-wrap items-start gap-5 max-[760px]:gap-4 [&:has(>_.fpanel)]:grid [&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)] [&:has(>_.paside)]:grid [&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)]"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="flow-map"
          :aria-label="t('mf.mapTitle')"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <div
              class="flex flex-wrap gap-x-4 gap-y-1 text-13 text-ink-2"
              aria-hidden="true"
            >
              <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
                ><i
                  :class="mark('in')"
                  class="h-2.5 w-2.5 flex-none rounded-[3px]"
                />{{ t('mf.legend.in') }}</span
              >
              <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
                ><i
                  :class="mark('out')"
                  class="h-2.5 w-2.5 flex-none rounded-[3px]"
                />{{ t('mf.legend.send') }}</span
              >
              <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
                ><i
                  :class="mark('spend')"
                  class="h-2.5 w-2.5 flex-none rounded-[3px]"
                />{{ t('mf.legend.out') }}</span
              >
              <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
                ><i
                  class="box-border h-2.5 w-2.5 flex-none rounded-[3px] border-[1.5px] border-dashed border-ink-3 border-warn! bg-transparent"
                />{{ t('mf.legend.short') }}</span
              >
            </div>
            <HelpButton :text="t('mf.mapDesc')" />
          </div>
          <div
            v-if="!phone"
            ref="mapEl"
          >
            <FlowRibbons
              pick
              :nodes="ribbonNodes"
              :links="ribbonLinks"
              :cols="mapCols"
              :scale="ribbonScale"
              :width="layout.width"
              :height="layout.height"
              :label="mapAria"
              :selected="pick"
              :hi="chain"
              @pick="select"
            />
          </div>
          <div
            v-else
            class="flex flex-col gap-2.5"
            data-testid="flow-mini"
          >
            <FlowMini
              v-for="m in miniMaps"
              :key="m.key"
              :head="m.head"
              :items="m.items"
              :color="m.color"
              :label="m.label"
              :selected="pick"
              @pick="select"
            />
          </div>
          <RatioBar
            v-if="bar.length"
            :parts="bar"
            :label="barLabel"
            data-testid="flow-bar"
          />
          <div class="flex flex-wrap items-center justify-end gap-2! gap-2.5">
            <Button
              sm
              icon="plus"
              data-testid="add-target"
              @click="targetEdit = { initial: null }"
              >{{ t('flow.acc.addTarget') }}</Button
            >
          </div>
        </section>
        <FlowSetup
          :ym="ym"
          @edit-account="(a) => (accEdit = a)"
          @view-account="(id) => (accView = id)"
          @edit-card="(c) => (cardEdit = c)"
          @add-transfer="xferEdit = { initial: null }"
          @link="linkOpen = true"
        />
      </div>

      <!-- the info box (the design's 고른 카드 내역): shows only (a bottom sheet on a phone when a card is picked) -->
      <div
        data-testid="sheetbg"
        v-if="phone && pick"
        class="hidden max-[760px]:fixed max-[760px]:inset-0 max-[760px]:z-65 max-[760px]:block max-[760px]:bg-scrim"
        aria-hidden="true"
        @click="pick = null"
      />
      <InfoPanel
        class="[flex:1_1_280px]!"
        :title="boxTitle"
        :label="t('mf.boxLabel')"
        :kind="boxHead?.kind"
        :amount="boxHead?.amount"
        :amount-color="boxHead?.color"
        :sub="boxHead?.sub"
        :class="[
          'fbox',
          {
            'sheet max-[760px]:fixed max-[760px]:right-0 max-[760px]:bottom-0 max-[760px]:left-0 max-[760px]:z-66 max-[760px]:max-h-[85vh] max-[760px]:overflow-y-auto max-[760px]:rounded-[12px_12px_0_0] max-[760px]:border max-[760px]:border-line-2 max-[760px]:shadow-[0_16px_40px_var(--sh-18)] max-[760px]:[border-bottom:0]':
              phone && !!pick,
          },
        ]"
        data-testid="flow-box"
        :data-sheet="phone && !!pick ? '' : undefined"
        :data-pick="pick ?? ''"
      >
        <template
          v-if="pick"
          #actions
        >
          <div class="flex flex-none flex-wrap items-center justify-end gap-2">
            <Button
              v-if="boxEdit"
              sm
              kind="pri"
              icon="pencil"
              data-testid="box-edit"
              @click="boxEdit()"
              >{{ t('flow.edit') }}</Button
            >
            <IconButton
              v-if="phone"
              icon="x"
              :label="t('common.close')"
              @click="pick = null"
            />
            <Button
              v-else
              sm
              kind="ghost"
              icon="chev-l"
              data-testid="box-month"
              @click="pick = null"
              >{{ t('mf.backToMonth') }}</Button
            >
          </div>
        </template>

        <!-- ===== the month ===== -->
        <template v-if="!pick">
          <PanelSection :title="t('flow.todo')">
            <span
              v-if="!unlinked.length && fig.rest >= 0"
              class="text-12 text-ink-3"
              >{{ t('flow.noTodo') }}</span
            >
            <TodoBox
              v-for="x in unlinked"
              :key="x.id"
              data-testid="todo-unlinked"
              :title="x.name"
              :reason="t('flow.unlinkedText')"
            >
              <Button
                sm
                @click="pickFor = x.id"
                >{{ t('flow.pickAccount') }}</Button
              >
            </TodoBox>
            <TodoBox
              v-if="fig.rest < 0"
              data-testid="todo-short"
              :title="t('flow.shortTitle')"
              :reason="
                t(fig.left < 0 ? 'flow.shortTargets' : 'flow.shortText', {
                  amount: fmtMoney(-fig.rest),
                })
              "
            >
              <Button
                sm
                @click="select(f.pay)"
                >{{ t('flow.see') }}</Button
              >
            </TodoBox>
          </PanelSection>
          <PanelSection :title="t('flow.schedule')">
            <PanelRow
              plain
              :name="t('flow.schedPay', { from: payName, n: payTargets.length })"
              :sub="fmtDate(f.transferDate)"
              :dot="mark('out')"
              :amount="fmtMoney(payTargets.reduce((a, l) => a + l.amount, 0))"
            />
            <div
              v-for="x in transfersThisMonth"
              :key="x.l.key"
              class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
              data-testid="sched-transfer"
            >
              <PanelRow
                plain
                :name="transferOf(x.l.transferId)?.name ?? '—'"
                :sub="`${accTitle(x.from)} → ${titleOf(x.l.peer)} · ${dateLabel(x.l.date, f.period)}`"
                :dot="mark('out')"
                :amount="fmtMoney(x.l.amount)"
              />
              <IconButton
                icon="pencil"
                sm
                :label="t('flow.editOf', { name: transferOf(x.l.transferId)?.name ?? '' })"
                @click="editTransfer(x.l.transferId)"
              />
            </div>
            <span
              v-if="!transfersThisMonth.length"
              class="text-12 text-ink-3"
              >{{ t('flow.schedNone') }}</span
            >
          </PanelSection>
          <PanelSection :title="t('flow.phases')">
            <template #right
              ><Button
                sm
                icon="plus"
                data-testid="add-phase"
                @click="phaseEdit = { initial: null }"
                >{{ t('flow.addPhase') }}</Button
              ></template
            >
            <span
              v-if="!phaseRows.length"
              class="text-12 text-ink-3"
              >{{ t('flow.noPhase') }}</span
            >
            <div
              v-for="r in phaseRows"
              :key="r.p.id"
              class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
              data-testid="phase-row"
              :data-phase="r.p.name"
            >
              <PanelRow
                plain
                :name="`${t('payroll.phaseNo', { n: r.no })} ${r.p.name}${r.now ? ` · ${t('flow.now')}` : ''}`"
                :sub="
                  [
                    `${ymLabel(r.p.from)} ~ ${r.p.to ? ymLabel(r.p.to) : t('flow.ongoing')}`,
                    r.p.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                "
                :dot="r.now ? 'bg-brand' : 'bg-neutral'"
                amount=""
              />
              <IconButton
                icon="chev-r"
                sm
                :label="t('flow.see')"
                @click="select(`ph:${r.p.id}`)"
              />
              <IconButton
                icon="pencil"
                sm
                :label="t('payroll.editPhaseOf', { name: r.p.name })"
                @click="phaseEdit = { initial: r.p }"
              />
            </div>
          </PanelSection>
          <PanelSection
            v-if="absent.length"
            :title="t('flow.absent.title', { n: absent.length })"
            :help="t('flow.absent.hint')"
            data-testid="absent"
          >
            <div
              v-for="n in absent"
              :key="n.id"
              class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
              data-testid="absent-row"
              :data-name="n.name"
            >
              <PanelRow
                plain
                :name="n.name ?? ''"
                :sub="n.targetKind ? labelOf(n.targetKind) : ''"
                dot="bg-neutral"
                :amount="fmtMoney(0)"
              />
              <IconButton
                icon="pencil"
                sm
                :label="t('flow.absent.edit', { name: n.name ?? '' })"
                @click="editTarget(n.targetId)"
              />
            </div>
          </PanelSection>
        </template>

        <!-- ===== a phase ===== -->
        <template v-else-if="phaseView">
          <PanelSection :title="t('flow.phaseFrom', { ym: ymLabel(phaseView.p.from) })">
            <template #right
              ><span class="text-12 text-ink-3 tabular-nums"
                >{{ t('payroll.phaseNo', { n: phaseView.no }) }} · {{ ymLabel(phaseView.p.from) }} ~
                {{ phaseView.p.to ? ymLabel(phaseView.p.to) : t('flow.ongoing') }}</span
              ></template
            >
            <div>
              <PanelRow
                v-for="a in phaseView.amounts"
                :key="a.id"
                plain
                :name="a.name"
                :sub="
                  a.was !== null && a.was !== a.now ? t('mf.was', { amount: fmtMoney(a.was) }) : ''
                "
                dot="bg-neutral"
                :amount="fmtMoney(a.now)"
              />
            </div>
            <span
              v-if="!phaseView.amounts.length"
              class="text-12 text-ink-3"
              >{{ t('mf.phaseNoAmounts') }}</span
            >
          </PanelSection>
          <PanelSection :title="t('flow.phaseRest', { ym: ymLabel(phaseView.start) })">
            <b
              :class="phaseView.fig.rest < 0 ? 'text-warn-ink' : 'text-rest-ink'"
              data-testid="big"
              class="tabular-nums"
              >{{ fmtMoney(phaseView.fig.rest) }}</b
            >
            <span class="text-12 text-ink-3 tabular-nums"
              >{{ t('flow.kLeft', { amount: fmtMoney(phaseView.fig.left) }) }} ·
              {{ t('flow.kSpend', { amount: fmtMoney(-phaseView.fig.out) }) }}</span
            >
            <span
              v-if="phaseView.p.note"
              class="text-12 text-ink-3"
              >{{ phaseView.p.note }}</span
            >
          </PanelSection>
          <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
            <Button
              sm
              icon="pencil"
              @click="phaseEdit = { initial: phaseView.p }"
              >{{ t('flow.edit') }}</Button
            >
            <Button
              sm
              @click="ym = phaseView.start"
              >{{ t('flow.phaseGo', { ym: ymLabel(phaseView.start) }) }}</Button
            >
            <Button
              sm
              icon="plus"
              @click="phaseEdit = { initial: null }"
              >{{ t('flow.addPhase') }}</Button
            >
          </div>
        </template>

        <!-- ===== an income ===== -->
        <template v-else-if="pickedIncome">
          <PanelSection
            :title="t('flow.inc.used')"
            data-testid="income-box"
          >
            <template #right
              ><OpenLink
                to="/income"
                :name="t('shell.pages.income')"
            /></template>
            <b
              data-testid="big"
              class="text-income-ink tabular-nums"
              >{{ fmtMoney(pickedIncome.amount) }}</b
            >
            <PanelRow
              plain
              :name="t('flow.inc.received')"
              :sub="
                pickedIncome.extra
                  ? t('flow.extra')
                  : pickedIncome.received !== null
                    ? t('mf.incGot', { amount: fmtMoney(pickedIncome.expected ?? 0) })
                    : t('mf.incWait')
              "
              :dot="mark('in')"
              :amount="pickedIncome.received !== null ? fmtMoney(pickedIncome.received) : '—'"
            />
            <PanelRow
              plain
              :name="t('flow.inc.account')"
              :sub="dateLabel(pickedIncome.date, f.period)"
              dot="bg-neutral"
              :amount="titleOf(pickedIncome.to)"
            />
            <Note>{{
              pickedIncome.to === f.pay
                ? t('flow.inc.pooled', { pay: payName })
                : t('mf.poolNote', { name: titleOf(pickedIncome.to), pay: payName })
            }}</Note>
          </PanelSection>
          <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
            <Button
              sm
              icon="plus"
              data-testid="add-outgo"
              @click="
                outgoEdit = {
                  initial: null,
                  source: {
                    income: pickedIncome.key.startsWith('x:') ? 'salary' : pickedIncome.key,
                  },
                }
              "
              >{{ t('flow.ocEd.add') }}</Button
            >
            <Button
              sm
              icon="swap"
              @click="select(pickedIncome.to)"
              >{{ t('mf.seeOf', { name: titleOf(pickedIncome.to) }) }}</Button
            >
          </div>
        </template>

        <!-- ===== a target with no account ===== -->
        <template v-else-if="pickedUnlinked">
          <PanelSection :title="t('flow.unlinkedText')">
            <span class="text-12 text-ink-3">{{ t('flow.link.noneOff') }}</span>
          </PanelSection>
          <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
            <Button
              sm
              kind="pri"
              @click="pickFor = pickedUnlinked.id"
              >{{ t('flow.pickAccount') }}</Button
            >
            <Button
              sm
              icon="pencil"
              @click="editTarget(pickedUnlinked.id)"
              >{{ t('flow.edit') }}</Button
            >
          </div>
        </template>

        <!-- ===== an account ===== -->
        <template v-else-if="pickedAccount">
          <PanelSection
            :title="t('flow.received')"
            data-testid="acc-in"
          >
            <template #right
              ><span class="text-12 text-ink-3">{{
                t(`mf.kind.${pickedAccount.kind}`)
              }}</span></template
            >
            <b
              data-testid="big"
              class="text-income-ink tabular-nums"
              >{{ fmtMoney(pickedAccount.inSum) }}</b
            >
            <div
              v-for="l in pickedAccount.in"
              :key="l.key"
              class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
              data-testid="in-line"
              :data-kind="l.kind"
            >
              <PanelRow
                plain
                :name="lineName(l, 'in')"
                :sub="lineSub(l, 'in')"
                :dot="
                  mark(
                    l.kind === 'income' || l.kind === 'pool'
                      ? 'in'
                      : l.kind === 'rest'
                        ? 'rest'
                        : 'out',
                  )
                "
                :amount="fmtMoney(l.amount)"
              />
              <!-- a target's line, and the 여유 전부 target's (rest): its pencil opens the target (spec 019 S-32) -->
              <template
                v-if="
                  (l.kind === 'target' || l.kind === 'group' || l.kind === 'rest') &&
                  targetOf(l.targetId)
                "
              >
                <IconButton
                  icon="pencil"
                  sm
                  :label="t('flow.editOf', { name: targetOf(l.targetId)!.name })"
                  @click="editTarget(l.targetId)"
                />
              </template>
              <IconButton
                v-else-if="l.kind === 'transfer'"
                icon="pencil"
                sm
                :label="t('flow.editOf', { name: transferOf(l.transferId)?.name ?? '' })"
                @click="editTransfer(l.transferId)"
              />
              <IconButton
                v-else-if="l.peer && !l.peer.startsWith('in:') && l.peer !== pickedAccount.id"
                icon="chev-r"
                sm
                :label="t('flow.see')"
                @click="select(l.peer)"
              />
              <IconButton
                v-else-if="l.peer?.startsWith('in:')"
                icon="chev-r"
                sm
                :label="t('flow.see')"
                @click="select(l.peer)"
              />
            </div>
            <!-- what can be done to each target that sends here -->
            <template
              v-for="l in pickedAccount.in.filter(
                (x) => (x.kind === 'target' || x.kind === 'group') && targetOf(x.targetId),
              )"
              :key="`act-${l.key}`"
            >
              <div
                class="flex flex-wrap items-center gap-2"
                :data-target="l.targetId"
              >
                <span class="[flex:1_1_100%] text-12 text-ink-3">{{
                  targetOf(l.targetId)!.name
                }}</span>
                <Button
                  v-if="adjustable(targetOf(l.targetId)!.kind)"
                  sm
                  @click="adjusting = targetOf(l.targetId)!"
                  >{{ t('flow.adjust') }}</Button
                >
                <Button
                  v-if="['saving', 'invest'].includes(targetOf(l.targetId)!.kind)"
                  sm
                  @click="viewCalc(targetOf(l.targetId), l.amount)"
                  >{{ t('flow.calc') }}</Button
                >
                <Button
                  v-if="
                    sendKind(targetOf(l.targetId)!) && modeOf(targetOf(l.targetId)!) === 'amount'
                  "
                  sm
                  icon="swap"
                  data-testid="change-from"
                  @click="changing = { kind: 'target', id: l.targetId! }"
                  >{{ t('flow.change.btn') }}</Button
                >
                <OpenLink
                  v-if="KIND_PATH[targetOf(l.targetId)!.kind]"
                  :to="KIND_PATH[targetOf(l.targetId)!.kind]!"
                  :name="labelOf(targetOf(l.targetId)!.kind)"
                />
              </div>
            </template>
            <span
              v-if="!pickedAccount.in.length"
              class="text-12 text-ink-3"
              data-testid="own-hint"
              >{{ t('flow.acc.own') }}</span
            >
          </PanelSection>

          <PanelSection
            :title="t('flow.outgoing')"
            data-testid="acc-out"
          >
            <template #right
              ><b class="tabular-nums">{{ fmtMoney(pickedAccount.outSum) }}</b></template
            >
            <div
              v-for="l in pickedAccount.out"
              :key="l.key"
              class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
              data-testid="out-line"
              :data-kind="l.kind"
            >
              <PanelRow
                plain
                :name="lineName(l, 'out')"
                :sub="lineSub(l, 'out')"
                :dot="mark(l.kind === 'outgo' ? 'spend' : l.kind === 'pool' ? 'in' : 'out')"
                :amount="fmtMoney(l.amount)"
              />
              <template v-if="l.kind === 'transfer'">
                <IconButton
                  icon="pencil"
                  sm
                  :label="t('flow.editOf', { name: transferOf(l.transferId)?.name ?? '' })"
                  @click="editTransfer(l.transferId)"
                />
                <IconButton
                  icon="swap"
                  sm
                  :label="t('flow.change.title', { name: transferOf(l.transferId)?.name ?? '' })"
                  @click="changing = { kind: 'transfer', id: l.transferId! }"
                />
              </template>
              <IconButton
                v-else-if="(l.kind === 'target' || l.kind === 'group') && l.kept"
                icon="pencil"
                sm
                :label="t('flow.editOf', { name: targetOf(l.targetId)?.name ?? '' })"
                @click="editTarget(l.targetId)"
              />
              <IconButton
                v-else-if="l.peer"
                icon="chev-r"
                sm
                :label="t('flow.see')"
                @click="select(l.peer)"
              />
            </div>
            <span
              v-if="!pickedAccount.out.length"
              class="text-12 text-ink-3"
              >{{ t('flow.none') }}</span
            >
          </PanelSection>

          <PanelSection
            :title="pickedAccount.pay ? t('flow.kRest') : t('flow.leftHere')"
            data-testid="acc-left"
          >
            <b
              :class="pickedAccount.left < 0 ? 'text-warn-ink' : 'text-rest-ink'"
              class="tabular-nums"
              data-testid="left-here"
              >{{ fmtMoney(pickedAccount.left) }}</b
            >
            <span
              v-if="pickedAccount.pay"
              class="text-12 text-ink-3"
              >{{
                f.rest.to ? t('mf.restTo', { name: titleOf(f.rest.to) }) : t('payroll.leftoverNote')
              }}</span
            >
            <span
              v-if="pickedAccount.in.some((l) => l.apart)"
              class="text-12 text-ink-3"
              >{{ t('mf.apartNote') }}</span
            >
            <span
              v-if="actualOut"
              class="text-12 text-ink-3 tabular-nums"
              data-testid="left-actual"
              >{{
                t(actualOut > 0 ? 'flow.leftActualMore' : 'flow.leftActualLess', {
                  amount: fmtMoney(Math.abs(actualOut)),
                })
              }}</span
            >
          </PanelSection>

          <!-- R-4: 나가는 만큼, line by line -->
          <PanelSection
            v-if="pickedAccount.needed"
            :title="
              t('mf.neededTitle', { name: targetOf(pickedAccount.needed.targetId)?.name ?? '' })
            "
            data-testid="needed"
          >
            <template #right
              ><b class="tabular-nums">{{ fmtMoney(pickedAccount.needed.total) }}</b></template
            >
            <div>
              <PanelRow
                v-for="l in pickedAccount.needed.lines"
                :key="l.key"
                plain
                data-testid="needed-line"
                :data-kind="l.kind"
                :name="neededName(l)"
                :sub="
                  l.kind === 'outgo' ? (l.outgo ? t('mf.need.share') : t('mf.need.noCharge')) : ''
                "
                :dot="mark(l.kind === 'fx' || l.kind === 'round' ? 'out' : 'spend')"
                :amount="fmtMoney(l.amount)"
              />
            </div>
            <span class="text-12 text-ink-3">{{ t('flow.modeHint.outgo') }}</span>
          </PanelSection>

          <PanelSection
            v-if="pickedAccount.deposits.length"
            :title="t('mf.deposits')"
          >
            <div
              v-for="id in pickedAccount.deposits"
              :key="id"
              class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
            >
              <PanelRow
                plain
                :name="store.outgoCards.find((c) => c.id === id)?.name ?? ''"
                :sub="t('flow.oc.kind.deposit')"
                dot="bg-neutral"
                amount=""
              />
              <IconButton
                icon="pencil"
                sm
                :label="
                  t('flow.oc.edit', { name: store.outgoCards.find((c) => c.id === id)?.name ?? '' })
                "
                @click="editOutgo(id)"
              />
            </div>
          </PanelSection>

          <PanelSection
            v-if="forecast"
            :title="t('flow.forecast')"
          >
            <template
              v-if="forecast.last"
              #right
              ><span class="text-12 text-ink-3 tabular-nums">{{
                t('flow.forecastLast', {
                  date: fmtDate(forecast.last.date),
                  amount: fmtMoney(forecast.last.amount),
                })
              }}</span></template
            >
            <span
              v-if="!forecast.bars.length"
              class="text-12 text-ink-3"
              >{{ t('flow.forecastNone') }}</span
            >
            <MiniBars
              v-else
              :bars="forecast.bars"
              :label="forecast.bars.map((b) => b.tip).join(', ')"
            />
          </PanelSection>

          <div
            class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5"
            data-testid="acc-actions"
          >
            <template v-if="pickedAccount.pay">
              <Button
                sm
                kind="pri"
                data-testid="edit-pay"
                @click="payOpen = true"
                >{{ t('flow.tryPay') }}</Button
              >
              <Button
                sm
                @click="
                  calc = {
                    kind: 'leftover',
                    name: t('payroll.leftoverName'),
                    amount: f.rest.amount,
                  }
                "
                >{{ t('flow.calc') }}</Button
              >
              <Button
                sm
                @click="splitOpen = true"
                >{{ t('flow.split') }}</Button
              >
            </template>
            <Button
              v-if="accountOf(pickedAccount)"
              sm
              icon="pencil"
              @click="accEdit = accountOf(pickedAccount)!"
              >{{ t('payroll.editAccount') }}</Button
            >
            <Button
              v-if="pickedAccount.accountId"
              sm
              icon="doc"
              @click="accView = pickedAccount.accountId"
              >{{ t('flow.openAccount') }}</Button
            >
            <Button
              v-if="!pickedAccount.pay && pickedAccount.accountId"
              sm
              icon="plus"
              data-testid="add-target-to"
              @click="targetEdit = { initial: null, accountId: pickedAccount.accountId }"
              >{{ t('flow.acc.addTargetLabel', { name: accTitle(pickedAccount) }) }}</Button
            >
            <Button
              sm
              icon="plus"
              data-testid="add-outgo"
              @click="outgoEdit = { initial: null, source: sourceOfAccount(pickedAccount) }"
              >{{ t('flow.acc.addOutgoLabel', { name: accTitle(pickedAccount) }) }}</Button
            >
            <Button
              sm
              icon="swap"
              data-testid="send-on"
              @click="
                sendFrom =
                  pickedAccount.pay || !pickedAccount.accountId ? 'pay' : pickedAccount.accountId
              "
              >{{ t('flow.sendOn') }}</Button
            >
            <Button
              v-if="remainderTarget && f.rest.to === pickedAccount.id"
              sm
              @click="splitOpen = true"
              >{{ t('flow.split') }}</Button
            >
          </div>
        </template>

        <!-- ===== an outgo card ===== -->
        <template v-else-if="pickedOutgo">
          <PanelSection
            :title="t(`mf.okind.${pickedOutgo.kind}`)"
            data-testid="outgo-box"
          >
            <template #right
              ><span
                class="text-12 text-ink-3 tabular-nums"
                data-testid="outgo-date"
                >{{
                  pickedOutgo.kind === 'bill'
                    ? t('flow.bill.on', { date: dateLabel(pickedOutgo.date, f.period) })
                    : t('flow.oc.on', { name: titleOf(pickedOutgo.account) })
                }}</span
              ></template
            >
            <b
              data-testid="big"
              class="text-spend-ink tabular-nums"
              >{{ fmtMoney(pickedOutgo.amount) }}</b
            >
            <div>
              <PanelRow
                v-for="(i, n) in pickedOutgo.items"
                :key="`${i.id}:${n}`"
                plain
                data-testid="outgo-item"
                :data-type="i.type"
                :name="i.name"
                :sub="
                  [
                    itemType(i.type),
                    dateLabel(i.date, f.period),
                    i.actual !== undefined && i.actual !== i.amount
                      ? t('mf.actualWas', { amount: fmtMoney(i.actual) })
                      : '',
                    i.noAccount ? t('mf.noPayAccount') : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                "
                :dot="mark('spend')"
                :amount="fmtMoney(i.amount)"
              />
            </div>
            <span
              v-if="!pickedOutgo.items.length"
              class="text-12 text-ink-3"
              >{{ t('flow.oc.none') }}</span
            >
          </PanelSection>
          <!-- R-3: an item the user put here that is counted in another card: said, never ₩0 -->
          <PanelSection
            v-if="pickedOutgo.moved.length"
            :title="t('mf.movedTitle')"
            data-testid="moved"
          >
            <div
              v-for="m in pickedOutgo.moved"
              :key="`${m.type}:${m.id}`"
              class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
              data-testid="moved-item"
              :data-where="m.where"
            >
              <PanelRow
                plain
                :name="itemName(m.type, m.id)"
                :sub="t('mf.movedTo', { name: titleOf(m.where) })"
                dot="bg-neutral"
                :amount="fmtMoney(m.amount)"
              />
              <IconButton
                icon="chev-r"
                sm
                :label="t('flow.see')"
                @click="select(m.where)"
              />
            </div>
            <span class="text-12 text-ink-3">{{ t('mf.movedNote') }}</span>
          </PanelSection>
          <PanelSection :title="t('flow.bill.who')">
            <span
              class="text-12 text-ink-3"
              data-testid="outgo-who"
              >{{
                carrierOf(pickedOutgo.accountId)
                  ? t('flow.bill.by', { name: carrierOf(pickedOutgo.accountId) })
                  : pickedOutgo.account === f.pay
                    ? t('flow.bill.apart', { pay: payName })
                    : t('mf.ownMoney', { name: titleOf(pickedOutgo.account) })
              }}</span
            >
          </PanelSection>
          <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
            <Button
              v-if="pickedOutgo.kind === 'user'"
              sm
              icon="pencil"
              data-testid="edit-outgo"
              @click="editOutgo(pickedOutgo.outgoId)"
              >{{ t('flow.edit') }}</Button
            >
            <template
              v-if="
                pickedOutgo.kind === 'bill' && store.cards.find((c) => c.id === pickedOutgo!.cardId)
              "
            >
              <Button
                sm
                icon="pencil"
                @click="cardEdit = store.cards.find((c) => c.id === pickedOutgo!.cardId)!"
                >{{ t('mf.editCard') }}</Button
              >
              <Button
                sm
                icon="swap"
                data-testid="card-pay-change"
                @click="cardPay = pickedOutgo.cardId!"
                >{{ t('flow.cardPay.change') }}</Button
              >
            </template>
            <OpenLink
              v-if="pickedOutgo.kind === 'subs' || pickedOutgo.kind === 'bill'"
              to="/spend/subs"
              :name="t('mf.kind.subs')"
            />
            <OpenLink
              v-if="pickedOutgo.kind === 'living'"
              to="/living"
              :name="t('shell.pages.living')"
            />
            <OpenLink
              v-if="pickedOutgo.kind === 'spend'"
              to="/spend/general"
              :name="t('shell.pages.spend')"
            />
            <Button
              sm
              icon="swap"
              @click="select(pickedOutgo.account)"
              >{{ t('mf.seeOf', { name: titleOf(pickedOutgo.account) }) }}</Button
            >
          </div>
        </template>

        <div
          v-if="boxFoot"
          class="sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
        >
          <KvList
            box
            :warn="boxFoot.warn"
            :items="boxFoot.items"
            data-testid="box-foot"
          />
        </div>
        <template #foot
          ><span class="[flex:1_1_100%] text-12 text-ink-3">{{ t('mf.boxFoot') }}</span></template
        >
      </InfoPanel>
    </div>

    <!-- dialogs -->
    <TargetEditor
      v-if="targetEdit"
      :key="targetEdit.initial?.id ?? `new-${targetEdit.accountId ?? ''}`"
      :initial="targetEdit.initial"
      :account-id="targetEdit.accountId"
      :ym="ym"
      @close="targetEdit = null"
    />
    <PhaseEditor
      v-if="phaseEdit"
      :key="phaseEdit.initial?.id ?? `new-${phaseEdit.draft?.from ?? ''}`"
      :initial="phaseEdit.initial"
      :draft="phaseEdit.draft"
      :ym="ym"
      @close="phaseEdit = null"
    />
    <FlowEditDialog
      v-if="editOpen"
      :key="`fe-${editOpen.targetId ?? ''}-${ym}`"
      :ym="ym"
      :pay="f.totals.in"
      :target-id="editOpen.targetId"
      @close="editOpen = null"
      @new-phase="newPhaseFrom"
      @edit-target="editTargetFrom"
    />
    <SplitDialog
      v-if="splitOpen"
      :remainder="f.rest.amount"
      @close="splitOpen = false"
    />
    <AdjustDialog
      v-if="adjusting"
      :key="`${adjusting.id}-${ym}`"
      :target="adjusting"
      :ym="ym"
      :pay="f.totals.in"
      @close="adjusting = null"
    />
    <CalcDialog
      v-if="calc"
      :kind="calc.kind"
      :name="calc.name"
      :amount="calc.amount"
      :ym="ym"
      :pay="f.totals.in"
      @close="calc = null"
      @pay="
        calc = null;
        payOpen = true
      "
    />
    <PayTryDialog
      v-if="payOpen"
      :pay="f.totals.in"
      :income="f.money.income.total"
      @close="payOpen = false"
      @apply="
        (v) => {
          payTry = v === f.money.income.total ? null : v
          payOpen = false
        }
      "
    />
    <AccountDialog
      v-if="accEdit !== undefined"
      :key="accEdit?.id ?? 'new'"
      :initial="accEdit"
      @close="accEdit = undefined"
    />
    <AccountSheet
      v-if="accView"
      :account-id="accView"
      @close="accView = null"
      @edit="
        accEdit = store.accounts.find((a) => a.id === accView) ?? undefined;
        accView = null
      "
      @add-transfer="
        (id) => {
          xferEdit = { initial: null, fromId: id }
          accView = null
        }
      "
    />
    <CardEditor
      v-if="cardEdit !== undefined"
      :key="cardEdit?.id ?? 'new'"
      :initial="cardEdit"
      @close="cardEdit = undefined"
    />
    <TransferEditor
      v-if="xferEdit"
      :key="xferEdit.initial?.id ?? `new-${xferEdit.fromId ?? ''}`"
      :initial="xferEdit.initial"
      :from-id="xferEdit.fromId"
      @close="xferEdit = null"
    />
    <SendDialog
      v-if="sendFrom"
      :key="`send-${sendFrom}`"
      :from-id="sendFrom"
      :ym="ym"
      :pay-name="payName"
      @close="sendFrom = null"
    />
    <OutgoCardEditor
      v-if="outgoEdit"
      :key="
        outgoEdit.initial?.id ??
        `new-${outgoEdit.source?.accountId ?? outgoEdit.source?.income ?? ''}`
      "
      :initial="outgoEdit.initial"
      :source="outgoEdit.source"
      @close="outgoEdit = null"
    />
    <ChangeFromDialog
      v-if="changing"
      :kind="changing.kind"
      :id="changing.id"
      :ym="ym"
      :pay-name="payName"
      @close="changing = null"
      @done="
        changing = null;
        pick = null
      "
    />
    <PickAccountDialog
      v-if="pickFor"
      :target-id="pickFor"
      :ym="ym"
      @close="pickFor = null"
      @new-account="newAccount"
    />
    <LinkDialog
      v-if="linkOpen"
      @close="linkOpen = false"
      @new-account="newAccount"
    />
    <CardPayDialog
      v-if="cardPay"
      :card-id="cardPay"
      @close="cardPay = null"
    />
  </main>
</template>
