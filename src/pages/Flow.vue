<script setup lang="ts">
// 자금 흐름 (spec 021; rebuilt from the design system kit in 0.1.10 — the parity list is
// .loctx/reports/0.1.10/ui-rebuild/flow-parity.md). The numbers are `moneyFlow`'s (src/lib/money-flow.ts): nothing is
// worked out here. The hero card: the title, the month, + 통장 and + 보내기, the phase and the month's dates, three
// numbers (들어옴, 보냄, 여유) and the bar of where the money goes. The map: income cards → account cards → outgo cards,
// ribbons as thick as their amounts (kit FlowRibbons; on a phone the same tree as a list, kit FlowTree). A picked card
// shows its information in the info box on the right (a bottom sheet on a phone): what comes in, what goes out, what
// is left — for an outgo card its items, for a 나가는 만큼 amount its lines. The box only shows; every change is a
// visible button that opens a large dialog (src/components/flow/). Under the map: the accounts and cards, the living
// items and the split settings (FlowSetup).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Button from '../components/ui/Button.vue'
import Card from '../components/ui/Card.vue'
import FlowRibbons, { type FlowLink as RibbonLink, type FlowNode as RibbonNode } from '../components/ui/FlowRibbons.vue'
import FlowTree, { type TreeRow } from '../components/ui/FlowTree.vue'
import HeroCard from '../components/ui/HeroCard.vue'
import IconButton from '../components/ui/IconButton.vue'
import InfoPanel from '../components/ui/InfoPanel.vue'
import Kpi from '../components/ui/Kpi.vue'
import KpiRow from '../components/ui/KpiRow.vue'
import MiniBars from '../components/ui/MiniBars.vue'
import MonthPicker, { type MonthBand } from '../components/ui/MonthPicker.vue'
import Note from '../components/ui/Note.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import PanelSection from '../components/ui/PanelSection.vue'
import Pill from '../components/ui/Pill.vue'
import RatioBar from '../components/ui/RatioBar.vue'
import SmallLink from '../components/ui/SmallLink.vue'
import TodoBox from '../components/ui/TodoBox.vue'
import { mark, type Tone } from '../components/ui/tone'
import type { IconName } from '../components/ui/icons'
import { kitIcon } from '../components/home/useHome'
import TargetEditor from '../components/flow/TargetEditor.vue'
import PhaseEditor from '../components/flow/PhaseEditor.vue'
import SplitDialog from '../components/flow/SplitDialog.vue'
import AdjustDialog from '../components/flow/AdjustDialog.vue'
import CalcDialog from '../components/flow/CalcDialog.vue'
import PayTryDialog from '../components/flow/PayTryDialog.vue'
import AccountEditor from '../components/flow/AccountEditor.vue'
import AccountSheet from '../components/flow/AccountSheet.vue'
import CardEditor from '../components/flow/CardEditor.vue'
import TransferEditor from '../components/flow/TransferEditor.vue'
import SendDialog from '../components/flow/SendDialog.vue'
import OutgoCardEditor from '../components/flow/OutgoCardEditor.vue'
import ChangeFromDialog from '../components/flow/ChangeFromDialog.vue'
import PickAccountDialog from '../components/flow/PickAccountDialog.vue'
import LinkDialog from '../components/flow/LinkDialog.vue'
import CardPayDialog from '../components/flow/CardPayDialog.vue'
import FlowSetup from '../components/flow/FlowSetup.vue'
import { moneyFlow, type MfAccount, type MfLine, type MfOutgo } from '../lib/money-flow'
import { homeFigures } from '../lib/home'
import { accName, dateLabel, dayOf } from '../lib/flow-look'
import { accountIcon, targetIconOf, transferIcon } from '../lib/icon-pick'
import { adjustable, adjustOf } from '../lib/budget-page'
import { unlinkedTargets } from '../lib/accounts'
import { store } from '../lib/store'
import { view } from '../lib/view'
import { fmtDate, fmtMoney } from '../lib/display'
import { manLegend, monthLong, monthShort } from '../lib/format'
import { offDays } from '../lib/holidays-lazy'
import { localToday } from '../lib/now'
import { addYm, drawnOf, flowAt, lastBalance, modeOf, needsHolidays, phaseAt, phaseNumbers, projectAccount, sendKind, ymd, ymLabel } from '../lib/calc'
import { periodLabel, ymOfDay } from '../lib/month'
import { layoutMap } from '../lib/sankey'
import { t } from '../i18n'
import type { Account, AccountTransfer, AllocationKind, AllocationTarget, Card as CardRow, OutgoCard, Phase } from '../data/types'

const today = ymd(localToday())
const thisYm = ymOfDay(today)
const ym = computed({ get: () => view.ym, set: (v: string) => { if (v) { view.ym = v; pick.value = null } } })
const monthName = computed(() => monthLong(Number(ym.value.slice(5, 7))))
// 현황's links carry the month as `?ym=` (spec 019 S-12): the page opens on it
const route = useRoute()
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
const f = computed(() => moneyFlow(store, ym.value, payTry.value === null ? {} : { pay: payTry.value }))
const fig = computed(() => homeFigures(f.value.money))
const payCard = computed(() => f.value.accounts.find((a) => a.pay)!)
const payName = computed(() => (f.value.payAccountId ? accName(f.value.payAccountId) : t('flow.payName')))

// ---------- the head ----------
const numbers = computed(() => phaseNumbers(store.phases))
const phase = computed(() => phaseAt(store.phases, ym.value))
const phaseText = computed(() => (phase.value ? t('flow.phaseChip', { n: numbers.value[phase.value.id] ?? 0, name: phase.value.name }) : t('shell.outOfPhase')))
const period = computed(() => periodLabel(ym.value))
const band = (m: string): MonthBand | undefined => {
  const p = store.phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
  if (!p) return undefined
  const n = numbers.value[p.id] ?? 0
  const two = n % 2 === 0
  return { color: two ? 'var(--brand)' : 'var(--c-none)', note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined, noteColor: two ? 'var(--brand)' : 'var(--ink-2)', aria: t('flow.phaseChip', { n, name: p.name }) }
}
const sentCount = computed(() => payCard.value.out.filter((l) => (l.kind === 'target' || l.kind === 'group' || l.kind === 'transfer') && l.amount > 0).length)
/** The bar of where the money goes, in the four amounts' colours only (as 현황): 보냄 · 빠짐 · 여유. */
const bar = computed(() => [
  { label: t('dashboard.home.kpi.send'), value: fig.value.send, color: mark('out') },
  { label: t('dashboard.home.kpi.out'), value: fig.value.out, color: mark('spend') },
  { label: t('dashboard.home.kpi.rest'), value: Math.max(fig.value.rest, 0), color: mark('rest') },
].filter((p) => p.value > 0))
const barLabel = computed(() => t('mf.barLabel', { month: monthName.value, list: bar.value.map((p) => `${p.label} ${fmtMoney(p.value)}`).join(', ') || '—' }))

// ---------- names ----------
const targetOf = (id: string | undefined) => (id ? store.targets.find((x) => x.id === id) : undefined)
const transferOf = (id: string | undefined) => (id ? store.transfers.find((x) => x.id === id) : undefined)
const accountOf = (a: MfAccount) => (a.accountId ? store.accounts.find((x) => x.id === a.accountId) : undefined)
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
const incomeName = (key: string) => { const i = f.value.incomes.find((x) => x.key === key); return i?.name ?? t('flow.salary') }
/** The name of whatever card an id is (a line's other end). */
function titleOf(id: string | undefined): string {
  if (!id) return ''
  const a = cardById(id)
  if (a) return accTitle(a)
  const o = outgoById(id)
  if (o) return outgoTitle(o)
  const i = incomeById(id)
  return i ? i.name ?? t('flow.salary') : ''
}
const labelOf = (k: AllocationKind) => t(`flow.label.${k === 'fixed' || k === 'remainder' ? 'other' : k}`)
function lineName(l: MfLine, side: 'in' | 'out'): string {
  if (l.kind === 'target' || l.kind === 'group') return targetOf(l.targetId)?.name ?? '—'
  if (l.kind === 'transfer') return transferOf(l.transferId)?.name ?? '—'
  if (l.kind === 'income') return incomeName(l.incomeKey ?? '')
  if (l.kind === 'pool') return side === 'out' ? t('mf.line.poolOut', { pay: payName.value }) : t('mf.line.poolIn', { name: incomeName(l.incomeKey ?? '') })
  if (l.kind === 'try') return t('mf.line.try')
  if (l.kind === 'card') return t('mf.line.card')
  if (l.kind === 'rest') return t('mf.line.rest')
  return titleOf(l.peer)
}
function lineSub(l: MfLine, side: 'in' | 'out'): string {
  const where = l.peer && !l.peer.startsWith('in:') && l.kind !== 'outgo' ? (side === 'in' ? t('mf.from', { name: titleOf(l.peer) }) : t('mf.to', { name: titleOf(l.peer) })) : ''
  const tg = targetOf(l.targetId)
  const label = tg ? `${labelOf(tg.kind)}${sendKind(tg) ? ` · ${t(`flow.mode.${modeOf(tg)}`)}` : ''}` : ''
  const adj = tg && adjustOf(store.monthAdjusts, ym.value, tg.id) ? t('payroll.adjusted') : ''
  return [l.kept ? t('mf.kept') : where, label, adj, l.date ? dateLabel(l.date, f.value.period) : '', l.apart ? t('mf.apart') : '', tg?.note ?? ''].filter(Boolean).join(' · ')
}
const KIND_PATH: Partial<Record<AllocationKind, string>> = { living: '/living', subscriptions: '/spend/subs', saving: '/saving', invest: '/invest' }
const itemType = (type: string) => t(`flow.oc.part.${(type === 'refill' ? 'card' : type) as 'subscription' | 'living' | 'spending' | 'card'}`)

// ---------- the map ----------
const phone = ref(false)
const mq = window.matchMedia('(max-width: 760px)')
const onMq = () => { phone.value = mq.matches }
onMq()
const mapEl = ref<HTMLElement | null>(null)
const mapW = ref(720)
let ro: ResizeObserver | undefined
onMounted(() => {
  mq.addEventListener('change', onMq)
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => { if (mapEl.value) mapW.value = mapEl.value.clientWidth || mapW.value })
    watch(mapEl, (el) => { ro!.disconnect(); if (el) { ro!.observe(el); mapW.value = el.clientWidth || mapW.value } }, { immediate: true })
  }
})
onBeforeUnmount(() => { mq.removeEventListener('change', onMq); ro?.disconnect() })

interface MapCard { id: string; col: number; source?: string; name: string; sub: string; amount: number; icon: IconName; tone: Tone | 'none'; dashed?: boolean; depth: number }
/** The map's ribbons: an income into its account, money between accounts, an account into its outgo cards (the pooling of an income goes back to the pay account and is said in the box, not drawn). */
const mapLinks = computed(() => f.value.links.filter((l) => l.kind !== 'pool' && l.amount > 0))
const RIBBON: Record<string, Tone> = { income: 'in', outgo: 'spend', rest: 'rest' }
const mapCards = computed<MapCard[]>(() => {
  const x = f.value
  const out: MapCard[] = []
  for (const i of x.incomes) {
    if (!i.amount) continue
    out.push({ id: i.id, col: 0, name: i.name ?? t('flow.salary'), sub: [i.extra ? '' : i.received !== null ? t('mf.received') : t('mf.expected'), dateLabel(i.date, x.period)].filter(Boolean).join(' · '), amount: i.amount, icon: i.key === 'salary' ? 'briefcase' : i.extra ? 'gift' : 'coins', tone: 'in', depth: 0 })
  }
  // an account's column: the longest way from the pay account (a chain of transfers moves along), the pay account 1
  const accs = x.accounts.filter((a) => a.pay || a.in.length || a.out.length || a.deposits.length)
  const col = new Map<string, number>(accs.map((a) => [a.id, 1]))
  const between = mapLinks.value.filter((l) => col.has(l.from) && col.has(l.to))
  for (let pass = 0; pass < 8; pass++) {
    let moved = false
    for (const l of between) {
      const want = Math.min(6, (col.get(l.from) ?? 1) + 1)
      if (l.to !== x.pay && want > (col.get(l.to) ?? 1)) { col.set(l.to, want); moved = true }
    }
    if (!moved) break
  }
  for (const a of accs) {
    const acc = accountOf(a)
    const source = mapLinks.value.find((l) => l.to === a.id)?.from
    out.push({ id: a.id, col: col.get(a.id)!, ...(source ? { source } : {}), name: accTitle(a), sub: t(`mf.kind.${a.kind}`), amount: a.pay ? a.left : a.inSum || a.outSum, icon: kitIcon(acc ? accountIcon(acc) : 'landmark'), tone: 'none', depth: a.pay ? 0 : Math.min(2, col.get(a.id)! - 1) })
  }
  for (const o of x.outgo) {
    if (!o.amount && !o.moved.length) continue
    const c = col.get(o.account) ?? 1
    out.push({ id: o.id, col: c + 1, source: o.account, name: outgoTitle(o), sub: dateLabel(o.date, x.period), amount: o.amount, icon: o.kind === 'bill' ? 'card' : o.kind === 'subs' ? 'repeat' : o.kind === 'living' ? 'bag' : o.kind === 'spend' ? 'receipt' : 'doc', tone: 'spend', depth: Math.min(2, c) })
  }
  // a target that wants an account and has none: a dashed card of its own (it needs 통장 고르기)
  for (const tg of unlinked.value) out.push({ id: `tg:${tg.id}`, col: 2, source: x.pay, name: tg.name, sub: t('flow.unlinkedText'), amount: payCard.value.out.find((l) => l.targetId === tg.id)?.amount ?? 0, icon: 'alert', tone: 'warn', dashed: true, depth: 1 })
  return out
})
const NODE_H = 96
const layout = computed(() => layoutMap(mapCards.value.map((c) => ({ id: c.id, col: c.col, ...(c.source ? { source: c.source } : {}) })), mapLinks.value, { width: mapW.value, nodeH: NODE_H, payH: NODE_H, minW: 150, maxW: 220, gapX: 16, maxRibbon: 40 }))
const ribbonScale = computed(() => {
  const max = Math.max(0, ...mapLinks.value.map((l) => l.amount))
  let s = max > 0 ? 40 / max : 0
  for (const c of mapCards.value) for (const sum of [mapLinks.value.filter((l) => l.from === c.id).reduce((a, l) => a + l.amount, 0), mapLinks.value.filter((l) => l.to === c.id).reduce((a, l) => a + l.amount, 0)]) if (sum > 0) s = Math.min(s, (NODE_H - 20) / sum)
  return s
})
const ribbonNodes = computed<RibbonNode[]>(() => layout.value.rects.map((r) => {
  const c = mapCards.value.find((x) => x.id === r.id)!
  return { key: c.id, x: r.x, y: r.y, w: r.w, h: r.h, name: c.name, sub: c.sub, amount: fmtMoney(c.amount), icon: c.icon, tone: c.tone === 'none' ? undefined : c.tone, ...(c.dashed ? { dashed: true } : {}), ...(c.amount < 0 ? { bad: true } : {}), aria: `${c.name}, ${c.sub}, ${fmtMoney(c.amount)}` }
}))
const ribbonLinks = computed<RibbonLink[]>(() => mapLinks.value.map((l) => ({
  key: `${l.from}>${l.to}`, from: l.from, to: l.to, value: l.amount, color: mark(RIBBON[l.kind] ?? 'out'),
  tip: t('flow.ribbon', { from: titleOf(l.from), to: titleOf(l.to), amount: fmtMoney(l.amount) }),
})))
const mapAria = computed(() => t('mf.mapAria', { month: monthName.value, n: f.value.incomes.length, m: f.value.accounts.length, k: f.value.outgo.length }))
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
    for (const l of mapLinks.value) if (l.to === id) { set.add(`${l.from}>${l.to}`); up.push(l.from) }
  }
  for (const l of mapLinks.value) if (l.from === p) set.add(`${l.from}>${l.to}`)
  return set
})
/** The phone list: the incomes, then each account with what hangs off it, depth first. */
const treeRows = computed<TreeRow[]>(() => {
  const rows: TreeRow[] = []
  const seen = new Set<string>()
  const cards = mapCards.value
  const add = (c: MapCard, depth: number) => {
    if (seen.has(c.id)) return
    seen.add(c.id)
    rows.push({ key: c.id, depth, name: c.name, sub: c.sub, amount: fmtMoney(c.amount), icon: c.icon, tone: c.tone, ...(c.amount < 0 ? { bad: true } : {}), ...(c.dashed ? { dashed: true } : {}) })
    for (const k of cards) if (!seen.has(k.id) && k.col > c.col && (k.source === c.id || mapLinks.value.some((l) => l.from === c.id && l.to === k.id))) add(k, Math.min(2, depth + 1))
  }
  for (const c of cards) if (c.col === 0) add(c, 0)
  const pay = cards.find((c) => c.id === f.value.pay)
  if (pay) add(pay, 0)
  for (const c of cards) add(c, c.col === 1 ? 0 : 1)
  return rows
})

// ---------- the box ----------
/** The picked card: an income (`in:`), account (`ac:`), outgo card, a target with no account (`tg:`), or a phase (`ph:`); null = the month. */
const pick = ref<string | null>(null)
watch(f, (x) => {
  const p = pick.value
  if (!p || p.startsWith('ph:') || p.startsWith('tg:')) return
  if (!x.accounts.some((a) => a.id === p) && !x.outgo.some((o) => o.id === p) && !x.incomes.some((i) => i.id === p)) pick.value = null
})
const pickedAccount = computed(() => (pick.value ? cardById(pick.value) ?? null : null))
const pickedOutgo = computed(() => (pick.value ? outgoById(pick.value) ?? null : null))
const pickedIncome = computed(() => (pick.value ? incomeById(pick.value) ?? null : null))
const pickedPhase = computed(() => (pick.value?.startsWith('ph:') ? store.phases.find((p) => `ph:${p.id}` === pick.value) ?? null : null))
const pickedUnlinked = computed(() => (pick.value?.startsWith('tg:') ? targetOf(pick.value.slice(3)) ?? null : null))
const boxTitle = computed(() => {
  if (pickedAccount.value) return accTitle(pickedAccount.value)
  if (pickedOutgo.value) return outgoTitle(pickedOutgo.value)
  if (pickedIncome.value) return pickedIncome.value.name ?? t('flow.salary')
  if (pickedPhase.value) return pickedPhase.value.name
  if (pickedUnlinked.value) return pickedUnlinked.value.name
  return ym.value === thisYm ? t('flow.thisMonth') : t('mf.monthBox', { month: monthName.value })
})
const select = (id: string) => { pick.value = id }

// nothing picked: 할 일, 이체 일정, 구간, 이번 달에 없음
const unlinked = computed(() => unlinkedTargets(store.targets, store.accounts).filter((x) => x.kind !== 'remainder'))
const absent = computed(() => drawnOf(flowAt(store, ym.value)).absent)
const transfersThisMonth = computed(() => [...f.value.accounts.flatMap((a) => a.out.filter((l) => l.kind === 'transfer').map((l) => ({ l, from: a })))].sort((a, b) => ((a.l.date ?? '') < (b.l.date ?? '') ? -1 : 1)))
const payTargets = computed(() => payCard.value.out.filter((l) => (l.kind === 'target' || l.kind === 'group') && l.amount > 0))
const phaseRows = computed(() => [...store.phases].sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0)).map((p) => ({ p, no: numbers.value[p.id] ?? 0, now: p.from <= ym.value && (p.to === null || ym.value <= p.to) })))

// a phase
const phaseView = computed(() => {
  const p = pickedPhase.value
  if (!p) return null
  const start = p.from < ym.value && (p.to === null || ym.value <= p.to) ? ym.value : p.from
  const before = phaseAt(store.phases, addYm(p.from, -1))
  const amounts = store.targets.filter((x) => Object.hasOwn(p.amounts, x.id)).map((x) => ({ id: x.id, name: x.name, now: p.amounts[x.id] ?? 0, was: before && before.id !== p.id ? before.amounts[x.id] ?? null : null }))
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
  if (!last) return { last: null, bars: [] as { label: string; value: number; tip: string; current?: boolean }[] }
  const off = needsHolidays(store.settings, store.schedules) ? offDays(store.holidaySets, `${addYm(last.date.slice(0, 7), -2)}-01`, `${addYm(ym.value, 8)}-01`) ?? new Set<string>() : new Set<string>()
  const from = ym.value < last.date.slice(0, 7) ? last.date.slice(0, 7) : ym.value
  const rows = projectAccount(acc, store, off, from, 6) ?? []
  return { last, bars: rows.map((r) => ({ label: monthShort(Number(r.ym.slice(5))), value: Math.max(0, r.end), tip: `${ymLabel(r.ym)} ${fmtMoney(r.end)}`, current: r.ym === ym.value })) }
})
/** what was really paid over the expected amounts from the account (spec 020 D-3): that much less stays in it */
const actualOut = computed(() => (pickedAccount.value?.accountId ? flowAt(store, ym.value).actualDiff[pickedAccount.value.accountId] ?? 0 : 0))
/** who sends what leaves an account: its 나가는 만큼 target, else the pay account (the left over) */
const carrierOf = (accountId: string | null) => { const id = accountId ? f.value.plan.carriers.get(accountId) : undefined; return id ? targetOf(id)?.name ?? '' : '' }
const neededName = (l: { kind: string; outgo?: string; transferId?: string; name?: string }) => (l.kind === 'outgo' ? (l.outgo ? titleOf(l.outgo) : l.name || t('mf.need.other'))
  : l.kind === 'transfer' ? transferOf(l.transferId)?.name ?? '—' : l.kind === 'transferIn' ? t('mf.need.in', { name: transferOf(l.transferId)?.name ?? '—' }) : t(`mf.need.${l.kind as 'fx' | 'round' | 'adjust'}`))
const itemName = (type: string, id: string) => (type === 'subscription' ? store.subscriptions.find((x) => x.id === id)?.name
  : type === 'living' ? store.livingItems.find((x) => x.id === id)?.name : type === 'spending' ? store.spendings.find((x) => x.id === id)?.name : cardName(id)) ?? '—'

// ---------- dialogs (undefined = closed, null = a new one) ----------
const targetEdit = ref<{ initial: AllocationTarget | null; accountId?: string | null } | null>(null)
const phaseEdit = ref<{ initial: Phase | null } | null>(null)
const splitOpen = ref(false)
const adjusting = ref<AllocationTarget | null>(null)
const calc = ref<{ kind: AllocationKind | 'leftover'; name: string; amount: number } | null>(null)
const payOpen = ref(false)
const accEdit = ref<Account | null | undefined>(undefined)
const accView = ref<string | null>(null)
const cardEdit = ref<CardRow | null | undefined>(undefined)
const xferEdit = ref<{ initial: AccountTransfer | null; fromId?: string } | null>(null)
const sendFrom = ref<string | null>(null)
const outgoEdit = ref<{ initial: OutgoCard | null; source?: { accountId?: string; income?: string } } | null>(null)
const changing = ref<{ kind: 'target' | 'transfer'; id: string } | null>(null)
const pickFor = ref<string | null>(null)
const linkOpen = ref(false)
const cardPay = ref<string | null>(null)
const editTarget = (id: string | undefined) => { const x = targetOf(id); if (x) targetEdit.value = { initial: x } }
const editTransfer = (id: string | undefined) => { const x = transferOf(id); if (x) xferEdit.value = { initial: x } }
const editOutgo = (id: string | undefined) => { const c = store.outgoCards.find((x) => x.id === id); if (c) outgoEdit.value = { initial: c } }
const sourceOfAccount = (a: MfAccount) => (a.accountId ? { accountId: a.accountId } : { income: 'salary' })
function newAccount() { pickFor.value = null; linkOpen.value = false; accEdit.value = null }
function viewCalc(tg: AllocationTarget | undefined, amount: number) { if (tg) calc.value = { kind: tg.kind, name: tg.name, amount } }
const remainderTarget = computed(() => store.targets.find((x) => x.kind === 'remainder') ?? null)
</script>

<template>
  <main class="main flow" data-testid="flow">
    <HeroCard :title="t('flow.title')" :label="t('mf.summaryLabel', { month: monthName })" data-testid="flow-summary">
      <template #picker><MonthPicker v-model="ym" :now="thisYm" :band="band" :group="t('flow.month')" /></template>
      <template #actions>
        <Button sm icon="plus" data-testid="add-account" @click="accEdit = null">{{ t('flow.addAccountLabel') }}</Button>
        <Button sm kind="pri" icon="plus" data-testid="add-send" @click="sendFrom = 'pay'">{{ t('flow.addSend') }}</Button>
      </template>
      <div class="hrow" style="gap:6px 10px">
        <Pill tone="none" :tip="[phaseText, period].filter(Boolean).join('\n')" data-testid="flow-phase">{{ phaseText }}</Pill>
        <Pill v-if="payTry !== null" tone="warn" data-testid="pay-temp">{{ t('payroll.payTemp') }}</Pill>
        <span v-if="period" class="hint num" data-testid="flow-period">{{ period }}</span>
      </div>
      <KpiRow :n="3">
        <Kpi data-kpi="in" icon="in" tone="in" :label="t('flow.kIn', { n: f.incomes.length })" :value="fmtMoney(f.totals.in)" :lines="[t('mf.kInLine', { n: f.incomes.filter((i) => i.received !== null).length })]" />
        <Kpi data-kpi="send" icon="out" tone="out" :label="t('flow.kOut', { n: sentCount })" :value="fmtMoney(fig.send)" :lines="[t('mf.kSendLine', { date: `${Number(f.transferDate.slice(5, 7))}/${Number(f.transferDate.slice(8, 10))}` })]" />
        <Kpi data-kpi="rest" icon="wallet" :tone="fig.rest < 0 ? 'warn' : 'rest'" :label="t('flow.kRest')" :value="fmtMoney(fig.rest)"
          :lines="[t('flow.kLeft', { amount: fmtMoney(fig.left) }), t('flow.kSpend', { amount: fig.out ? `−${fmtMoney(fig.out)}` : fmtMoney(0) })]" />
      </KpiRow>
      <RatioBar v-if="bar.length" :parts="bar" :label="barLabel" data-testid="flow-bar" />
    </HeroCard>

    <div class="cols3">
      <div class="lcol">
        <Card :title="t('mf.mapTitle')" :desc="t('mf.mapDesc')" data-testid="flow-map">
          <template #actions>
            <Button sm icon="plus" data-testid="add-target" @click="targetEdit = { initial: null }">{{ t('flow.acc.addTarget') }}</Button>
          </template>
          <div v-if="!phone" style="padding:4px 16px 0"><div ref="mapEl">
            <FlowRibbons pick :nodes="ribbonNodes" :links="ribbonLinks" :scale="ribbonScale" :width="layout.width" :height="layout.height" :label="mapAria" :selected="pick" :hi="chain" @pick="select" />
          </div></div>
          <FlowTree v-else :rows="treeRows" :selected="pick" :label="t('flow.listLabel')" @pick="select" />
          <div class="klegend" style="padding:8px 16px 14px" aria-hidden="true">
            <span><i class="sw" :style="{ background: mark('in') }" />{{ t('mf.legend.in') }}</span>
            <span><i class="sw" :style="{ background: mark('out') }" />{{ t('mf.legend.send') }}</span>
            <span><i class="sw" :style="{ background: mark('spend') }" />{{ t('mf.legend.out') }}</span>
            <span><i class="sw" :style="{ background: mark('rest') }" />{{ t('mf.legend.rest') }}</span>
          </div>
        </Card>
        <FlowSetup :ym="ym" @edit-account="(a) => (accEdit = a)" @view-account="(id) => (accView = id)" @edit-card="(c) => (cardEdit = c)" @add-transfer="xferEdit = { initial: null }" @link="linkOpen = true" />
      </div>

      <!-- the info box: shows only (a bottom sheet on a phone when a card is picked) -->
      <div v-if="phone && pick" class="sheetbg" aria-hidden="true" @click="pick = null" />
      <InfoPanel :title="boxTitle" :class="{ sheet: phone && !!pick }" data-testid="flow-box" :data-pick="pick ?? ''">
        <template v-if="pick" #actions>
          <IconButton v-if="phone" icon="x" :label="t('common.close')" @click="pick = null" />
          <Button v-else sm kind="ghost" icon="chev-l" data-testid="box-month" @click="pick = null">{{ t('mf.backToMonth') }}</Button>
        </template>

        <!-- ===== the month ===== -->
        <template v-if="!pick">
          <PanelSection :title="t('flow.todo')">
            <span v-if="!unlinked.length && fig.rest >= 0" class="hint">{{ t('flow.noTodo') }}</span>
            <TodoBox v-for="x in unlinked" :key="x.id" data-testid="todo-unlinked" :title="x.name" :reason="t('flow.unlinkedText')">
              <Button sm @click="pickFor = x.id">{{ t('flow.pickAccount') }}</Button>
            </TodoBox>
            <TodoBox v-if="fig.rest < 0" data-testid="todo-short" :title="t('flow.shortTitle')" :reason="t(fig.left < 0 ? 'flow.shortTargets' : 'flow.shortText', { amount: fmtMoney(-fig.rest) })">
              <Button sm @click="select(f.pay)">{{ t('flow.see') }}</Button>
            </TodoBox>
          </PanelSection>
          <PanelSection :title="t('flow.schedule')">
            <PanelRow plain :name="t('flow.schedPay', { from: payName, n: payTargets.length })" :sub="fmtDate(f.transferDate)" :dot="mark('out')" :amount="fmtMoney(payTargets.reduce((a, l) => a + l.amount, 0))" />
            <div v-for="x in transfersThisMonth" :key="x.l.key" class="lrow2" data-testid="sched-transfer">
              <PanelRow plain :name="transferOf(x.l.transferId)?.name ?? '—'" :sub="`${accTitle(x.from)} → ${titleOf(x.l.peer)} · ${dateLabel(x.l.date, f.period)}`" :dot="mark('out')" :amount="fmtMoney(x.l.amount)" />
              <IconButton icon="pencil" sm :label="t('flow.editOf', { name: transferOf(x.l.transferId)?.name ?? '' })" @click="editTransfer(x.l.transferId)" />
            </div>
            <span v-if="!transfersThisMonth.length" class="hint">{{ t('flow.schedNone') }}</span>
          </PanelSection>
          <PanelSection :title="t('flow.phases')">
            <template #right><Button sm icon="plus" data-testid="add-phase" @click="phaseEdit = { initial: null }">{{ t('flow.addPhase') }}</Button></template>
            <span v-if="!phaseRows.length" class="hint">{{ t('flow.noPhase') }}</span>
            <div v-for="r in phaseRows" :key="r.p.id" class="lrow2" data-testid="phase-row" :data-phase="r.p.name">
              <PanelRow plain :name="`${t('payroll.phaseNo', { n: r.no })} ${r.p.name}${r.now ? ` · ${t('flow.now')}` : ''}`" :sub="[`${ymLabel(r.p.from)} ~ ${r.p.to ? ymLabel(r.p.to) : t('flow.ongoing')}`, r.p.note].filter(Boolean).join(' · ')" :dot="r.now ? 'var(--brand)' : 'var(--c-none)'" amount="" />
              <Button sm @click="select(`ph:${r.p.id}`)">{{ t('flow.see') }}</Button>
              <IconButton icon="pencil" sm :label="t('payroll.editPhaseOf', { name: r.p.name })" @click="phaseEdit = { initial: r.p }" />
            </div>
          </PanelSection>
          <PanelSection v-if="absent.length" :title="t('flow.absent.title', { n: absent.length })" data-testid="absent">
            <span class="hint">{{ t('flow.absent.hint') }}</span>
            <div v-for="n in absent" :key="n.id" class="lrow2" data-testid="absent-row" :data-name="n.name">
              <PanelRow plain :name="n.name ?? ''" :sub="n.targetKind ? labelOf(n.targetKind) : ''" dot="var(--c-none)" :amount="fmtMoney(0)" />
              <IconButton icon="pencil" sm :label="t('flow.absent.edit', { name: n.name ?? '' })" @click="editTarget(n.targetId)" />
            </div>
          </PanelSection>
        </template>

        <!-- ===== a phase ===== -->
        <template v-else-if="phaseView">
          <PanelSection :title="t('flow.phaseFrom', { ym: ymLabel(phaseView.p.from) })">
            <template #right><span class="hint num">{{ t('payroll.phaseNo', { n: phaseView.no }) }} · {{ ymLabel(phaseView.p.from) }} ~ {{ phaseView.p.to ? ymLabel(phaseView.p.to) : t('flow.ongoing') }}</span></template>
            <div><PanelRow v-for="a in phaseView.amounts" :key="a.id" plain :name="a.name" :sub="a.was !== null && a.was !== a.now ? t('mf.was', { amount: fmtMoney(a.was) }) : ''" dot="var(--c-none)" :amount="fmtMoney(a.now)" /></div>
            <span v-if="!phaseView.amounts.length" class="hint">{{ t('mf.phaseNoAmounts') }}</span>
          </PanelSection>
          <PanelSection :title="t('flow.phaseRest', { ym: ymLabel(phaseView.start) })">
            <b class="num big" :style="{ color: phaseView.fig.rest < 0 ? 'var(--warn-ink)' : 'var(--rest-ink)' }">{{ fmtMoney(phaseView.fig.rest) }}</b>
            <span class="hint num">{{ t('flow.kLeft', { amount: fmtMoney(phaseView.fig.left) }) }} · {{ t('flow.kSpend', { amount: fmtMoney(-phaseView.fig.out) }) }}</span>
            <span v-if="phaseView.p.note" class="hint">{{ phaseView.p.note }}</span>
          </PanelSection>
          <div class="btns abtns">
            <Button sm icon="pencil" @click="phaseEdit = { initial: phaseView.p }">{{ t('flow.edit') }}</Button>
            <Button sm @click="ym = phaseView.start">{{ t('flow.phaseGo', { ym: ymLabel(phaseView.start) }) }}</Button>
            <Button sm icon="plus" @click="phaseEdit = { initial: null }">{{ t('flow.addPhase') }}</Button>
          </div>
        </template>

        <!-- ===== an income ===== -->
        <template v-else-if="pickedIncome">
          <PanelSection :title="t('flow.inc.used')" data-testid="income-box">
            <template #right><SmallLink to="/income">{{ t('flow.inc.edit') }}</SmallLink></template>
            <b class="num big" style="color:var(--in-ink)">{{ fmtMoney(pickedIncome.amount) }}</b>
            <PanelRow plain :name="t('flow.inc.received')" :sub="pickedIncome.extra ? t('flow.extra') : pickedIncome.received !== null ? t('mf.incGot', { amount: fmtMoney(pickedIncome.expected ?? 0) }) : t('mf.incWait')" :dot="mark('in')" :amount="pickedIncome.received !== null ? fmtMoney(pickedIncome.received) : '—'" />
            <PanelRow plain :name="t('flow.inc.account')" :sub="dateLabel(pickedIncome.date, f.period)" dot="var(--c-none)" :amount="titleOf(pickedIncome.to)" />
            <Note>{{ pickedIncome.to === f.pay ? t('flow.inc.pooled', { pay: payName }) : t('mf.poolNote', { name: titleOf(pickedIncome.to), pay: payName }) }}</Note>
          </PanelSection>
          <div class="btns abtns">
            <Button sm icon="plus" data-testid="add-outgo" @click="outgoEdit = { initial: null, source: { income: pickedIncome.key.startsWith('x:') ? 'salary' : pickedIncome.key } }">{{ t('flow.ocEd.add') }}</Button>
            <Button sm icon="swap" @click="select(pickedIncome.to)">{{ t('mf.seeOf', { name: titleOf(pickedIncome.to) }) }}</Button>
          </div>
        </template>

        <!-- ===== a target with no account ===== -->
        <template v-else-if="pickedUnlinked">
          <PanelSection :title="t('flow.unlinkedText')">
            <span class="hint">{{ t('flow.link.noneOff') }}</span>
          </PanelSection>
          <div class="btns abtns">
            <Button sm kind="pri" @click="pickFor = pickedUnlinked.id">{{ t('flow.pickAccount') }}</Button>
            <Button sm icon="pencil" @click="editTarget(pickedUnlinked.id)">{{ t('flow.edit') }}</Button>
          </div>
        </template>

        <!-- ===== an account ===== -->
        <template v-else-if="pickedAccount">
          <PanelSection :title="t('flow.received')" data-testid="acc-in">
            <template #right><span class="hint">{{ t(`mf.kind.${pickedAccount.kind}`) }}</span></template>
            <b class="num big" style="color:var(--in-ink)">{{ fmtMoney(pickedAccount.inSum) }}</b>
            <div v-for="l in pickedAccount.in" :key="l.key" class="lrow2" data-testid="in-line" :data-kind="l.kind">
              <PanelRow plain :name="lineName(l, 'in')" :sub="lineSub(l, 'in')" :dot="mark(l.kind === 'income' || l.kind === 'pool' ? 'in' : l.kind === 'rest' ? 'rest' : 'out')" :amount="fmtMoney(l.amount)" />
              <template v-if="(l.kind === 'target' || l.kind === 'group') && targetOf(l.targetId)">
                <IconButton icon="pencil" sm :label="t('flow.editOf', { name: targetOf(l.targetId)!.name })" @click="editTarget(l.targetId)" />
              </template>
              <IconButton v-else-if="l.kind === 'transfer'" icon="pencil" sm :label="t('flow.editOf', { name: transferOf(l.transferId)?.name ?? '' })" @click="editTransfer(l.transferId)" />
              <Button v-else-if="l.peer && !l.peer.startsWith('in:') && l.peer !== pickedAccount.id" sm @click="select(l.peer)">{{ t('flow.see') }}</Button>
              <Button v-else-if="l.peer?.startsWith('in:')" sm @click="select(l.peer)">{{ t('flow.see') }}</Button>
            </div>
            <!-- what can be done to each target that sends here -->
            <template v-for="l in pickedAccount.in.filter((x) => (x.kind === 'target' || x.kind === 'group') && targetOf(x.targetId))" :key="`act-${l.key}`">
              <div class="btns" :data-target="l.targetId">
                <span class="hint" style="flex:1 1 100%">{{ targetOf(l.targetId)!.name }}</span>
                <Button v-if="adjustable(targetOf(l.targetId)!.kind)" sm @click="adjusting = targetOf(l.targetId)!">{{ t('flow.adjust') }}</Button>
                <Button v-if="['saving', 'invest'].includes(targetOf(l.targetId)!.kind)" sm @click="viewCalc(targetOf(l.targetId), l.amount)">{{ t('flow.calc') }}</Button>
                <Button v-if="sendKind(targetOf(l.targetId)!) && modeOf(targetOf(l.targetId)!) === 'amount'" sm icon="swap" data-testid="change-from" @click="changing = { kind: 'target', id: l.targetId! }">{{ t('flow.change.btn') }}</Button>
                <SmallLink v-if="KIND_PATH[targetOf(l.targetId)!.kind]" :to="KIND_PATH[targetOf(l.targetId)!.kind]!">{{ t('payroll.splitIn', { menu: labelOf(targetOf(l.targetId)!.kind) }).replace(/\s*→$/, '') }}</SmallLink>
              </div>
            </template>
            <span v-if="!pickedAccount.in.length" class="hint" data-testid="own-hint">{{ t('flow.acc.own') }}</span>
          </PanelSection>

          <PanelSection :title="t('flow.outgoing')" data-testid="acc-out">
            <template #right><b class="num">{{ fmtMoney(pickedAccount.outSum) }}</b></template>
            <div v-for="l in pickedAccount.out" :key="l.key" class="lrow2" data-testid="out-line" :data-kind="l.kind">
              <PanelRow plain :name="lineName(l, 'out')" :sub="lineSub(l, 'out')" :dot="mark(l.kind === 'outgo' ? 'spend' : l.kind === 'pool' ? 'in' : 'out')" :amount="fmtMoney(l.amount)" />
              <template v-if="l.kind === 'transfer'">
                <IconButton icon="pencil" sm :label="t('flow.editOf', { name: transferOf(l.transferId)?.name ?? '' })" @click="editTransfer(l.transferId)" />
                <IconButton icon="swap" sm :label="t('flow.change.title', { name: transferOf(l.transferId)?.name ?? '' })" @click="changing = { kind: 'transfer', id: l.transferId! }" />
              </template>
              <IconButton v-else-if="(l.kind === 'target' || l.kind === 'group') && l.kept" icon="pencil" sm :label="t('flow.editOf', { name: targetOf(l.targetId)?.name ?? '' })" @click="editTarget(l.targetId)" />
              <Button v-else-if="l.peer" sm @click="select(l.peer)">{{ t('flow.see') }}</Button>
            </div>
            <span v-if="!pickedAccount.out.length" class="hint">{{ t('flow.none') }}</span>
          </PanelSection>

          <PanelSection :title="pickedAccount.pay ? t('flow.kRest') : t('flow.leftHere')" data-testid="acc-left">
            <b class="num big" data-testid="left-here" :style="{ color: pickedAccount.left < 0 ? 'var(--warn-ink)' : 'var(--rest-ink)' }">{{ fmtMoney(pickedAccount.left) }}</b>
            <span v-if="pickedAccount.pay" class="hint">{{ f.rest.to ? t('mf.restTo', { name: titleOf(f.rest.to) }) : t('payroll.leftoverNote') }}</span>
            <span v-if="pickedAccount.in.some((l) => l.apart)" class="hint">{{ t('mf.apartNote') }}</span>
            <span v-if="actualOut" class="hint num" data-testid="left-actual">{{ t(actualOut > 0 ? 'flow.leftActualMore' : 'flow.leftActualLess', { amount: fmtMoney(Math.abs(actualOut)) }) }}</span>
          </PanelSection>

          <!-- R-4: 나가는 만큼, line by line -->
          <PanelSection v-if="pickedAccount.needed" :title="t('mf.neededTitle', { name: targetOf(pickedAccount.needed.targetId)?.name ?? '' })" data-testid="needed">
            <template #right><b class="num">{{ fmtMoney(pickedAccount.needed.total) }}</b></template>
            <div><PanelRow v-for="l in pickedAccount.needed.lines" :key="l.key" plain data-testid="needed-line" :data-kind="l.kind" :name="neededName(l)" :sub="l.kind === 'outgo' ? (l.outgo ? t('mf.need.share') : t('mf.need.noCharge')) : ''" :dot="mark(l.kind === 'fx' || l.kind === 'round' ? 'out' : 'spend')" :amount="fmtMoney(l.amount)" /></div>
            <span class="hint">{{ t('flow.modeHint.outgo') }}</span>
          </PanelSection>

          <PanelSection v-if="pickedAccount.deposits.length" :title="t('mf.deposits')">
            <div v-for="id in pickedAccount.deposits" :key="id" class="lrow2">
              <PanelRow plain :name="store.outgoCards.find((c) => c.id === id)?.name ?? ''" :sub="t('flow.oc.kind.deposit')" dot="var(--c-none)" amount="" />
              <IconButton icon="pencil" sm :label="t('flow.oc.edit', { name: store.outgoCards.find((c) => c.id === id)?.name ?? '' })" @click="editOutgo(id)" />
            </div>
          </PanelSection>

          <PanelSection v-if="forecast" :title="t('flow.forecast')">
            <template v-if="forecast.last" #right><span class="hint num">{{ t('flow.forecastLast', { date: fmtDate(forecast.last.date), amount: fmtMoney(forecast.last.amount) }) }}</span></template>
            <span v-if="!forecast.bars.length" class="hint">{{ t('flow.forecastNone') }}</span>
            <MiniBars v-else :bars="forecast.bars" :label="forecast.bars.map((b) => b.tip).join(', ')" />
          </PanelSection>

          <div class="btns abtns" data-testid="acc-actions">
            <template v-if="pickedAccount.pay">
              <Button sm kind="pri" data-testid="edit-pay" @click="payOpen = true">{{ t('flow.tryPay') }}</Button>
              <Button sm @click="calc = { kind: 'leftover', name: t('payroll.leftoverName'), amount: f.rest.amount }">{{ t('flow.calc') }}</Button>
              <Button sm @click="splitOpen = true">{{ t('flow.split') }}</Button>
            </template>
            <Button v-if="accountOf(pickedAccount)" sm icon="pencil" @click="accEdit = accountOf(pickedAccount)!">{{ t('payroll.editAccount') }}</Button>
            <Button v-if="pickedAccount.accountId" sm icon="doc" @click="accView = pickedAccount.accountId">{{ t('flow.openAccount') }}</Button>
            <Button v-if="!pickedAccount.pay && pickedAccount.accountId" sm icon="plus" data-testid="add-target-to" @click="targetEdit = { initial: null, accountId: pickedAccount.accountId }">{{ t('flow.acc.addTargetLabel', { name: accTitle(pickedAccount) }) }}</Button>
            <Button sm icon="plus" data-testid="add-outgo" @click="outgoEdit = { initial: null, source: sourceOfAccount(pickedAccount) }">{{ t('flow.acc.addOutgoLabel', { name: accTitle(pickedAccount) }) }}</Button>
            <Button sm icon="swap" data-testid="send-on" @click="sendFrom = pickedAccount.pay || !pickedAccount.accountId ? 'pay' : pickedAccount.accountId">{{ t('flow.sendOn') }}</Button>
            <Button v-if="remainderTarget && f.rest.to === pickedAccount.id" sm @click="splitOpen = true">{{ t('flow.split') }}</Button>
          </div>
        </template>

        <!-- ===== an outgo card ===== -->
        <template v-else-if="pickedOutgo">
          <PanelSection :title="t(`mf.okind.${pickedOutgo.kind}`)" data-testid="outgo-box">
            <template #right><span class="hint num" data-testid="outgo-date">{{ pickedOutgo.kind === 'bill' ? t('flow.bill.on', { date: dateLabel(pickedOutgo.date, f.period) }) : t('flow.oc.on', { name: titleOf(pickedOutgo.account) }) }}</span></template>
            <b class="num big" style="color:var(--out-ink)">{{ fmtMoney(pickedOutgo.amount) }}</b>
            <div><PanelRow v-for="(i, n) in pickedOutgo.items" :key="`${i.id}:${n}`" plain data-testid="outgo-item" :data-type="i.type" :name="i.name" :sub="[itemType(i.type), dateLabel(i.date, f.period), i.actual !== undefined && i.actual !== i.amount ? t('mf.actualWas', { amount: fmtMoney(i.actual) }) : '', i.noAccount ? t('mf.noPayAccount') : ''].filter(Boolean).join(' · ')" :dot="mark('spend')" :amount="fmtMoney(i.amount)" /></div>
            <span v-if="!pickedOutgo.items.length" class="hint">{{ t('flow.oc.none') }}</span>
          </PanelSection>
          <!-- R-3: an item the user put here that is counted in another card: said, never ₩0 -->
          <PanelSection v-if="pickedOutgo.moved.length" :title="t('mf.movedTitle')" data-testid="moved">
            <div v-for="m in pickedOutgo.moved" :key="`${m.type}:${m.id}`" class="lrow2" data-testid="moved-item" :data-where="m.where">
              <PanelRow plain :name="itemName(m.type, m.id)" :sub="t('mf.movedTo', { name: titleOf(m.where) })" dot="var(--c-none)" :amount="fmtMoney(m.amount)" />
              <Button sm @click="select(m.where)">{{ t('flow.see') }}</Button>
            </div>
            <span class="hint">{{ t('mf.movedNote') }}</span>
          </PanelSection>
          <PanelSection :title="t('flow.bill.who')">
            <span class="hint" data-testid="outgo-who">{{ carrierOf(pickedOutgo.accountId) ? t('flow.bill.by', { name: carrierOf(pickedOutgo.accountId) }) : pickedOutgo.account === f.pay ? t('flow.bill.apart', { pay: payName }) : t('mf.ownMoney', { name: titleOf(pickedOutgo.account) }) }}</span>
          </PanelSection>
          <div class="btns abtns">
            <Button v-if="pickedOutgo.kind === 'user'" sm icon="pencil" data-testid="edit-outgo" @click="editOutgo(pickedOutgo.outgoId)">{{ t('flow.edit') }}</Button>
            <template v-if="pickedOutgo.kind === 'bill' && store.cards.find((c) => c.id === pickedOutgo!.cardId)">
              <Button sm icon="pencil" @click="cardEdit = store.cards.find((c) => c.id === pickedOutgo!.cardId)!">{{ t('mf.editCard') }}</Button>
              <Button sm icon="swap" data-testid="card-pay-change" @click="cardPay = pickedOutgo.cardId!">{{ t('flow.cardPay.change') }}</Button>
            </template>
            <SmallLink v-if="pickedOutgo.kind === 'subs' || pickedOutgo.kind === 'bill'" to="/spend/subs">{{ t('mf.goSubs') }}</SmallLink>
            <SmallLink v-if="pickedOutgo.kind === 'living'" to="/living">{{ t('payroll.openLiving') }}</SmallLink>
            <SmallLink v-if="pickedOutgo.kind === 'spend'" to="/spend/general">{{ t('flow.spendLink') }}</SmallLink>
            <Button sm icon="swap" @click="select(pickedOutgo.account)">{{ t('mf.seeOf', { name: titleOf(pickedOutgo.account) }) }}</Button>
          </div>
        </template>

        <template #foot><span class="hint" style="flex:1 1 100%">{{ t('mf.boxFoot') }}</span></template>
      </InfoPanel>
    </div>

    <!-- dialogs -->
    <TargetEditor v-if="targetEdit" :key="targetEdit.initial?.id ?? `new-${targetEdit.accountId ?? ''}`" :initial="targetEdit.initial" :account-id="targetEdit.accountId" :ym="ym" @close="targetEdit = null" />
    <PhaseEditor v-if="phaseEdit" :key="phaseEdit.initial?.id ?? 'new'" :initial="phaseEdit.initial" :ym="ym" @close="phaseEdit = null" />
    <SplitDialog v-if="splitOpen" :remainder="f.rest.amount" @close="splitOpen = false" />
    <AdjustDialog v-if="adjusting" :key="`${adjusting.id}-${ym}`" :target="adjusting" :ym="ym" :pay="f.totals.in" @close="adjusting = null" />
    <CalcDialog v-if="calc" :kind="calc.kind" :name="calc.name" :amount="calc.amount" :ym="ym" :pay="f.totals.in" @close="calc = null" @pay="calc = null; payOpen = true" />
    <PayTryDialog v-if="payOpen" :pay="f.totals.in" :income="f.money.income.total" @close="payOpen = false" @apply="(v) => { payTry = v === f.money.income.total ? null : v; payOpen = false }" />
    <AccountEditor v-if="accEdit !== undefined" :key="accEdit?.id ?? 'new'" :initial="accEdit" @close="accEdit = undefined" />
    <AccountSheet v-if="accView" :account-id="accView" @close="accView = null" @edit="accEdit = store.accounts.find((a) => a.id === accView) ?? undefined; accView = null" @add-transfer="(id) => { xferEdit = { initial: null, fromId: id }; accView = null }" />
    <CardEditor v-if="cardEdit !== undefined" :key="cardEdit?.id ?? 'new'" :initial="cardEdit" @close="cardEdit = undefined" />
    <TransferEditor v-if="xferEdit" :key="xferEdit.initial?.id ?? `new-${xferEdit.fromId ?? ''}`" :initial="xferEdit.initial" :from-id="xferEdit.fromId" @close="xferEdit = null" />
    <SendDialog v-if="sendFrom" :key="`send-${sendFrom}`" :from-id="sendFrom" :ym="ym" :pay-name="payName" @close="sendFrom = null" />
    <OutgoCardEditor v-if="outgoEdit" :key="outgoEdit.initial?.id ?? `new-${outgoEdit.source?.accountId ?? outgoEdit.source?.income ?? ''}`" :initial="outgoEdit.initial" :source="outgoEdit.source" @close="outgoEdit = null" />
    <ChangeFromDialog v-if="changing" :kind="changing.kind" :id="changing.id" :ym="ym" :pay-name="payName" @close="changing = null" @done="changing = null; pick = null" />
    <PickAccountDialog v-if="pickFor" :target-id="pickFor" :ym="ym" @close="pickFor = null" @new-account="newAccount" />
    <LinkDialog v-if="linkOpen" @close="linkOpen = false" @new-account="newAccount" />
    <CardPayDialog v-if="cardPay" :card-id="cardPay" @close="cardPay = null" />
  </main>
</template>

<style scoped>
.big{font-size:24px;font-weight:800;letter-spacing:-.02em}
/* a box line with its own buttons on the right */
.lrow2{display:flex;align-items:center;gap:6px}
.lrow2 > :first-child{flex:1;min-width:0}
.btns{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
/* the box's buttons: under its sections, left aligned */
.abtns{padding:14px 16px;border-bottom:1px solid var(--pale)}
</style>
