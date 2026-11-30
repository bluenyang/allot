<script lang="ts">
// The tab of a page that is made again while it is on screen, for the page that takes its place (see `takeTab` below).
let handedTab: string | null = null
</script>

<script setup lang="ts">
// 돈의 흐름 (spec 019 S-11, S-12, S-14; canvas NextFlow): it takes the place of 월급 분배 (Payroll.vue, spec 010–018) and
// keeps every input and view it had (S-12's table). The head: the month (‹ month ›, the phase starts marked), the month's
// phase chip, '+ 통장' and '+ 보내기'. Three KPIs (in, sent, left over with 보내고 남음 · 이 달 지출), the ratio bar, and
// the ribbon map (`flowAt` → `layoutSankey`): the pay account → the targets → where the money goes next (the bills of a
// paying account, the regular transfers). A card opens its detail in the info box on the right (FlowBox: shows only);
// every change is a big dialog — the target, phase, remainder split, take-home try, month adjustment, how it is worked
// out, account (two steps), card, regular transfer and the account link. Under the map, underline tabs hold what the
// canvas has no place for (S-12, PM): 통장·카드 (the accounts and cards tables), 생활비 구성, 분배 설정.
// On a phone the map is a list and a chosen card's box is a bottom sheet.
// `/pay?tab=…` comes here (router.ts): accounts → the 통장·카드 tab; sim and phases → the map.
// Every change goes to the API first (useEditor / the store writers). The phase number is automatic (phaseNumbers); the
// stored phase `label` is never shown or edited here and is sent back as it was.
import { t, tl } from '../i18n'
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SubTabs from '../components/SubTabs.vue'
import EditSheet from '../components/EditSheet.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import MoneyInput from '../components/MoneyInput.vue'
import AccountEditor from '../components/AccountEditor.vue'
import AccountSheet from '../components/AccountSheet.vue'
import TransferEditor from '../components/TransferEditor.vue'
import SendEditor from '../components/SendEditor.vue'
import IconPicker from '../components/ui/IconPicker.vue'
import CardEditor from '../components/CardEditor.vue'
import BudgetAdjustEditor from '../components/BudgetAdjustEditor.vue'
import FlowBox from '../components/FlowBox.vue'
import Sheet from '../components/Sheet.vue'
import Icon from '../components/Icon.vue'
import Select from '../components/Select.vue'
import Seg from '../components/Seg.vue'
import MonthField from '../components/ui/MonthField.vue'
import MonthPeriod from '../components/MonthPeriod.vue'
import KpiRow from '../components/ui/KpiRow.vue'
import KpiTile from '../components/ui/KpiTile.vue'
import RatioBar, { type RatioPart } from '../components/ui/RatioBar.vue'
import { ink, mark, phaseColors, soft, type Tone } from '../components/ui/tone'
import { vTip } from '../lib/tooltip'
import { pctOf } from '../lib/budget-page'
import { fmtMoney } from '../lib/display'
import { manLegend, moneyShort, shareText } from '../lib/format'
import { deleteItem, saveBatch, saveItem, saveSettings, sessionScope, store } from '../lib/store'
import { accountIcon, targetDefault } from '../lib/icon-pick'
import { alongOps, cardCarrierOps, mergeKept, targetToTransfers, transferToTarget } from '../lib/send-change'
import { accountMonthIn, bankLine, unlinkedTargets } from '../lib/accounts'
import { useEditor } from '../lib/useEditor'
import { allocColor } from '../lib/colors'
import { usageLabel } from '../lib/labels'
import { addYm, alongCarriers, canSendAlong, drawnOf, flowAt, groupAt, livingAt, monthMoney, phaseAt, phaseNumbers, splitOf, splitRemainder, ymLabel, type FlowNode } from '../lib/calc'
import { layoutSankey } from '../lib/sankey'
import { accName, dayOf, look as lookOf, payNameOf, type FlowPick } from '../lib/flow-look'
import { monthKey, thisMonthKey, thisYm } from '../lib/month'
import type { Account, AccountTransfer, AllocationKind, AllocationTarget, BudgetGroup, Card, Phase, Settings, TargetAmountMode } from '../data/types'

// ---------- the tab under the map (S-12) ----------
const TAB_IDS = ['accounts', 'living', 'settings']
const tab = ref('accounts')
const tabs = computed(() => [
  { id: 'accounts', label: t('flow.tabs.accounts'), icon: 'money' },
  { id: 'living', label: t('flow.tabs.living'), icon: 'living' },
  { id: 'settings', label: t('flow.tabs.settings'), icon: 'settings' },
])
// Saving the basis card's first day of use, or deleting the basis card, on the 통장·카드 tab changes what a month is, and
// the shell then makes the kept pages again (spec 018 A-6, A-24) — this one too, under the user's hands. The page that
// takes its place opens on the tab the user was on (A-41, kept from 월급 분배).
let onScreen = true
function takeTab() {
  onScreen = true
  if (handedTab) tab.value = handedTab
  handedTab = null
}
takeTab()
onActivated(takeTab)
onDeactivated(() => { onScreen = false })
onUnmounted(() => { handedTab = null })
watch([monthKey, thisMonthKey], () => { if (onScreen) handedTab = tab.value }, { flush: 'sync' })
// the tab a link names: it wins over a tab handed over
const route = useRoute()
function tabFromQuery() {
  if (route.path !== '/flow') return // a KeepAlive page also sees the routes of other pages
  const q = route.query.tab
  const id = Array.isArray(q) ? q[0] : q
  if (typeof id === 'string' && TAB_IDS.includes(id)) tab.value = id
}
tabFromQuery()
onActivated(tabFromQuery)
watch(() => route.query.tab, tabFromQuery)

// ---------- the month ----------
const now = thisYm()
const ym = ref(now)
const ymModel = computed({ get: () => ym.value, set: (v: string) => { if (v) ym.value = v } })
// 현황's links carry the month 현황 shows (the shared `view.ym`) as `?ym=YYYY-MM`: 돈의 흐름 opens on it, as the old
// /pay?tab=sim kept the month (spec 019 S-12, S-13). Without it the map starts at this month.
function ymFromQuery() {
  if (route.path !== '/flow') return
  const q = Array.isArray(route.query.ym) ? route.query.ym[0] : route.query.ym
  if (typeof q === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(q)) ym.value = q
}
ymFromQuery()
onActivated(ymFromQuery)
watch(() => route.query.ym, ymFromQuery)
const numbers = computed(() => phaseNumbers(store.phases))
const phaseMarks = computed(() => Object.fromEntries(store.phases.map((p) => [p.from, t('flow.phaseMark', { n: numbers.value[p.id] ?? 0 })])))
const phase = computed(() => phaseAt(store.phases, ym.value))
const chipText = computed(() => (phase.value ? t('flow.phaseChip', { n: numbers.value[phase.value.id] ?? 0, name: phase.value.name }) : ''))
/** A take-home value tried on this screen only (never saved); null = what comes in that month. */
const payTry = ref<number | null>(null)
const monthIncome = computed(() => monthMoney(store, ym.value).income.total)
const pay = computed(() => payTry.value ?? monthIncome.value)
const flow = computed(() => flowAt(store, ym.value, payTry.value === null ? {} : { pay: payTry.value }))
const dist = computed(() => flow.value.dist)
const look = (n: FlowNode) => lookOf(n, flow.value)
const payName = computed(() => payNameOf(flow.value))

// ---------- KPIs and the bar ----------
const inCount = computed(() => flow.value.income.rows.filter((r) => r.used !== 0).length + flow.value.income.extras.length)
const outCount = computed(() => flow.value.nodes.filter((n) => n.kind === 'target' && n.targetKind !== 'remainder' && n.amount > 0).length)
const CATS = ['living', 'spend', 'saving', 'invest', 'rest'] as const
/** A part of a 돈의 흐름 bar: the legend shows its amount in 만 and its share (kit NextFlow `.klegend`), the tooltip the whole won. */
const catPart = (k: (typeof CATS)[number], value: number): RatioPart => ({ label: t(`flow.cat.${k}`), amount: manLegend(value), value, tone: k as Tone, tip: t('flow.barTip', { name: t(`flow.cat.${k}`), amount: fmtMoney(value) }) })
const barParts = computed<RatioPart[]>(() => CATS.map((k) => catPart(k, flow.value.parts[k])))
const barAria = computed(() => barParts.value.filter((p) => p.value > 0).map((p) => p.tip).join(', '))

// ---------- the map ----------
const phone = ref(false)
const mq = window.matchMedia('(max-width: 760px)')
const onMq = () => { phone.value = mq.matches }
onMq()
const mapEl = ref<HTMLElement | null>(null)
const mapW = ref(690)
let ro: ResizeObserver | undefined
onMounted(() => {
  mq.addEventListener('change', onMq)
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => { if (mapEl.value) mapW.value = mapEl.value.clientWidth || mapW.value })
    watch(mapEl, (el) => { ro!.disconnect(); if (el) { ro!.observe(el); mapW.value = el.clientWidth || mapW.value } }, { immediate: true })
  }
})
onBeforeUnmount(() => { mq.removeEventListener('change', onMq); ro?.disconnect() })
// what the map draws (S-17, S-18): not the targets with nothing this month, not the money kept in the pay account
const drawn = computed(() => drawnOf(flow.value))
const keptSum = computed(() => drawn.value.kept.reduce((a, n) => a + n.amount, 0))
const layout = computed(() => layoutSankey(drawn.value.nodes, drawn.value.links, { width: mapW.value, nodeH: 84 }))
const col1X = computed(() => layout.value.rects.find((r) => r.col === 1)?.x ?? 160)
const nodeOf = (id: string) => flow.value.nodes.find((n) => n.id === id)!
/**
 * rc2-8b (the user's rule: amounts are never cut): a card's amount line keeps its size while it fits the card's width
 * and gets smaller when it would not (a long amount in the narrow third column); the width it may take is the card's
 * less its padding, border and icon. 0.62em a character is the widest the app's tabular figures and '₩' take.
 */
function fitPx(base: number, r: { id: string; w: number }, text: string) {
  const room = r.w - 26 - (r.id === 'pay' ? 0 : 44)
  return Math.max(11, Math.min(base, Math.floor(room / (text.length * 0.62))))
}
/** The cards whose name ends in '…' (two lines at most, rc2-8b): their name gets the drawn tooltip with the whole name. */
const cutNames = ref<Set<string>>(new Set())
function measureNames() {
  const el = mapEl.value
  if (!el) return
  const cut = new Set<string>()
  for (const n of el.querySelectorAll<HTMLElement>('.node .nname')) {
    if (n.scrollHeight > n.clientHeight + 1) cut.add(n.closest<HTMLElement>('.node')!.dataset.node!)
  }
  if (cut.size !== cutNames.value.size || [...cut].some((x) => !cutNames.value.has(x))) cutNames.value = cut
}
watch([layout, mapEl], () => { void nextTick(measureNames) }, { immediate: true })
const toneOfLink = (to: string) => flow.value.links.find((l) => l.to === to)?.tone ?? 'out'
const mapAria = computed(() => t('flow.mapAria', { name: payName.value, amount: fmtMoney(flow.value.totals.in), n: outCount.value }))
/** A card's chain back to the pay card: the ribbons drawn strong while it is chosen. */
const chain = computed(() => {
  const p = pick.value
  if (!p || !('node' in p)) return null
  const set = new Set<string>()
  let cur: string | undefined = p.node
  while (cur) {
    const l = flow.value.links.find((x) => x.to === cur)
    if (!l) break
    set.add(`${l.from}>${l.to}`)
    cur = l.from
  }
  for (const l of flow.value.links) if (l.from === p.node) set.add(`${l.from}>${l.to}`)
  return set
})
const ribbonTip = (from: string, to: string, amount: number) => t('flow.ribbon', { from: look(nodeOf(from)).title, to: look(nodeOf(to)).title, amount: fmtMoney(amount) })
/** The small word at a card's top right: what the subscription account added, or the day it moves on. */
function badge(n: FlowNode) {
  if (n.kind === 'pay') return t('flow.day', { n: dayOf(n.date) })
  if (n.addedSpend) return t('flow.addedSpend', { amount: moneyShort(n.addedSpend) })
  return n.date ? t('flow.day', { n: dayOf(n.date) }) : ''
}
/** The phone list: the pay card, then each target with the cards that follow it. */
const phoneRows = computed(() => drawn.value.nodes.filter((n) => n.col === 1).map((n) => ({ n, next: drawn.value.links.filter((l) => l.from === n.id).map((l) => nodeOf(l.to)) })))
const payNext = computed(() => drawn.value.links.filter((l) => l.from === 'pay' && nodeOf(l.to).col === 2).map((l) => nodeOf(l.to)))

// ---------- the box ----------
const pick = ref<FlowPick>(null)
const select = (p: FlowPick) => { pick.value = p }
const sheetOpen = computed({ get: () => phone.value && pick.value !== null, set: (o: boolean) => { if (!o) pick.value = null } })
const sheetTitle = computed(() => {
  const p = pick.value
  if (!p) return ''
  if ('phase' in p) return store.phases.find((x) => x.id === p.phase)?.name ?? ''
  const n = flow.value.nodes.find((x) => x.id === p.node)
  return n ? look(n).title : ''
})
// a card that is gone (deleted, or not in the month looked at) closes the box
watch(flow, (f) => { const p = pick.value; if (p && 'node' in p && !f.nodes.some((n) => n.id === p.node)) pick.value = null })
watch(() => store.phases, (ps) => { const p = pick.value; if (p && 'phase' in p && !ps.some((x) => x.id === p.phase)) pick.value = null })
function goMonth(m: string) { ym.value = m; pick.value = null }

// ---------- editors (S-12: every input of 월급 분배) ----------
const isGroup = (k: AllocationKind | 'leftover'): k is BudgetGroup => k === 'saving' || k === 'invest'
const MENUS: Partial<Record<AllocationKind, { key: 'menuLiving' | 'menuSubs' | 'menuSaving' | 'menuInvest'; to: string }>> = {
  living: { key: 'menuLiving', to: '/living' }, subscriptions: { key: 'menuSubs', to: '/spend/subs' }, saving: { key: 'menuSaving', to: '/saving' }, invest: { key: 'menuInvest', to: '/invest' },
}
const menuOf = (k: AllocationKind) => { const m = MENUS[k]; return m ? { label: t(`payroll.${m.key}`), to: m.to } : null }
// a fixed target in the 나가는 만큼 mode has no phase amount to set (S-15): its saved amounts stay as they are
const amountTargets = computed(() => store.targets.filter((x) => (x.kind === 'fixed' && x.amountMode !== 'outgo') || (isGroup(x.kind) && splitOf(x.kind, store.settings) === 'ratio')))
const itemSumTargets = computed(() => store.targets.filter((x) => isGroup(x.kind) && splitOf(x.kind, store.settings) === 'amount'))

const YM = /^\d{4}-(0[1-9]|1[0-2])$/
const phaseEd = useEditor(
  'phases',
  () => ({ id: '', label: '', name: '', from: ym.value, to: null, amounts: {}, note: '' }),
  (p) => {
    // An emptied amount field means 0, as the number field did.
    for (const k of Object.keys(p.amounts)) if (typeof p.amounts[k] !== 'number') p.amounts[k] = 0
    return !p.name.trim() ? t('payroll.needPhaseName')
      : !YM.test(p.from) ? t('payroll.needStart')
      : p.to !== null && (!YM.test(p.to) || p.to < p.from) ? t('payroll.endAfterStart')
      : null
  },
)
// the month field gives '' for "no end"; the API wants null.
const phaseTo = computed({
  get: () => phaseEd.item.value?.to ?? '',
  set: (v: string) => { if (phaseEd.item.value) phaseEd.item.value.to = v || null },
})
const phaseAmount = (id: string) => (phaseEd.item.value!.amounts[id] ?? 0) as number | ''
const setPhaseAmount = (id: string, v: number | '' | null) => { phaseEd.item.value!.amounts[id] = (v ?? '') as number }
const phasePreview = computed(() => {
  const p = phaseEd.item.value
  if (!p) return null
  const ymP = YM.test(p.from) ? p.from : now
  const draft = { ...p, to: p.to, amounts: Object.fromEntries(Object.entries(p.amounts).map(([k, v]) => [k, Number(v) || 0])) }
  // The same month's spendings as the real distribution: the preview differs only by the draft phase.
  const f = flowAt({ ...store, phases: [{ ...draft, from: '0000-01', to: null }] }, ymP)
  const parts: RatioPart[] = CATS.map((k) => catPart(k, f.parts[k]))
  const d = f.dist
  const note = d.remainderTarget ? `${d.remainderTarget.name} ${fmtMoney(d.remainder)}` : `${d.remainder < 0 ? t('payroll.leftoverShort') : t('payroll.leftoverName')} ${fmtMoney(Math.abs(d.remainder))}`
  return { ym: ymP, parts, note }
})
function editPhase(id: string) { phaseEd.open(store.phases.find((p) => p.id === id)) }
// S-17: the phase editor opens the targets with an amount in that phase (a new phase: in the phase of the month looked
// at); the others wait behind '+ 이 구간에 넣기' — each one still takes and keeps its amount the same way once opened
const phaseShown = ref<Set<string>>(new Set())
const phaseAddOpen = ref(false)
watch(() => phaseEd.item.value?.id ?? (phaseEd.item.value ? '' : null), (id) => {
  phaseAddOpen.value = false
  const p = phaseEd.item.value
  if (id === null || !p) return
  const base: Phase | null = id ? p : phaseAt(store.phases, ym.value)
  phaseShown.value = new Set(amountTargets.value.filter((tg) => (base?.amounts[tg.id] ?? 0) !== 0).map((tg) => tg.id))
}, { immediate: true })
const shownAmountTargets = computed(() => amountTargets.value.filter((tg) => phaseShown.value.has(tg.id)))
const hiddenAmountTargets = computed(() => amountTargets.value.filter((tg) => !phaseShown.value.has(tg.id)))
function showPhaseTarget(id: string) {
  phaseShown.value = new Set([...phaseShown.value, id])
  if (!hiddenAmountTargets.value.length) phaseAddOpen.value = false
}

const splitEd = useEditor('remainderSplit', () => ({ id: '', name: '', code: '', ratio: 0 }),
  (x) => (!x.name.trim() ? t('payroll.needItemName') : x.ratio < 0 || x.ratio > 1 ? t('payroll.ratioRange') : null))
/** The ratio field in percent; kept apart so a half-typed value is not rewritten while typing. */
const splitPct = ref<number | ''>(0)
/** The percent the field showed when it opened: the stored ratio stays as it is unless this text is edited. */
let splitPctShown: number | '' = 0
function openSplit(x?: (typeof store.remainderSplit)[number]) {
  splitList.value = false
  splitEd.open(x)
  splitPct.value = splitPctShown = Math.round((splitEd.item.value?.ratio ?? 0) * 10_000) / 100
}
async function saveSplit() {
  if (splitEd.item.value && splitPct.value !== splitPctShown) splitEd.item.value.ratio = (Number(splitPct.value) || 0) / 100
  await splitEd.save()
}
/** 여유 나누기: the list of split items in a big dialog (S-12: name, code, ratio, amount; add and edit; the 100% warning; no target). */
const splitList = ref(false)
const remainderTarget = computed(() => store.targets.find((x) => x.kind === 'remainder') ?? null)
const remainderName = computed(() => remainderTarget.value?.name ?? t('payroll.remainder'))
const split = computed(() => (dist.value.remainderTarget ? splitRemainder(dist.value.remainder, store.remainderSplit) : []))
const ratioSum = computed(() => Math.round(store.remainderSplit.reduce((a, x) => a + x.ratio, 0) * 100))

const KIND_IDS: AllocationKind[] = ['living', 'subscriptions', 'fixed', 'remainder', 'saving', 'invest']
const kindOf = (k: AllocationKind) => t(`payroll.kind.${k}`)
const targetEd = useEditor('targets', (): AllocationTarget => ({ id: '', name: '', kind: 'fixed', note: '', accountId: null, amountMode: 'amount', icon: null }),
  (x) => (!x.name.trim() ? t('payroll.needName') : null))
// The linked account: '' in the select is "not linked" (null); a target opened without the key keeps it absent until a pick.
const targetAccount = computed({
  get: () => targetEd.item.value?.accountId ?? '',
  set: (v: string) => { if (targetEd.item.value) targetEd.item.value.accountId = v || null },
})
const accountOpts = computed(() => [{ value: '', label: t('payroll.accountNone') }, ...store.accounts.map((a) => ({ value: a.id, label: a.name }))])
// A kind that only one target can have is marked when another target already has it. The option stays
// choosable: the server answers with the rule, as it always did.
const kindOption = (k: AllocationKind) =>
  k !== 'fixed' && store.targets.some((x) => x.kind === k && x.id !== targetEd.item.value?.id) ? t('payroll.kindExists', { kind: kindOf(k) }) : kindOf(k)
function editTarget(id: string) { targetEd.open(store.targets.find((x) => x.id === id)) }
// S-15: a fixed target's amount mode (left out = the phase's amount, as every target up to rc.2)
const MODES = computed(() => (['amount', 'outgo'] as const).map((id) => ({ id, label: t(`flow.mode.${id}`) })))
const targetMode = computed({
  get: (): TargetAmountMode => targetEd.item.value?.amountMode ?? 'amount',
  set: (v: TargetAmountMode) => { if (targetEd.item.value) targetEd.item.value.amountMode = v },
})
const targetIconModel = computed({
  get: () => targetEd.item.value?.icon ?? null,
  set: (v: string | null) => { if (targetEd.item.value) targetEd.item.value.icon = v },
})
// rc2-7b (S-16): the months a fixed target sends in; '' in the month field is no bound (null)
const targetFrom = computed({ get: () => targetEd.item.value?.fromYm ?? '', set: (v: string) => { if (targetEd.item.value) targetEd.item.value.fromYm = v || null } })
const targetStop = computed({ get: () => targetEd.item.value?.stopYm ?? '', set: (v: string) => { if (targetEd.item.value) targetEd.item.value.stopYm = v || null } })
const targetFallback = computed(() => { const x = targetEd.item.value; return x ? targetDefault(x, store.accounts.find((a) => a.id === x.accountId)?.group) : 'tag' as const })
// S-23 함께 보낼 것: a living, subscriptions or fixed target linked to an account chooses what it also sends there — the
// account's card bills and refills, its regular transfers out (this month's amounts shown). One target of an account
// carries each; picking one that another target has moves it (`alongOps`, one change set).
const alongAcc = computed(() => { const x = targetEd.item.value; return x && canSendAlong(x) && x.accountId && store.accounts.some((a) => a.id === x.accountId) ? x.accountId : null })
const alongMoney = computed(() => {
  const acc = alongAcc.value
  const p = acc ? flow.value.dist.payouts.find((x) => x.accountId === acc) : undefined
  return { card: p ? p.card + p.refill : 0, transfers: acc ? flow.value.transfers.filter((x) => x.transfer.fromAccountId === acc).reduce((a, x) => a + x.transfer.amount, 0) : 0 }
})
const alongOthers = computed(() => { const id = targetEd.item.value?.id; return alongCarriers(store.targets.filter((x) => x.id !== id), store.accounts, ym.value) })
const nameOfTarget = (id: string | undefined) => (id ? store.targets.find((x) => x.id === id)?.name ?? '' : '')
const cardTakenBy = computed(() => (alongAcc.value ? nameOfTarget(alongOthers.value.card.get(alongAcc.value)) : ''))
const xferTakenBy = computed(() => (alongAcc.value ? nameOfTarget(alongOthers.value.transfers.get(alongAcc.value)) : ''))
/** why the transfers cannot be chosen: this target or another of the account is 나가는 만큼, which counts them already */
const xferBlocked = computed(() => {
  const x = targetEd.item.value
  const acc = alongAcc.value
  if (!x || !acc) return ''
  if (x.kind === 'fixed' && x.amountMode === 'outgo') return t('flow.along.outgoSelf')
  const o = store.targets.find((y) => y.id !== x.id && y.kind === 'fixed' && y.amountMode === 'outgo' && y.accountId === acc)
  return o ? t('flow.along.outgoOther', { name: o.name }) : ''
})
function toggleAlong(k: 'sendsCardBills' | 'sendsTransfers') { const x = targetEd.item.value; if (x) x[k] = !x[k] }
async function saveTarget() {
  const x = targetEd.item.value
  if (!x) return
  const ops = x.name.trim() ? alongOps(store.targets, x) : []
  if (!ops.length) return targetEd.save()
  targetEd.busy.value = true
  try {
    await saveBatch(ops)
    targetEd.close()
  } catch (e) {
    targetEd.error.value = (e as Error).message
  } finally {
    targetEd.busy.value = false
  }
}
// rc2-8d, the card bill's and the subscription charges' box: the account a card's bills are paid from, changed in place
// (the card's paying account, saved as the card editor saves it; nothing else of the card changes)
const cardPayFor = ref<Card | null>(null)
const cardPayDraft = ref('')
const cardPayErr = ref('')
const cardPayBusy = ref(false)
const cardPayOpts = computed(() => [{ value: '', label: t('accounts.cardEditor.accountNone') }, ...store.accounts.map((a) => ({ value: a.id, label: a.name }))])
function openCardPay(cardId: string) {
  const c = store.cards.find((x) => x.id === cardId) ?? null
  cardPayFor.value = c
  cardPayDraft.value = c?.accountId ?? ''
  cardPayErr.value = ''
}
async function saveCardPay() {
  const c = cardPayFor.value
  if (!c) return
  if ((cardPayDraft.value || null) === c.accountId) { cardPayFor.value = null; return }
  cardPayBusy.value = true
  cardPayErr.value = ''
  try {
    await saveItem('cards', { ...c, accountId: cardPayDraft.value || null })
    cardPayFor.value = null
  } catch (e) {
    cardPayErr.value = (e as Error).message
  } finally {
    cardPayBusy.value = false
  }
}
// S-23, the card bill's box: which target of the account includes its card bills ('' = none, from the pay account)
const alongFor = ref<string | null>(null)
const alongDraft = ref('')
const alongErr = ref('')
const alongBusy = ref(false)
const alongChoices = computed(() => store.targets.filter((x) => canSendAlong(x) && x.accountId === alongFor.value))
const alongCardAmount = computed(() => { const p = flow.value.dist.payouts.find((x) => x.accountId === alongFor.value); return p ? p.card + p.refill : 0 })
function openAlong(accountId: string) {
  alongFor.value = accountId
  alongDraft.value = alongCarriers(store.targets, store.accounts, ym.value).card.get(accountId) ?? ''
  alongErr.value = ''
}
async function saveAlong() {
  const acc = alongFor.value
  if (!acc) return
  alongBusy.value = true
  alongErr.value = ''
  try {
    const ops = cardCarrierOps(store.targets, acc, alongDraft.value || null)
    if (ops.length) await saveBatch(ops)
    alongFor.value = null
  } catch (e) {
    alongErr.value = (e as Error).message
  } finally {
    alongBusy.value = false
  }
}

// the take-home tried on this screen (S-12 '실수령 시뮬레이션')
const payDlg = ref(false)
const payDraft = ref<number | ''>('')
function openPay() { payDraft.value = pay.value; payDlg.value = true }
function applyPay() {
  payTry.value = Number(payDraft.value) || 0
  if (payTry.value === monthIncome.value) payTry.value = null
  payDlg.value = false
}
// '조정' (spec 013 S-14) and '계산 보기'
const adjusting = ref<AllocationTarget | null>(null)
function openAdjust(id: string) { adjusting.value = store.targets.find((x) => x.id === id) ?? null }
interface ViewRow { name: string; kind: AllocationKind | 'leftover'; amount: number }
const view = ref<ViewRow | null>(null)
function openView(nodeId: string) {
  if (nodeId === 'pay') { view.value = { name: t('payroll.leftoverName'), kind: 'leftover', amount: dist.value.remainder }; return }
  const n = flow.value.nodes.find((x) => x.id === nodeId)
  if (n?.targetKind) view.value = { name: n.name ?? '', kind: n.targetKind, amount: n.amount }
}
const viewBody = computed(() => {
  const r = view.value
  if (!r) return null
  const x = monthMoney(store, ym.value).transfer
  const others = pay.value - dist.value.remainder
  if (r.kind === 'living') {
    const items = livingAt(store.livingItems, store.phases, ym.value).rows
    const formula = items.length ? items.map((x) => `${x.item.name} ${fmtMoney(x.amount)}`).join(' + ') : t('payroll.fLivingNone')
    return { formula, where: t('payroll.whereLiving'), go: t('payroll.openLiving') }
  }
  if (isGroup(r.kind)) {
    const g = groupAt(r.kind, store.accounts, store.phases, store.targets, store.settings, ym.value, store.monthAdjusts)
    const menu = t(r.kind === 'saving' ? 'payroll.menuSaving' : 'payroll.menuInvest')
    return {
      formula: g.mode === 'ratio' ? t('payroll.fGroupRatio', { total: fmtMoney(g.total) }) : t('payroll.fGroupAmount', { menu, n: g.rows.length }),
      where: t('payroll.whereGroup', { menu }),
      go: t(r.kind === 'saving' ? 'payroll.openSaving' : 'payroll.openInvest'),
    }
  }
  if (r.kind === 'subscriptions') {
    const unit = store.settings.subRound
    return { formula: unit > 1 ? t('payroll.fSubs', { needed: fmtMoney(x.needed), unit: fmtMoney(unit) }) : t('payroll.fSubsOff', { needed: fmtMoney(x.needed) }), where: t('payroll.whereSubs'), go: t('payroll.openSubs') }
  }
  return { formula: t('payroll.fRest', { pay: fmtMoney(pay.value), others: fmtMoney(others) }), where: t('payroll.whereRest'), go: t('payroll.openPay') }
})
const router = useRouter()
function viewGo() {
  const k = view.value?.kind
  view.value = null
  if (k === 'living' || k === 'subscriptions' || k === 'saving' || k === 'invest') void router.push(MENUS[k]!.to)
  else openPay()
}

// ---------- accounts, cards, transfers ----------
/** The account editor: undefined = closed, null = a new account. */
const accEdit = ref<Account | null | undefined>(undefined)
/** The account whose detail sheet is open. */
const accView = ref<string | null>(null)
/** 정기 이체 (spec 019 S-8): undefined = closed, null = a new one; `xferFrom` picks the account it leaves */
const xferEdit = ref<AccountTransfer | null | undefined>(undefined)
const xferFrom = ref<string | undefined>(undefined)
function addTransfer(fromId?: string) { xferFrom.value = fromId; xferEdit.value = null }
function editTransfer(id: string) { xferFrom.value = undefined; xferEdit.value = store.transfers.find((x) => x.id === id) ?? undefined }
function editFromSheet() {
  const a = store.accounts.find((x) => x.id === accView.value) ?? null
  accView.value = null
  accEdit.value = a
}
// The role chips' words (both languages) and the 0.1.6 chip 저축·투자, each with its pill colour; anything else is plain.
const ROLE_CLS = { roleIn: 'ok', roleFixed: 'warn', roleLiving: 'info', roleSaving: 'ok', roleInvest: 'info', roleSave: 'ok', roleEtc: 'mute' } as const
function roleCls(role: string) {
  for (const [k, cls] of Object.entries(ROLE_CLS)) if (tl('ko', `payroll.${k}` as never) === role || tl('en', `payroll.${k}` as never) === role) return cls
  return 'mute'
}
const nowDist = computed(() => monthMoney(store, now).dist)
/** This month's money into each account (the 이번 달 column). */
const accRows = computed(() => store.accounts.map((a) => ({ a, bank: bankLine(a), month: accountMonthIn(a, store, now, nowDist.value) })))
const unlinked = computed(() => unlinkedTargets(store.targets, store.accounts))
const cardEdit = ref<Card | null | undefined>(undefined)
const cardDay = (c: Card) => (c.billingDay ? t('accounts.cards.dayOf', { n: c.billingDay }) : t('accounts.cards.daySettings', { n: store.settings.billingDay }))

// 통장 연결: one select per target; saving writes the targets whose account changed.
const linkOpen = ref(false)
const linkDraft = ref<Record<string, string>>({})
const linkErr = ref('')
const linkBusy = ref(false)
const linkAmount = (id: string) => flow.value.nodes.find((n) => n.targetId === id)?.amount ?? 0
const linkOpts = computed(() => [{ value: '', label: t('accounts.link.none') }, ...store.accounts.map((a) => ({ value: a.id, label: a.name }))])
function openLink() {
  linkDraft.value = Object.fromEntries(store.targets.map((x) => [x.id, x.accountId ?? '']))
  linkErr.value = ''
  linkOpen.value = true
}
async function saveLink() {
  const scope = sessionScope()
  linkBusy.value = true
  linkErr.value = ''
  try {
    for (const tg of [...store.targets]) {
      if (!scope.alive()) return
      const next = linkDraft.value[tg.id] || null
      if (next !== (tg.accountId ?? null)) await saveItem('targets', { ...tg, accountId: next })
    }
    linkOpen.value = false
  } catch (e) {
    linkErr.value = (e as Error).message
  } finally {
    linkBusy.value = false
  }
}
function linkNewAccount() {
  linkOpen.value = false
  pickFor.value = null
  accEdit.value = null
}
// 통장 고르기 for one target (canvas NextFlowLink): the accounts as choices, '연결 안 함', and a new account.
const pickFor = ref<AllocationTarget | null>(null)
const pickDraft = ref('')
const pickErr = ref('')
const pickBusy = ref(false)
function openPick(targetId: string) {
  pickFor.value = store.targets.find((x) => x.id === targetId) ?? null
  pickDraft.value = pickFor.value?.accountId ?? ''
  pickErr.value = ''
}
async function savePick() {
  const tg = pickFor.value
  if (!tg) return
  pickBusy.value = true
  pickErr.value = ''
  try {
    if ((pickDraft.value || null) !== (tg.accountId ?? null)) await saveItem('targets', { ...tg, accountId: pickDraft.value || null })
    pickFor.value = null
  } catch (e) {
    pickErr.value = (e as Error).message
  } finally {
    pickBusy.value = false
  }
}

// ---------- 보내기, 보내는 통장 바꾸기, 여유로 합치기 (S-15, S-16, S-18) ----------
/** 새로 보내기: undefined = closed; 'pay' or an account id = the account it leaves */
const sendFrom = ref<string | undefined>(undefined)
function openSend(fromId?: string) { sendFrom.value = fromId ?? 'pay' }
const payAcc = computed(() => flow.value.payAccountId)
/** The card whose sending account changes (S-16): a target or a regular transfer. */
const changing = ref<{ kind: 'target' | 'transfer'; id: string } | null>(null)
const changeTo = ref('')
const changeErr = ref('')
const changeBusy = ref(false)
function openChange(kind: 'target' | 'transfer', id: string) {
  changing.value = { kind, id }
  changeTo.value = ''
  changeErr.value = ''
}
const changeTarget = computed(() => (changing.value?.kind === 'target' ? store.targets.find((x) => x.id === changing.value!.id) ?? null : null))
const changeTransfer = computed(() => (changing.value?.kind === 'transfer' ? store.transfers.find((x) => x.id === changing.value!.id) ?? null : null))
const changeName = computed(() => changeTarget.value?.name ?? changeTransfer.value?.name ?? '')
const changeOpts = computed(() => {
  const pick = { value: '', label: t('flow.send.pick') }
  if (changeTarget.value) return [pick, ...store.accounts.filter((a) => a.id !== changeTarget.value!.accountId && a.id !== payAcc.value).map((a) => ({ value: a.id, label: a.name }))]
  const x = changeTransfer.value
  if (!x) return [pick]
  return [pick, { value: 'pay', label: payName.value }, ...store.accounts.filter((a) => a.id !== x.toAccountId && a.id !== payAcc.value).map((a) => ({ value: a.id, label: a.name }))]
})
/** A line of the plan: plain text, or one regular transfer made (a run of months with one amount). */
interface PlanLine { text: string; run?: true }
/**
 * What the change does, said before it is made, and the changes themselves (one change set; `src/lib/send-change.ts`):
 * nothing before the month looked at moves, and every amount from it on is kept (rc2-7b). `why` when it cannot.
 */
const changePlan = computed((): { lines: PlanLine[]; why?: string; run?: () => Promise<unknown> } => {
  const to = changeTo.value
  const tg = changeTarget.value
  const m = ymLabel(ym.value)
  const why = (k: string) => (k === 'notFixed' ? t('flow.change.notFixed', { kind: tg ? t(`payroll.kind.${tg.kind}`) : '' })
    : k === 'noAccount' ? t('flow.unlinkedText') : t(`flow.change.${k}` as 'flow.change.same', { ym: m }))
  if (tg) {
    // the reasons that do not depend on the account picked are said at once
    const probe = targetToTransfers(store, tg, to || '-', ym.value)
    if (probe.why) return { lines: [], why: why(probe.why) }
    if (!to) return { lines: [] }
    const runs = probe.runs!
    // S-23 (review rc2-r5 F-2): what it also sent to its account — the transfers go on in the runs; the card bills go from
    // the pay account again (or with the next target that chose them), money already off the left over
    const along = flow.value.dist.rows.find((r) => r.key === tg.id)?.along
    const cardBy = along?.card ? alongCarriers(store.targets.map((x) => (x.id === tg.id ? { ...x, stopYm: ym.value } : x)), store.accounts, ym.value).card.get(tg.accountId!) : undefined
    return {
      lines: [
        { text: t('flow.change.fromMonth', { ym: m }) },
        { text: t('flow.change.toTransfer', { n: runs.length, from: accName(to), to: accName(tg.accountId), day: store.settings.transferDay }) },
        ...runs.map((r): PlanLine => ({ run: true, text: r.stopYm ? t('flow.change.run', { from: ymLabel(r.fromYm), to: ymLabel(addYm(r.stopYm, -1)), amount: fmtMoney(r.amount) }) : t('flow.change.runOpen', { from: ymLabel(r.fromYm), amount: fmtMoney(r.amount) }) })),
        ...(probe.carriedTransfers ? [{ text: t('flow.change.alongXfer', { amount: fmtMoney(probe.carriedTransfers), acc: accName(tg.accountId) }) }] : []),
        ...(along?.card ? [{ text: cardBy ? t('flow.change.alongCardTo', { amount: fmtMoney(along.card), name: store.targets.find((x) => x.id === cardBy)?.name ?? '' }) : t('flow.change.alongCardPay', { amount: fmtMoney(along.card), pay: payName.value }) }] : []),
        { text: t(probe.old === 'goes' ? 'flow.change.targetGoes' : 'flow.change.targetStops', { name: tg.name, ym: m }) },
        { text: t('flow.change.restUp', { from: accName(to) }) },
        { text: t('flow.change.undoNote') },
      ],
      run: () => saveBatch(probe.ops),
    }
  }
  const x = changeTransfer.value
  if (!x || !to) return { lines: [] }
  if (to === x.fromAccountId) return { lines: [], why: why('same') }
  if (to !== 'pay') return { lines: [{ text: t('flow.change.moveTransfer', { name: x.name, from: accName(to) }) }, { text: t('flow.change.undoNote') }], run: () => saveItem('transfers', { ...x, fromAccountId: to }) }
  const plan = transferToTarget(store, x, ym.value)
  if (plan.why) return { lines: [], why: why(plan.why) }
  return {
    lines: [
      { text: t('flow.change.fromMonth', { ym: ymLabel(plan.fromYm!) }) },
      { text: t('flow.change.toTarget', { pay: payName.value, name: x.name, amount: fmtMoney(x.amount), day: store.settings.transferDay, phases: plan.phases!.map((p) => `${numbers.value[p.id] ?? 0}`).join(', '), until: plan.stopYm ? t('flow.change.until', { ym: ymLabel(plan.stopYm) }) : '' }) },
      { text: t(plan.old === 'goes' ? 'flow.change.transferGoes' : 'flow.change.transferStops', { ym: ymLabel(plan.fromYm!) }) },
      { text: t('flow.change.restDown', { amount: fmtMoney(x.amount) }) },
      { text: t('flow.change.undoNote') },
    ],
    run: () => saveBatch(plan.ops),
  }
})
async function saveChange() {
  const run = changePlan.value.run
  if (!run) { changeErr.value = changePlan.value.why ?? t('flow.send.pick'); return }
  changeBusy.value = true
  changeErr.value = ''
  try {
    await run()
    changing.value = null
    pick.value = null
  } catch (e) {
    changeErr.value = (e as Error).message
  } finally {
    changeBusy.value = false
  }
}
/** 여유로 합치기 (S-18; rc2-7c F-1): the kept target stops at the month looked at; its money is the left over's from then on, the months before keep their numbers (`mergeKept`). */
const merging = ref<FlowNode | null>(null)
const mergeBusy = ref(false)
function openMerge(nodeId: string) { merging.value = flow.value.nodes.find((n) => n.id === nodeId) ?? null }
async function doMerge() {
  const n = merging.value
  if (!n?.targetId) return
  mergeBusy.value = true
  try {
    const tg = store.targets.find((x) => x.id === n.targetId)
    const op = tg ? mergeKept(tg, ym.value) : null
    if (op?.action === 'delete') await deleteItem('targets', op.id!)
    else if (op && tg) await saveItem('targets', { ...tg, ...(op.data as Partial<AllocationTarget>) })
    merging.value = null
    pick.value = null
  } finally {
    mergeBusy.value = false
  }
}

// ---------- 분배 설정 ----------
// Edited as a copy and saved with a button, like the list editors.
const set = ref<Settings>({ ...store.settings })
const setMsg = ref('')
watch(() => store.settings, (s) => { set.value = { ...s } })
function resetSettings() { set.value = { ...store.settings }; setMsg.value = '' }
async function submitSettings() {
  try {
    await saveSettings(set.value)
    set.value = { ...store.settings }
    setMsg.value = t('settings.general.saved')
  } catch (e) {
    setMsg.value = (e as Error).message
  }
}
const netPayModel = computed({ get: () => set.value.netPay as number | '', set: (v) => { set.value.netPay = v as number } })
// 월급 받는 통장 (spec 019 S-10): '' in the select is none (null), the unnamed pay account as before
const payAccount = computed({ get: () => set.value.payAccountId ?? '', set: (v: string) => { set.value.payAccountId = v || null } })
const payAccountOpts = computed(() => [{ value: '', label: t('payroll.payAccountNone') }, ...store.accounts.map((a) => ({ value: a.id, label: a.name }))])
const ROUND_STD = [10_000, 50_000, 100_000]
// The stored unit is always an option, also when it is not one of the usual ones (20,000 or 1,000, say).
const roundOpts = computed(() => {
  const cur = store.settings.subRound
  const vals = [...ROUND_STD]
  if (cur !== 1 && !vals.includes(cur)) vals.push(cur)
  vals.sort((a, b) => a - b)
  return [...vals.map((v) => ({ v, label: fmtMoney(v) })), { v: 1, label: t('payroll.roundOff') }]
})
// 생활비 구성 (spec 013 S-2): this month's living items, read-only; they are added and changed in the Living menu.
const livingNow = computed(() => livingAt(store.livingItems, store.phases, now))
/** a living item's share of the month's sum: the bar width (number) and the text (`shareText`, '1% 미만' under 0.5%) */
const share = (v: number) => (livingNow.value.sum > 0 ? Math.round((v / livingNow.value.sum) * 100) : 0)
const shareTxt = (v: number) => shareText(v, livingNow.value.sum)
</script>

<template>
  <section class="page-gap flow-page">
    <div class="fl-grid">
      <div class="fcol">
      <section class="card fmain" :aria-label="t('flow.title')">
        <!-- head: title, month, phase chip, + 통장, + 보내기 -->
        <header class="fh">
          <h1>{{ t('flow.title') }}</h1>
          <div class="fh-m">
            <MonthField v-model="ymModel" size="sm" :aria-label="t('flow.month')" :marks="phaseMarks" />
            <MonthPeriod v-if="phone" :ym="ym" />
          </div>
          <!-- the chip's slot (A-77, A-86): on a desktop the head's second row of a fixed height (the chip, the '임시' pill and
               the month's dates); on the phone the room left of the buttons. A cut name is whole in the tooltip. -->
          <span class="pslot">
            <button v-if="phase" v-tip="chipText" class="pchip" type="button" data-testid="phase-chip" :style="phaseColors(numbers[phase.id] ?? 0)" @click="select({ phase: phase.id })">{{ chipText }}</button>
            <span v-else v-tip="t('flow.noPhase')" class="pchip off">{{ t('flow.noPhase') }}</span>
            <span v-if="payTry !== null" class="pill warn" data-testid="pay-temp">{{ t('payroll.payTemp') }}</span>
            <MonthPeriod v-if="!phone" :ym="ym" />
          </span>
          <span class="fh-b">
            <button class="btn" type="button" :aria-label="t('flow.addAccountLabel')" data-testid="add-account" @click="accEdit = null"><Icon name="k-plus" :size="16" />{{ t('flow.addAccount') }}</button>
            <button class="btn pri" type="button" :aria-label="t('flow.addSendLabel')" data-testid="add-send" @click="openSend()"><Icon name="k-plus" :size="16" />{{ t('flow.addSend') }}</button>
          </span>
        </header>

        <KpiRow :n="3" :label="t('flow.kpis')">
          <KpiTile icon="in" tone="in" :label="t('flow.kIn', { n: inCount })" :amount="fmtMoney(flow.totals.in)" data-testid="kpi-in" />
          <KpiTile icon="out" tone="out" :label="t('flow.kOut', { n: outCount })" :amount="fmtMoney(flow.totals.sent)" data-testid="kpi-out" />
          <KpiTile icon="wallet" tone="rest" :label="t('flow.kRest')" :amount="fmtMoney(flow.totals.rest)" :bad="flow.totals.rest < 0" data-testid="kpi-rest"
            :parts="[t('flow.kLeft', { amount: fmtMoney(flow.totals.left) }), t('flow.kSpend', { amount: fmtMoney(-flow.totals.spend) })]" />
        </KpiRow>

        <RatioBar :parts="barParts" :label="`${t('flow.bar')}: ${barAria}`" data-testid="flow-bar" />

        <!-- the ribbon map (desktop) -->
        <div v-if="!phone" class="dmap">
          <div class="dcols" aria-hidden="true" :style="{ '--x1': `${col1X}px`, '--x2': `${layout.width - 174}px` }">
            <span>{{ flow.income.rows.length + flow.income.extras.length > 1 ? t('flow.colIn') : t('flow.salary') }}</span>
            <span class="c1"><span v-tip="t('flow.colOut', { name: payName })" class="c1t">{{ t('flow.colOut', { name: payName }) }}</span><button class="lnk add" type="button" :aria-label="t('flow.addTargetLabel')" data-testid="add-target" @click="targetEd.open()"><Icon name="k-plus" :size="14" />{{ t('flow.addTarget') }}</button></span>
            <span class="c2">{{ t('flow.colNext') }}</span>
          </div>
          <div ref="mapEl" class="dcanvas" :style="{ height: `${layout.height}px` }">
            <svg class="ribbons" role="img" :aria-label="mapAria" :width="layout.width" :height="layout.height" :viewBox="`0 0 ${layout.width} ${layout.height}`">
              <path v-for="p in layout.paths" :key="`${p.from}>${p.to}`" v-tip="ribbonTip(p.from, p.to, p.amount)" :d="p.d" :fill="mark(toneOfLink(p.to) as Tone)"
                :class="{ hi: chain?.has(`${p.from}>${p.to}`), dim: chain && !chain.has(`${p.from}>${p.to}`), hair: p.width === 0 }" />
            </svg>
            <button v-for="r in layout.rects" :key="r.id" class="node" type="button" :data-node="r.id" :data-kind="nodeOf(r.id).targetKind ?? nodeOf(r.id).kind"
              :class="[`k-${nodeOf(r.id).kind}`, { on: pick && 'node' in pick && pick.node === r.id, dashed: nodeOf(r.id).unlinked }]"
              :style="{ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` }" :aria-pressed="pick && 'node' in pick && pick.node === r.id ? 'true' : 'false'"
              @click="select({ node: r.id })">
              <span class="ntile" :data-icon="look(nodeOf(r.id)).icon" :style="{ background: soft(look(nodeOf(r.id)).tone), color: ink(look(nodeOf(r.id)).tone) }" aria-hidden="true"><Icon :name="look(nodeOf(r.id)).icon" :size="18" /></span>
              <span class="nbody">
                <span class="nhead"><span v-tip="cutNames.has(r.id) ? look(nodeOf(r.id)).title : null" class="nname">{{ look(nodeOf(r.id)).title }}</span><small v-if="badge(nodeOf(r.id))" class="nbadge num" :class="{ add: !!nodeOf(r.id).addedSpend }">{{ badge(nodeOf(r.id)) }}</small></span>
                <b class="namt num" :class="{ bad: nodeOf(r.id).amount < 0 }" :style="{ fontSize: `${fitPx(19, r, fmtMoney(nodeOf(r.id).amount))}px` }">{{ fmtMoney(nodeOf(r.id).amount) }}</b>
                <small v-if="r.id === 'pay'" class="nrest num" :class="{ bad: flow.totals.rest < 0 }" :style="{ fontSize: `${fitPx(12, r, t('flow.restOn', { amount: fmtMoney(flow.totals.rest) }))}px` }">{{ t('flow.restOn', { amount: fmtMoney(flow.totals.rest) }) }}</small>
                <small v-if="r.id === 'pay' && keptSum" class="nkept num" data-testid="kept-line" :style="{ fontSize: `${fitPx(12, r, t('flow.kept.line', { amount: fmtMoney(keptSum) }))}px` }">{{ t('flow.kept.line', { amount: fmtMoney(keptSum) }) }}</small>
              </span>
            </button>
          </div>
        </div>

        <!-- the phone list -->
        <div v-else class="plist" role="list" :aria-label="t('flow.listLabel')">
          <button class="prow0" type="button" role="listitem" data-node="pay" @click="select({ node: 'pay' })">
            <span class="pl"><b>{{ payName }} · {{ t('flow.day', { n: dayOf(flow.payDate) }) }}</b><small class="num nrest" :class="{ bad: flow.totals.rest < 0 }">{{ t('flow.restOn', { amount: fmtMoney(flow.totals.rest) }) }}</small><small v-if="keptSum" class="num nkept" data-testid="kept-line">{{ t('flow.kept.line', { amount: fmtMoney(keptSum) }) }}</small></span>
            <b class="num pa">{{ fmtMoney(flow.totals.in) }}</b>
          </button>
          <template v-for="x in payNext" :key="x.id">
            <button class="prow1 sub" type="button" role="listitem" :data-node="x.id" @click="select({ node: x.id })">
              <span class="ntile sm" :style="{ background: soft(look(x).tone), color: ink(look(x).tone) }" aria-hidden="true"><Icon :name="look(x).icon" :size="16" /></span>
              <span class="pl"><b>{{ look(x).title }}</b></span><b class="num pa">{{ fmtMoney(x.amount) }}</b>
            </button>
          </template>
          <template v-for="row in phoneRows" :key="row.n.id">
            <button class="prow1" :class="{ dashed: row.n.unlinked }" type="button" role="listitem" :data-node="row.n.id" :data-kind="row.n.targetKind" @click="select({ node: row.n.id })">
              <span class="ntile" :data-icon="look(row.n).icon" :style="{ background: soft(look(row.n).tone), color: ink(look(row.n).tone) }" aria-hidden="true"><Icon :name="look(row.n).icon" :size="18" /></span>
              <span class="pl"><b>{{ look(row.n).title }}</b><small>{{ badge(row.n) }}</small></span>
              <b class="num pa" :class="{ bad: row.n.amount < 0 }">{{ fmtMoney(row.n.amount) }}</b>
            </button>
            <button v-for="x in row.next" :key="x.id" class="prow1 sub" type="button" role="listitem" :data-node="x.id" @click="select({ node: x.id })">
              <span class="ntile sm" :style="{ background: soft(look(x).tone), color: ink(look(x).tone) }" aria-hidden="true"><Icon :name="look(x).icon" :size="16" /></span>
              <span class="pl"><b>{{ look(x).title }}</b></span><b class="num pa">{{ fmtMoney(x.amount) }}</b>
            </button>
          </template>
          <button class="lnk add padd" type="button" data-testid="add-target" @click="targetEd.open()"><Icon name="k-plus" :size="14" />{{ t('flow.addTargetLabel') }}</button>
        </div>
      </section>

    <!-- what the canvas has no place for (S-12): accounts and cards, living costs, the split settings -->
    <SubTabs v-model="tab" :tabs="tabs" :label="t('flow.tabs.label')" />

    <div v-if="tab === 'accounts'" class="tabbody">
      <section class="card">
        <div class="card-hd"><h2>{{ t('payroll.accounts') }}</h2><span class="hd-btns"><button class="btn sm" type="button" data-testid="add-transfer" @click="addTransfer()">+ {{ t('transfers.add') }}</button><button class="btn sm" type="button" @click="accEdit = null">{{ t('payroll.addAccountBtn') }}</button></span></div>
        <div v-if="store.accounts.length" class="tbl stack" data-testid="accounts-table">
          <table>
            <thead><tr>
              <th scope="col">{{ t('payroll.account') }}</th><th scope="col">{{ t('payroll.role') }}</th><th scope="col">{{ t('payroll.inflow') }}</th><th scope="col">{{ t('payroll.outflow') }}</th>
              <th scope="col" class="n">{{ t('accounts.colMonth') }}</th><th scope="col" class="n"><span class="sr">{{ t('accounts.colAction') }}</span></th>
            </tr></thead>
            <tbody>
              <tr v-for="x in accRows" :key="x.a.id" class="click" tabindex="0" @click="accView = x.a.id" @keydown.enter.self="accView = x.a.id">
                <td :data-label="t('payroll.account')"><span class="atile" :data-icon="accountIcon(x.a)" aria-hidden="true"><Icon :name="accountIcon(x.a)" :size="16" /></span><b>{{ x.a.name }}</b><span v-if="x.a.stopFrom" class="pill mute stp-p">{{ t('accounts.stopped') }}</span><small v-if="x.bank" class="bank num">{{ x.bank }}</small></td>
                <td :data-label="t('payroll.role')"><span v-if="x.a.role" class="pill" :class="roleCls(x.a.role)">{{ x.a.role }}</span></td>
                <td :data-label="t('payroll.inflow')">{{ x.a.inflow }}</td>
                <td :data-label="t('payroll.outflow')">{{ x.a.outflow }}</td>
                <td :data-label="t('accounts.colMonth')" class="n amt">{{ x.month ? fmtMoney(x.month) : '—' }}</td>
                <td class="n act"><button class="btn sm ghost link" type="button" :aria-label="t('payroll.editAccount') + ' · ' + x.a.name" @click.stop="accEdit = x.a" @keydown.enter.stop>{{ t('common.edit') }}</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="empty hint">{{ t('payroll.noAccounts') }}</p>
        <div v-if="unlinked.length" class="lnkbox" data-testid="unlinked-targets">
          <span>{{ t('accounts.unlinked', { n: unlinked.length, names: unlinked.map((x) => x.name).join(', ') }) }}</span>
          <button class="btn sm" type="button" @click="openLink">{{ t('accounts.linkBtn') }}</button>
        </div>
      </section>

      <section class="card" data-testid="cards-table">
        <div class="card-hd"><h2>{{ t('accounts.cards.title') }}</h2><button class="btn sm" type="button" @click="cardEdit = null">{{ t('accounts.cards.add') }}</button></div>
        <div v-if="store.cards.length" class="tbl stack">
          <table>
            <thead><tr><th scope="col">{{ t('accounts.cards.colName') }}</th><th scope="col">{{ t('accounts.cards.colLast4') }}</th><th scope="col">{{ t('accounts.cards.colAccount') }}</th><th scope="col">{{ t('accounts.cards.colDay') }}</th></tr></thead>
            <tbody>
              <tr v-for="c in store.cards" :key="c.id" class="click" tabindex="0" @click="cardEdit = c" @keydown.enter="cardEdit = c">
                <td :data-label="t('accounts.cards.colName')"><b>{{ c.name }}</b></td>
                <td :data-label="t('accounts.cards.colLast4')" class="num">{{ c.last4 }}</td>
                <td :data-label="t('accounts.cards.colAccount')" :class="c.accountId && accName(c.accountId) !== '—' ? '' : 'hint'">{{ c.accountId && accName(c.accountId) !== '—' ? accName(c.accountId) : t('accounts.cards.noAccount') }}</td>
                <td :data-label="t('accounts.cards.colDay')" :class="c.billingDay ? '' : 'hint'">{{ cardDay(c) }}<small v-if="c.usageFrom" class="cuse" data-testid="card-usage">{{ usageLabel(c.usageFrom) }}</small></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="empty hint">{{ t('accounts.cards.empty') }}</p>
      </section>
    </div>

    <div v-else-if="tab === 'living'" class="tabbody">
      <section class="card" data-testid="living-list">
        <div class="card-hd"><h2>{{ t('payroll.livingTitle') }}</h2><span class="lv-hd"><b class="num">{{ fmtMoney(livingNow.sum) }}</b><RouterLink class="btn sm" to="/living">{{ t('payroll.livingManage') }}</RouterLink></span></div>
        <div class="fs liv">
          <p v-if="!livingNow.rows.length" class="hint note">{{ t('payroll.livingEmpty') }}</p>
          <div v-for="l in livingNow.rows" :key="l.item.id" class="lv-row">
            <div class="lv-l"><span>{{ l.item.name }}</span><span class="num"><b>{{ fmtMoney(l.amount) }}</b> <small class="hint">{{ shareTxt(l.amount) }}</small></span></div>
            <div class="shbar" aria-hidden="true"><div :style="{ width: `${share(l.amount)}%` }"></div></div>
          </div>
          <i18n-t keypath="payroll.livingFoot" tag="p" class="hint note lv-foot"><template #link><RouterLink to="/living">{{ t('payroll.livingLink') }}</RouterLink></template></i18n-t>
        </div>
      </section>
    </div>

    <div v-else class="tabbody">
      <form class="card" :aria-label="t('payroll.settings')" novalidate @submit.prevent="submitSettings">
        <div class="card-hd"><h2>{{ t('payroll.settings') }}</h2></div>
        <div class="fs">
          <div class="field">
            <label for="st-pay">{{ t('payroll.netPay') }}</label>
            <MoneyInput id="st-pay" v-model="netPayModel" />
            <span class="hint">{{ t('payroll.netPayHint') }}</span>
          </div>
          <div class="field">
            <label for="st-round">{{ t('payroll.subRound') }}</label>
            <Select id="st-round" v-model="set.subRound" :options="roundOpts.map((o) => ({ value: o.v, label: o.label }))" />
            <span class="hint">{{ t('payroll.subRoundHint') }}</span>
          </div>
          <div class="field">
            <label for="st-payacc">{{ t('payroll.payAccount') }}</label>
            <Select id="st-payacc" v-model="payAccount" :options="payAccountOpts" />
            <span class="hint">{{ t('payroll.payAccountHint') }}</span>
          </div>
          <i18n-t keypath="payroll.settingsNote" tag="p" class="hint note"><template #link><RouterLink to="/settings/general">{{ t('payroll.settingsLink') }}</RouterLink></template></i18n-t>
        </div>
        <div class="cf">
          <span class="small muted" role="status">{{ setMsg }}</span>
          <span class="sp"></span>
          <button class="btn sm" type="button" @click="resetSettings">{{ t('payroll.resetSettings') }}</button>
          <button class="btn sm pri" type="submit">{{ t('payroll.saveSettings') }}</button>
        </div>
      </form>
    </div>

      </div>
      <!-- the info box: shows only -->
      <div class="fside">
        <FlowBox :flow="flow" :pick="phone ? null : pick" :pay="pay" :pay-tried="payTry !== null" @close="pick = null" @select="select" @edit-target="editTarget" @adjust="openAdjust" @view="openView"
          @link="openPick" @open-account="(id) => (accView = id)" @add-transfer="openSend" @change-from="openChange" @merge="openMerge" @along="openAlong" @card-account="openCardPay" @edit-transfer="editTransfer" @add-phase="phaseEd.open()" @edit-phase="editPhase" @month="goMonth"
          @pay-dialog="openPay" @split-dialog="splitList = true" />
      </div>
    </div>

    <!-- phone: the chosen card's box as a bottom sheet -->
    <Sheet v-model="sheetOpen" :title="sheetTitle">
      <FlowBox v-if="phone && pick" :flow="flow" :pick="pick" :pay="pay" :pay-tried="payTry !== null" phone @close="pick = null" @select="select" @edit-target="editTarget" @adjust="openAdjust" @view="openView"
        @link="openPick" @open-account="(id) => (accView = id)" @add-transfer="openSend" @change-from="openChange" @merge="openMerge" @along="openAlong" @card-account="openCardPay" @edit-transfer="editTransfer" @add-phase="phaseEd.open()" @edit-phase="editPhase" @month="goMonth"
        @pay-dialog="openPay" @split-dialog="splitList = true" />
    </Sheet>

    <!-- editors -->
    <EditSheet v-if="targetEd.item.value" :key="targetEd.item.value.id || 'new'" :title="targetEd.item.value.id ? t('payroll.editTarget') : t('payroll.addTarget')" :desc="t('payroll.targetDesc')" :error="targetEd.error.value" :busy="targetEd.busy.value"
      :can-delete="!!targetEd.item.value.id" :delete-name="targetEd.item.value.name" @save="saveTarget" @cancel="targetEd.close" @delete="targetEd.remove">
      <!-- S-20: two to a row on a PC -->
      <div class="g2">
        <div class="field"><label for="tg-name">{{ t('payroll.name') }} <span class="star" aria-hidden="true">*</span></label><input id="tg-name" v-model="targetEd.item.value.name" class="in" autocomplete="off"></div>
        <IconPicker id="tg-icon" v-model="targetIconModel" :fallback="targetFallback" />
      </div>
      <div class="g2">
        <div class="field"><label for="tg-kind">{{ t('payroll.kindLabel') }}</label>
          <Select id="tg-kind" v-model="targetEd.item.value.kind" :options="KIND_IDS.map((k) => ({ value: k, label: kindOption(k) }))" /></div>
        <div class="field"><label for="tg-acc">{{ t('payroll.colAccount') }} <span class="opt">{{ t('common.optional') }}</span></label>
          <Select id="tg-acc" v-model="targetAccount" :options="accountOpts" /></div>
      </div>
      <span class="hint">{{ t(`payroll.kindHint.${targetEd.item.value.kind}`) }} {{ t('payroll.onePerKind') }} {{ t('payroll.accountHint') }}</span>
      <!-- S-23: what it also sends to its account (chips that tick, kit `.chips .chip`; the amounts are this month's) -->
      <div v-if="alongAcc" class="field along" data-testid="target-along">
        <!-- the label beside the chips, and the line under them held at two lines, so a longer line (who sends it now, why
             the transfers cannot be chosen) moves nothing below (the user's rule) and the dialog still fits 1519×798 -->
        <div class="arow">
        <span id="tg-along-l" class="lbl2">{{ t('flow.along.label') }} <span class="opt">{{ t('common.optional') }}</span></span>
        <div class="chips" role="group" aria-labelledby="tg-along-l">
          <button class="chip" :class="{ on: !!targetEd.item.value.sendsCardBills }" type="button" role="checkbox" :aria-checked="targetEd.item.value.sendsCardBills ? 'true' : 'false'" data-along="card" @click="toggleAlong('sendsCardBills')">
            <Icon :name="targetEd.item.value.sendsCardBills ? 'k-check' : 'k-plus'" :size="14" />{{ t('flow.along.card') }}<span class="c num">{{ fmtMoney(alongMoney.card) }}</span></button>
          <button v-tip="xferBlocked || undefined" class="chip" :class="{ on: !!targetEd.item.value.sendsTransfers && !xferBlocked }" type="button" role="checkbox" :aria-checked="targetEd.item.value.sendsTransfers && !xferBlocked ? 'true' : 'false'" :aria-disabled="xferBlocked ? 'true' : undefined" data-along="transfers" @click="!xferBlocked && toggleAlong('sendsTransfers')">
            <Icon :name="targetEd.item.value.sendsTransfers && !xferBlocked ? 'k-check' : 'k-plus'" :size="14" />{{ t('flow.along.transfers') }}<span class="c num">{{ fmtMoney(alongMoney.transfers) }}</span></button>
        </div>
        </div>
        <span class="hint ahint" data-testid="along-hint">{{ xferBlocked || (targetEd.item.value.sendsCardBills && cardTakenBy ? t('flow.along.takenBy', { name: cardTakenBy }) : targetEd.item.value.sendsTransfers && xferTakenBy ? t('flow.along.takenBy', { name: xferTakenBy }) : t('flow.along.hint')) }}</span>
      </div>
      <div class="g2">
        <div v-if="targetEd.item.value.kind === 'fixed'" class="field"><span id="tg-mode-l" class="lbl2">{{ t('flow.modeLabel') }}</span>
          <Seg :options="MODES" :model-value="targetMode" labelledby="tg-mode-l" data-testid="target-mode" @update:model-value="targetMode = $event" /></div>
        <div class="field"><label for="tg-note">{{ t('payroll.note') }} <span class="opt">{{ t('common.optional') }}</span></label><input id="tg-note" v-model="targetEd.item.value.note" class="in" autocomplete="off"></div>
      </div>
      <span v-if="targetEd.item.value.kind === 'fixed'" class="hint">{{ t(`flow.modeHint.${targetMode}`) }}</span>
      <template v-if="targetEd.item.value.kind === 'fixed'">
        <div class="g2">
          <div class="field"><label for="tg-from">{{ t('flow.range.from') }} <span class="opt">{{ t('common.optional') }}</span></label><MonthField id="tg-from" v-model="targetFrom" clearable /></div>
          <div class="field"><label for="tg-stop">{{ t('flow.range.stop') }} <span class="opt">{{ t('common.optional') }}</span></label><MonthField id="tg-stop" v-model="targetStop" clearable /></div>
        </div>
        <span class="hint">{{ t('flow.range.hint') }}</span>
      </template>
    </EditSheet>

    <EditSheet v-if="phaseEd.item.value" :key="phaseEd.item.value.id || 'new'" :title="phaseEd.item.value.id ? t('payroll.editPhase') : t('payroll.addPhase')" :error="phaseEd.error.value" :busy="phaseEd.busy.value" :width="560"
      :can-delete="!!phaseEd.item.value.id" :delete-name="phaseEd.item.value.name" @save="phaseEd.save" @cancel="phaseEd.close" @delete="phaseEd.remove">
      <!-- S-20: two to a row on a PC; the amounts as short rows, two to a row -->
      <div class="g2">
        <div class="field"><label for="ph-name">{{ t('payroll.name') }} <span class="star" aria-hidden="true">*</span></label><input id="ph-name" v-model="phaseEd.item.value.name" class="in" autocomplete="off" :placeholder="t('payroll.phaseNamePh')"></div>
        <div class="field"><label for="ph-note">{{ t('payroll.note') }} <span class="opt">{{ t('common.optional') }}</span></label><input id="ph-note" v-model="phaseEd.item.value.note" class="in" autocomplete="off"></div>
      </div>
      <div class="g2">
        <div class="field"><label for="ph-from">{{ t('payroll.startMonth') }}</label><MonthField id="ph-from" v-model="phaseEd.item.value.from" clearable /></div>
        <div class="field"><label for="ph-to">{{ t('payroll.endMonth') }}</label><MonthField id="ph-to" v-model="phaseTo" clearable /></div>
      </div>
      <div v-if="shownAmountTargets.length" class="g2 amts">
        <div v-for="tg in shownAmountTargets" :key="tg.id" class="field"><label :for="`ph-amt-${tg.id}`">{{ tg.kind === 'fixed' ? tg.name : t('payroll.phaseTotal', { name: tg.name }) }}</label>
          <MoneyInput :id="`ph-amt-${tg.id}`" :model-value="phaseAmount(tg.id)" @update:model-value="setPhaseAmount(tg.id, $event)" /></div>
      </div>
      <div v-if="hiddenAmountTargets.length" class="padd2" data-testid="phase-add">
        <button class="lnk add" type="button" :aria-expanded="phaseAddOpen ? 'true' : 'false'" @click="phaseAddOpen = !phaseAddOpen"><Icon name="k-plus" :size="14" />{{ t('flow.phaseAdd') }} · {{ hiddenAmountTargets.length }}</button>
        <div v-if="phaseAddOpen" class="chips" role="group" :aria-label="t('flow.phaseAddLabel')">
          <button v-for="tg in hiddenAmountTargets" :key="tg.id" class="chip" type="button" @click="showPhaseTarget(tg.id)"><Icon name="k-plus" :size="14" />{{ tg.name }}</button>
        </div>
      </div>
      <div v-for="tg in itemSumTargets" :key="tg.id" class="field"><span class="lbl2">{{ tg.name }}</span>
        <span class="hint">{{ t('payroll.phaseItemSum') }} · <RouterLink :to="menuOf(tg.kind)!.to">{{ t('payroll.splitIn', { menu: menuOf(tg.kind)!.label }) }}</RouterLink></span></div>
      <div v-if="phasePreview" class="field pv">
        <span class="lbl2">{{ t('payroll.phasePreview', { ym: ymLabel(phasePreview.ym) }) }}</span>
        <RatioBar :parts="phasePreview.parts" :label="t('payroll.phasePreview', { ym: ymLabel(phasePreview.ym) })" :height="16" />
        <span class="hint">{{ phasePreview.note }}</span>
      </div>
    </EditSheet>

    <EditSheet v-if="splitList" :title="remainderTarget ? t('payroll.splitOf', { name: remainderName }) : t('payroll.splitFallback')" :desc="t('flow.splitLead')" hide-save :cancel-label="t('common.close')" @cancel="splitList = false">
      <div v-if="!remainderTarget" class="callout warn"><span class="lbl">{{ t('payroll.leftoverName') }}</span><p>{{ t('payroll.splitNoTarget') }}</p></div>
      <div v-if="store.remainderSplit.length" class="tbl" data-testid="split-table">
        <table>
          <thead><tr><th scope="col">{{ t('payroll.item') }}</th><th scope="col">{{ t('payroll.code') }}</th><th scope="col" class="n">{{ t('payroll.ratio') }}</th><th scope="col" class="n">{{ t('payroll.colAmount') }}</th></tr></thead>
          <tbody>
            <tr v-for="s in store.remainderSplit" :key="s.id" class="click" tabindex="0" @click="openSplit(s)" @keydown.enter="openSplit(s)">
              <td><b>{{ s.name }}</b></td><td class="mono hint">{{ s.code }}</td><td class="n">{{ pctOf(s.ratio) }}%</td>
              <td class="n amt">{{ remainderTarget ? fmtMoney(split.find((x) => x.id === s.id)?.amount ?? 0) : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="hint">{{ t('payroll.splitEmpty') }}</p>
      <span v-if="store.remainderSplit.length && ratioSum !== 100" class="warnt">{{ t('payroll.ratioSum', { n: ratioSum }) }}</span>
      <span class="hint">{{ t('payroll.splitNote') }}</span>
      <button class="btn sm" type="button" style="justify-self:start" @click="openSplit()">{{ t('payroll.addSplitBtn') }}</button>
    </EditSheet>

    <EditSheet v-if="splitEd.item.value" :key="splitEd.item.value.id || 'new'" :title="splitEd.item.value.id ? t('payroll.editSplit') : t('payroll.addSplit')" :error="splitEd.error.value" :busy="splitEd.busy.value"
      :can-delete="!!splitEd.item.value.id" :delete-name="splitEd.item.value.name" @save="saveSplit" @cancel="splitEd.close" @delete="splitEd.remove">
      <div class="field"><label for="rs-name">{{ t('payroll.item') }}</label><input id="rs-name" v-model="splitEd.item.value.name" class="in" autocomplete="off"></div>
      <div class="field"><label for="rs-code">{{ t('payroll.code') }}</label><input id="rs-code" v-model="splitEd.item.value.code" class="in" autocomplete="off"></div>
      <div class="field"><label for="rs-ratio">{{ t('payroll.ratioPct') }}</label><MoneyInput id="rs-ratio" v-model="splitPct" decimal prefix="" suffix="%" /></div>
    </EditSheet>

    <AccountEditor v-if="accEdit !== undefined" :key="accEdit?.id || 'new'" :initial="accEdit" @close="accEdit = undefined" />
    <CardEditor v-if="cardEdit !== undefined" :key="cardEdit?.id || 'new'" :initial="cardEdit" @close="cardEdit = undefined" />
    <AccountSheet v-if="accView" :account-id="accView" @close="accView = null" @edit="editFromSheet" />
    <TransferEditor v-if="xferEdit !== undefined" :key="xferEdit?.id || `new-${xferFrom ?? ''}`" :initial="xferEdit" :from-id="xferFrom" @close="xferEdit = undefined" />
    <SendEditor v-if="sendFrom !== undefined" :key="`send-${sendFrom}`" :from-id="sendFrom" :ym="ym" :pay-name="payName" @close="sendFrom = undefined" />

    <EditSheet v-if="changing" :title="t('flow.change.title', { name: changeName })" :error="changeErr" :busy="changeBusy" :save-label="t('flow.change.save')" @save="saveChange" @cancel="changing = null">
      <div class="field"><label for="ch-from">{{ t('flow.change.newFrom') }}</label><Select id="ch-from" v-model="changeTo" :options="changeOpts" /></div>
      <div v-if="changePlan.lines.length" class="plan" data-testid="change-plan"><p v-for="(l, i) in changePlan.lines" :key="i" :class="{ run: l.run }" :data-run="l.run ? '' : undefined">{{ l.text }}</p></div>
      <p v-else-if="changePlan.why" class="warnt" data-testid="change-why">{{ changePlan.why }}</p>
    </EditSheet>

    <ConfirmDialog v-if="merging" :title="t('flow.kept.mergeTitle', { name: merging.name ?? '' })" :confirm-label="t('flow.kept.mergeOk')" @cancel="merging = null" @confirm="doMerge">
      <p>{{ t('flow.kept.mergeText', { amount: fmtMoney(merging.amount), ym: ymLabel(ym) }) }}</p>
    </ConfirmDialog>

    <EditSheet v-if="linkOpen" :title="t('accounts.link.title')" :desc="t('accounts.link.desc')" :hint="t('accounts.link.foot')" :error="linkErr" :busy="linkBusy" @save="saveLink" @cancel="linkOpen = false">
      <div v-for="tg in store.targets" :key="tg.id" class="field">
        <label :for="`lk-${tg.id}`"><i class="sw" :style="{ background: allocColor(tg.id) }"></i>{{ tg.name }} <span class="opt">· {{ fmtMoney(linkAmount(tg.id)) }}</span></label>
        <Select :id="`lk-${tg.id}`" v-model="linkDraft[tg.id]" :options="linkOpts" />
      </div>
      <button class="btn sm ghost link" type="button" style="justify-self:start" @click="linkNewAccount">{{ t('accounts.link.newAccount') }}</button>
    </EditSheet>

    <EditSheet v-if="pickFor" :title="t('flow.link.title', { name: pickFor.name })" :desc="t('flow.link.desc', { amount: fmtMoney(linkAmount(pickFor.id)) })" :error="pickErr" :busy="pickBusy" :save-label="t('flow.link.save')" @save="savePick" @cancel="pickFor = null">
      <div class="chs" role="radiogroup" :aria-label="t('flow.account')">
        <button v-for="a in store.accounts" :key="a.id" class="choice" type="button" role="radio" :aria-checked="pickDraft === a.id ? 'true' : 'false'" @click="pickDraft = a.id">
          <b>{{ a.name }}</b><small>{{ [bankLine(a), a.role].filter(Boolean).join(' · ') }}</small>
        </button>
        <button class="choice" type="button" role="radio" :aria-checked="pickDraft === '' ? 'true' : 'false'" @click="pickDraft = ''"><b>{{ t('flow.link.none') }}</b></button>
        <button class="choice" type="button" @click="linkNewAccount"><b>{{ t('flow.link.newAccount') }}</b><small>{{ t('flow.link.newHint') }}</small></button>
      </div>
    </EditSheet>

    <EditSheet v-if="cardPayFor" :title="t('flow.cardPay.title', { name: cardPayFor.name })" :desc="t('flow.cardPay.desc')" :error="cardPayErr" :busy="cardPayBusy" @save="saveCardPay" @cancel="cardPayFor = null">
      <div class="field"><label for="cp-acc">{{ t('flow.cardPay.label') }}</label><Select id="cp-acc" v-model="cardPayDraft" :options="cardPayOpts" /></div>
    </EditSheet>

    <EditSheet v-if="alongFor" :title="t('flow.along.pickTitle', { name: t('flow.payoutName', { name: accName(alongFor) }) })" :desc="t('flow.along.pickDesc', { account: accName(alongFor), amount: fmtMoney(alongCardAmount) })" :error="alongErr" :busy="alongBusy" :hide-save="!alongChoices.length" @save="saveAlong" @cancel="alongFor = null">
      <div v-if="alongChoices.length" class="chs" role="radiogroup" :aria-label="t('flow.along.pick')" data-testid="along-choices">
        <button v-for="tg in alongChoices" :key="tg.id" class="choice" type="button" role="radio" :aria-checked="alongDraft === tg.id ? 'true' : 'false'" :data-target="tg.id" @click="alongDraft = tg.id">
          <b>{{ tg.name }}</b><small>{{ t(`payroll.kind.${tg.kind}`) }} · {{ fmtMoney(linkAmount(tg.id)) }}</small>
        </button>
        <button class="choice" type="button" role="radio" :aria-checked="alongDraft === '' ? 'true' : 'false'" data-target="" @click="alongDraft = ''"><b>{{ t('flow.along.pickNone') }}</b><small>{{ t('flow.along.pickNoneSub', { pay: payName }) }}</small></button>
      </div>
      <p v-else class="hint" data-testid="along-none">{{ t('flow.along.noTargets', { account: accName(alongFor) }) }}</p>
    </EditSheet>

    <EditSheet v-if="payDlg" :title="t('payroll.payTitle')" :desc="t('payroll.payDesc')" :save-label="t('payroll.apply')" @save="applyPay" @cancel="payDlg = false">
      <div class="field"><span class="lbl2">{{ t('payroll.paySaved') }}</span><div class="ro"><span>{{ t('payroll.netPay') }}</span><b class="num">{{ fmtMoney(store.settings.netPay) }}</b></div><div class="ro"><span>{{ t('payroll.payIncome') }}</span><b class="num">{{ fmtMoney(monthIncome) }}</b></div></div>
      <div class="field"><label for="pay-try">{{ t('payroll.payTry') }}</label><MoneyInput id="pay-try" v-model="payDraft" /></div>
      <button class="btn sm ghost link" type="button" style="justify-self:start" @click="payDraft = monthIncome">{{ t('payroll.payReset') }}</button>
    </EditSheet>

    <BudgetAdjustEditor v-if="adjusting" :key="`${adjusting.id}-${ym}`" :target="adjusting" :ym="ym" :pay="pay" @close="adjusting = null" />

    <ConfirmDialog v-if="view && viewBody" :title="t('payroll.calcTitle', { name: view.name })" :confirm-label="viewBody.go" :cancel-label="t('common.close')" @cancel="view = null" @confirm="viewGo">
      <span class="lbl2">{{ t('payroll.calcLead') }}</span>
      <div class="formula"><b class="num">{{ fmtMoney(view.amount) }}</b>{{ viewBody.formula }}</div>
      <p class="hint">{{ viewBody.where }}</p>
    </ConfirmDialog>
  </section>
</template>

<style scoped>
.fl-grid{display:flex;gap:20px;align-items:flex-start}
.fcol{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:20px}
.fmain{min-width:0;padding:16px;display:flex;flex-direction:column;gap:16px}
.fside{flex:0 0 360px;min-width:0;position:sticky;top:16px}
/* S-21: under the desktop head bar the box stops below it (never under it) and scrolls inside when it is taller than the window */
@media (min-width:761px){.fside{top:calc(var(--topbar-h) + 16px);max-height:calc(100dvh - var(--topbar-h) - 32px);overflow-y:auto;scrollbar-width:thin}}
.fh{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px}
.fh h1{margin:0;font-size:20px;font-weight:700;letter-spacing:-.02em;white-space:nowrap}
.fh-m{display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;max-width:100%}
.fh-b{display:inline-flex;gap:8px;margin-left:auto}
/* the chip's slot: basis 0, so it never pushes the buttons to another row; the chip in it is as wide as its name up to the
   slot and ends in … (the whole name in its tooltip); the '임시' pill keeps its width and takes room from the chip */
.pslot{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:8px}
.pslot .pill{flex:none}
/* A-86 (supersedes A-83's one-row slot): on a desktop the head has two fixed rows whenever the card holds the first —
   row 1 the title, the month field and the buttons at the right edge; row 2, 30px high, the phase chip (at least 140px,
   … with the whole name in its tooltip), the '임시' pill and the month's dates (which wrap inside the row). Nothing in
   row 2 can move row 1 or what is under the head. */
.fmain{container-type:inline-size}
@media (min-width:761px){
  @container (min-width:560px){
    .fh{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;grid-template-rows:auto 30px;align-items:center;column-gap:10px;row-gap:8px}
    .fh h1{grid-area:1 / 1}
    .fh-m{grid-area:1 / 2}
    .fh-b{grid-area:1 / 4;margin-left:0}
    .pslot{grid-area:2 / 1 / 3 / 5;height:30px;overflow:hidden}
    .pslot .pchip{flex:0 1 auto;min-width:140px}
    .pslot .mperiod{flex:0 1 auto;min-width:0;white-space:normal;font-size:12px;line-height:15px;overflow:hidden}
  }
}
/* kit `.phchip`: the colours follow the phase's number (phaseColors: 1 grey, 2 green, 3 slate) */
.pchip{display:block;flex:0 1 auto;min-width:min(112px,100%);overflow:hidden;text-overflow:ellipsis;line-height:30px;text-align:center;height:30px;padding:0 10px;border:0;border-radius:15px;background:var(--fill);color:var(--text-2);font:inherit;font-size:13px;font-weight:700;white-space:nowrap;cursor:pointer}
.pchip:hover:not(.off){filter:brightness(.97)}
.pchip.off{background:var(--fill);color:var(--subtle);cursor:default}
.dmap{display:flex;flex-direction:column;gap:8px;min-width:0}
.dcols{position:relative;height:22px;font-size:13px;font-weight:600;color:var(--muted)}
.dcols > span{position:absolute;top:0;left:0;white-space:nowrap}
.dcols .c1{left:var(--x1);display:inline-flex;align-items:center;gap:8px;max-width:calc(var(--x2) - var(--x1) - 12px)}
.dcols .c1t{min-width:0;overflow:hidden;text-overflow:ellipsis}
.dcols .c1 .lnk{flex:none}
.dcols .c2{left:var(--x2)}
.lnk{display:inline-flex;align-items:center;gap:3px;padding:0;border:0;background:none;color:var(--primary-text);font:inherit;font-size:12px;font-weight:600;cursor:pointer}
.dcanvas{position:relative;min-width:0}
.ribbons{position:absolute;left:0;top:0;overflow:visible}
.ribbons path{opacity:.45;transition:opacity .15s ease;outline:none}
.ribbons path:hover,.ribbons path:focus-visible{opacity:.92}
.ribbons path.hi{opacity:.92}
.ribbons path.dim{opacity:.1}
.ribbons path.hair{opacity:.35}
.node{position:absolute;display:flex;align-items:flex-start;gap:10px;padding:12px;border:1px solid var(--border-strong);border-radius:10px;background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer;overflow:hidden}
/* kit NextFlow `.node`: no shadow; the salary card has the green-tinted line, a card bill ('{통장} 대금') the orange-tinted ground and line */
.node.k-pay{flex-direction:column;gap:2px;border-color:var(--node-pay-line)}
.node.k-pay .ntile{display:none}
.node.k-payout{border-color:var(--node-bill-line);background:var(--node-bill-bg)}
.node:hover{border-color:var(--primary)}
.node.on{border:2px solid var(--primary-text);padding:11px;background:var(--primary-tint,var(--surface))}
.node.dashed{border-style:dashed;border-color:var(--warn);background:var(--warn-soft)}
.ntile{flex:none;width:34px;height:34px;border-radius:8px;display:grid;place-items:center}
.ntile.sm{width:28px;height:28px}
.nbody{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.nhead{display:flex;align-items:flex-start;gap:6px;min-width:0}
/* rc2-8b: a card keeps its height; its name takes two lines at most and ends in '…' (the whole name in the drawn tooltip),
   so the amount line under it is always whole inside the card */
.nname{flex:1;min-width:0;font-size:13px;font-weight:600;line-height:16px;max-height:32px;color:var(--muted);overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden}
.nbadge{flex:none;font-size:11px;font-weight:700;color:var(--subtle)}
.nbadge.add{color:var(--spend-text)}
.namt{font-size:19px;line-height:24px;font-weight:800;letter-spacing:-.02em;white-space:nowrap}
.nrest{font-size:12px;line-height:14px;font-weight:700;color:var(--rest-text);white-space:nowrap}
.nkept{font-size:12px;line-height:14px;font-weight:600;color:var(--subtle);white-space:nowrap}
.node.k-pay .nbody{gap:1px}
.pl small.nkept{font-weight:600}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.along .arow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px}
.along .arow .lbl2{flex:none}
.along .ahint{min-height:34px;line-height:17px}
.plan{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border:1px solid var(--border);border-radius:8px;background:var(--surface-2);font-size:14px}
.plan p{margin:0}
.plan p.run{padding-left:12px;font-weight:600;font-variant-numeric:tabular-nums}
/* the phase's amounts: a short row each (name, then the field), two to a row on a PC */
.amts{gap:8px 16px}
.amts > .field{display:flex;flex-direction:row;align-items:center;gap:10px}
.amts > .field > label{flex:1;min-width:0;overflow-wrap:anywhere}
.amts > .field > :deep(.money){flex:0 0 150px}
@media (max-width:760px){.amts > .field > :deep(.money){flex-basis:160px}}
.lnk.add{align-self:flex-start;font-size:13px}
/* '+ 이 구간에 넣기' and its chips on one wrapping row, so opening it adds as little height as it can (S-20) */
.padd2{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
.bad{color:var(--warn-text)!important}
.plist{display:flex;flex-direction:column;margin:0 -16px;border-top:1px solid var(--divider)}
.prow0,.prow1{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 16px;border:0;border-bottom:1px solid var(--divider);background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer}
/* kit `.l1` / `.l2`: a row one step in has a 2px guide line at 23px, two steps in a second one at 47px */
.prow1{padding-left:40px;background-image:linear-gradient(var(--border-strong),var(--border-strong));background-size:2px 100%;background-position:23px 0;background-repeat:no-repeat}
.prow1.sub{padding-left:64px;background-image:linear-gradient(var(--border-strong),var(--border-strong)),linear-gradient(var(--border-strong),var(--border-strong));background-size:2px 100%,2px 100%;background-position:23px 0,47px 0}
.prow1.dashed{background-color:var(--warn-soft)}
.pl{flex:1;min-width:0;display:flex;flex-direction:column}
.pl b{font-size:14px;font-weight:600;color:var(--muted);overflow-wrap:anywhere}
.pl small{font-size:12px;color:var(--subtle)}
.pl small.nrest{font-weight:700;color:var(--rest-text)}
.pa{flex:none;font-size:18px;font-weight:800;white-space:nowrap}
.padd{margin:10px 16px}
.tabbody{display:flex;flex-direction:column;gap:20px}
.card-hd .hd-btns{display:flex;gap:8px;flex-wrap:wrap}
.hint{font-size:12px;color:var(--subtle)}
.card .tbl{border:0;border-radius:0}
.tbl .n{text-align:right}
td.amt{font-weight:600;font-variant-numeric:tabular-nums}
tr.click{cursor:pointer}
.link{color:var(--primary-text)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.act{width:1%;white-space:nowrap}
.empty{margin:0;padding:24px 18px;text-align:center}
.bank,.cuse{display:block;font-size:12px;color:var(--subtle)}
.stp-p{margin-left:8px}
/* S-19: the account's icon before its name */
.atile{display:inline-grid;place-items:center;width:28px;height:28px;margin-right:8px;border-radius:8px;background:var(--fill);color:var(--text-2);vertical-align:middle}
.lnkbox{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:14px 18px 18px;padding:12px 14px;border:1px dashed var(--border-strong);border-radius:var(--r-card);font-size:13px;color:var(--text-2)}
.lnkbox span{flex:1 1 260px}
.lv-hd{display:flex;align-items:center;gap:12px}
.lv-row{display:flex;flex-direction:column;gap:6px}
.lv-l{display:flex;justify-content:space-between;gap:12px;font-size:13px}
.lv-foot{padding-top:10px;border-top:1px solid var(--divider)}
.shbar{height:6px;border-radius:2px;background:var(--fill);overflow:hidden}
.shbar div{height:100%;background:var(--living)}
.note{margin:0}
.sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}
.lbl2{font-size:12px;font-weight:600;color:var(--text-2)}
.ro{display:flex;justify-content:space-between;align-items:center;height:44px;padding:0 12px;border:1px solid var(--border);border-radius:var(--r-ctl);background:var(--surface-2);font-size:14px}
.ro span{color:var(--text-2)}
.pv{gap:8px}
.formula{margin:6px 0 8px;padding:12px 14px;border:1px solid var(--border);border-radius:var(--r-card);background:var(--surface-2);font-size:13px;line-height:1.6;color:var(--text-2)}
.formula b{display:block;font-size:15px;color:var(--text)}
.warnt{font-size:12px;color:var(--warn-text)}
.chs{display:flex;flex-direction:column;gap:8px}
.choice{display:flex;flex-direction:column;gap:2px;padding:14px 16px;border:1px solid var(--border);border-radius:6px;background:var(--surface);color:var(--text);font:inherit;text-align:left;cursor:pointer}
.choice b{font-size:15px}
.choice small{font-size:12px;color:var(--subtle)}
.choice[aria-checked="true"]{border:2px solid var(--primary-text);padding:13px 15px;background:var(--primary-tint,var(--surface))}
/* narrower: the map, then the box, then the tabs under them */
@media (max-width:1100px){.fl-grid{flex-direction:column;align-items:stretch}.fcol{display:contents}.fside{flex:none;position:static;order:1}.fcol > :not(.fmain){order:2}}
@media (max-width:760px){
  .fmain{padding:14px 16px}
  /* the phone: the slot takes at least 96px and the chip fills it (A-77) */
  .pslot{min-width:96px}
  .pslot .pchip{flex:1 1 0}
  .stack table,.stack tbody,.stack tr,.stack td{display:block;width:auto}
  .stack thead{display:none}
  .stack tr{padding:10px 16px;border-bottom:1px solid var(--divider)}
  .stack td{padding:2px 0;border:0;text-align:left !important;white-space:normal}
  .stack td[data-label]::before{content:attr(data-label);display:inline-block;min-width:84px;margin-right:8px;font-size:12px;color:var(--subtle);font-weight:500}
  .stack td:first-child::before{display:none}
  .stack td.act{width:auto}
  .stack .cuse{display:inline;margin-left:8px}
  .stack td:empty{display:none}
}
</style>
