<script setup lang="ts">
// The info box of 돈의 흐름 (spec 019 S-11, S-12, S-14; kit `.fpanel`): it only shows — every change opens a big dialog
// through an event the page handles. With nothing chosen: 할 일 (targets with no account, a short left over), 이체 일정
// (the transfer day and the month's regular transfers) and the phases with '구간 추가'. With a card chosen: that
// target, account, bill or transfer in detail (what it gets, what goes out of it, what stays, the balance forecast);
// the pay card holds the month's whole simulation (what comes in, every row sent, the month's spendings and the left
// over); a phase its amounts and its first month's split. Desktop: the right column; phone: a bottom sheet.
import { computed, ref } from 'vue'
import { t } from '../i18n'
import Icon from './Icon.vue'
import IconButton from './ui/IconButton.vue'
import './ui/InfoBox.vue' // the box's look (kit `.fpanel`): this box is that look with its own head
import InfoSection from './ui/InfoSection.vue'
import Marker from './ui/Marker.vue'
import RatioBar, { type RatioPart } from './ui/RatioBar.vue'
import { ink, mark, phaseColors, soft, type Tone } from './ui/tone'
import { store } from '../lib/store'
import { fmtDate, fmtMoney } from '../lib/display'
import { manLegend, moneyShort } from '../lib/format'
import { bankLine, unlinkedTargets } from '../lib/accounts'
import { adjustable, adjustOf, adjustPreview, pctOf } from '../lib/budget-page'
import { addYm, BAR_KEYS, drawnOf, flowAt, groupAt, lastBalance, modeOf, monthMoney, needsHolidays, phaseAt, phaseNumbers, projectAccount, sendKind, splitRemainder, ymLabel, type Flow, type FlowNode } from '../lib/calc'
import { offDays } from '../lib/holidays-lazy'
import { thisYm } from '../lib/month'
import { kindDetail } from '../lib/labels'
import { transferIcon } from '../lib/icon-pick'
import type { AllocationKind } from '../data/types'
import { accName, barColor, barName, BAR_TONE, dateLabel, datesLabel, dayOf, look as lookOf, payNameOf, type FlowPick } from '../lib/flow-look'

const props = defineProps<{ flow: Flow; pick: FlowPick; pay: number; payTried: boolean; phone?: boolean }>()
const emit = defineEmits<{
  close: []; select: [pick: FlowPick]; editTarget: [id: string]; adjust: [id: string]; view: [node: string]; link: [targetId: string]
  openAccount: [id: string]; addTransfer: [fromId?: string]; editTransfer: [id: string]; addPhase: []; editPhase: [id: string]
  month: [ym: string]; payDialog: []; splitDialog: []
  /** S-16: change the account a target's or a transfer's money leaves */
  changeFrom: [kind: 'target' | 'transfer', id: string]
  /** S-35: add an outgo card on an account card, the pay card or an income card; edit one */
  addOutgo: [source: { accountId?: string; income?: string }]
  editOutgo: [id: string]
  /** S-34: a new target that sends to this account */
  addTargetTo: [accountId: string]
  /** rc2-8d: change the account a card's bills are paid from */
  cardAccount: [cardId: string]
}>()

const ym = computed(() => props.flow.ym)
const payName = computed(() => payNameOf(props.flow))
const numbers = computed(() => phaseNumbers(store.phases))
// a card of the map (spec 019 S-32), else a card of the month's flow (a target, a bill)
const node = computed<FlowNode | null>(() => {
  if (!props.pick || !('node' in props.pick)) return null
  const id = props.pick.node
  return props.flow.map.cards.find((n) => n.id === id) ?? props.flow.nodes.find((n) => n.id === id) ?? null
})
const phase = computed(() => (props.pick && 'phase' in props.pick ? store.phases.find((p) => p.id === (props.pick as { phase: string }).phase) ?? null : null))

const look = (n: FlowNode) => lookOf(n, props.flow)

// ---------- nothing chosen ----------
// S-17, S-18: the to-do names the targets of the map with no account (money kept in the pay account is no to-do), and
// '이번 달에 없음' folds away the targets with nothing this month
const drawn = computed(() => drawnOf(props.flow))
// S-34: every target sends to an account — the map's targets with none are the to-do (the left over itself, a remainder
// target with no account, is no to-do: it stays in the pay card)
const unlinked = computed(() => props.flow.map.cards.filter((n) => n.kind === 'target' && n.unlinked && n.targetId))
const absentOpen = ref(false)
const short = computed(() => props.flow.totals.rest < 0)
const sentTo = computed(() => props.flow.nodes.filter((n) => n.kind === 'target' && n.targetKind !== 'remainder' && n.amount > 0).length)
const phaseRows = computed(() => [...store.phases].sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0)).map((p) => ({
  p, no: numbers.value[p.id] ?? 0, now: p.from <= ym.value && (p.to === null || ym.value <= p.to),
})))
const transferName = (id: string) => store.transfers.find((x) => x.id === id)

// ---------- a target ----------
const target = computed(() => (node.value?.targetId ? store.targets.find((x) => x.id === node.value!.targetId) ?? null : null))
const adjusted = computed(() => {
  const n = node.value
  if (!n?.targetId || !n.targetKind || !adjustable(n.targetKind)) return null
  const a = adjustOf(store.monthAdjusts, ym.value, n.targetId)
  // what it would send without the adjustment: its own amount and what it also sends (S-23; review rc2-r5 F-1)
  const p = a ? adjustPreview(store, ym.value, n.targetId, a.amount, 'month', props.pay) : null
  return a && p ? { orig: p.base + (p.parts ?? 0), reason: a.reason ?? '' } : null
})
const MENUS: Partial<Record<AllocationKind, { key: 'menuLiving' | 'menuSubs' | 'menuSaving' | 'menuInvest'; to: string }>> = {
  living: { key: 'menuLiving', to: '/living' }, subscriptions: { key: 'menuSubs', to: '/spend/subs' }, saving: { key: 'menuSaving', to: '/saving' }, invest: { key: 'menuInvest', to: '/invest' },
}
const menu = computed(() => { const k = node.value?.targetKind; const m = k ? MENUS[k] : undefined; return m ? { label: t(`payroll.${m.key}`), to: m.to } : null })
const detail = computed(() => {
  const n = node.value
  if (!n?.targetKind) return ''
  // a target says how its amount is found (S-15, S-25, S-26): 나가는 만큼 or the phase's amount, whatever its label
  if (!target.value?.note && target.value && sendKind(target.value)) return modeOf(target.value) === 'outgo' ? t('flow.mode.outgo') : kindDetail('fixed')
  return target.value?.note || (n.targetKind === 'saving' ? t('payroll.detailSaving') : n.targetKind === 'invest' ? t('payroll.detailInvest') : kindDetail(n.targetKind))
})
const groupRows = computed(() => {
  const k = node.value?.targetKind
  if (k !== 'saving' && k !== 'invest') return []
  return groupAt(k, store.accounts, store.phases, store.targets, store.settings, ym.value, store.monthAdjusts).rows
})
const targetName = (id: string | undefined) => (id ? store.targets.find((x) => x.id === id)?.name ?? '' : '')
/** How a target's amount is found, as the box head says it (S-25, S-26): its label, and its mode when it has one. */
const labelLine = (k: AllocationKind) => {
  const tg = target.value
  const label = t(`flow.label.${k === 'fixed' || k === 'remainder' ? 'other' : k}`)
  return tg && (sendKind(tg) || k === 'remainder') ? `${label} · ${t(`flow.mode.${modeOf(tg)}`)}` : label
}
const when = (date?: string) => dateLabel(date, props.flow.period)
/**
 * What leaves the account of a card this month (S-26, S-27): each card's bill (named by the card, on its date), the
 * subscriptions paid straight from it, its regular transfers out. `apart`: money that does not come with this target's
 * amount — a card's spendings and refills nobody sends here come from the pay account (off the left over).
 */
const outs = computed(() => {
  const id = node.value?.kind === 'pay' ? props.flow.payAccountId : node.value?.accountId
  if (!id || node.value?.kind === 'transfer' || node.value?.kind === 'card' || node.value?.kind === 'subs') return []
  const mine = node.value?.kind === 'target' ? node.value.targetId : undefined
  const rows: { key: string; name: string; sub: string; amount: number; tone: Tone; transferId?: string; apart?: true; node?: string }[] = []
  // what is in an outgo card is listed with that card (S-35): only the bills and subscriptions in none are listed here
  const loose = (key: string) => props.flow.map.cards.find((c) => c.id === key)
  for (const b of props.flow.plan.cards) {
    if (b.accountId !== id || !loose(`cd:${b.cardId}`)) continue
    const amount = b.subs + b.spend + b.refill
    if (!amount) continue
    const who = b.carrier ? t('flow.bill.by', { name: targetName(b.carrier) }) : t('flow.bill.apart', { pay: payName.value })
    rows.push({ key: `cd:${b.cardId}`, node: `cd:${b.cardId}`, name: store.cards.find((c) => c.id === b.cardId)?.name ?? '—', sub: `${when(b.date)} · ${who}`, amount, tone: 'spend', ...(mine && b.carrier !== mine ? { apart: true as const } : {}) })
  }
  for (const x of props.flow.plan.subs) {
    const mapped = loose(`sb:${x.accountId ?? ''}`)
    if (x.accountId !== id || !mapped) continue
    // S-31: from the pay account nobody sends them — off the left over, as a card bill nobody sends
    const who = x.carrier ? t('flow.subsBox.by', { name: targetName(x.carrier) }) : t('flow.bill.apart', { pay: payName.value })
    rows.push({ key: `sb:${id}`, node: `sb:${id}`, name: t('flow.subsNode'), sub: `${datesLabel(mapped.dates ?? [], props.flow.period)} · ${who}`, amount: mapped.amount, tone: 'spend', ...(mine && x.carrier !== mine ? { apart: true as const } : {}) })
  }
  for (const { transfer: x, at } of props.flow.transfers) {
    if (x.fromAccountId !== id) continue
    rows.push({ key: x.id, name: x.name, sub: t('flow.transferOut', { to: accName(x.toAccountId), day: dayOf(at.date) }), amount: x.amount, tone: 'out', transferId: x.id })
  }
  return rows
})
const outSum = computed(() => outs.value.reduce((a, r) => a + (r.apart ? 0 : r.amount), 0))
/**
 * What was really paid minus what was expected from the account (spec 020 D-3, `flow.actualDiff`): the transfer sends the
 * expected amount, so that much less (more, when negative) stays in it. 0 with no actual written down.
 */
const actualOut = computed(() => (node.value?.accountId ? props.flow.actualDiff[node.value.accountId] ?? 0 : 0))
// the balance forecast of the card's account: six months from the month looked at, from its last record
const forecastId = computed(() => {
  const n = node.value
  if (!n) return null
  if (n.kind === 'pay') return props.flow.payAccountId
  if (n.kind === 'target' && n.targetKind !== 'saving' && n.targetKind !== 'invest') return n.accountId ?? null
  return n.accountId ?? null
})
const forecast = computed(() => {
  const id = forecastId.value
  const a = id ? store.accounts.find((x) => x.id === id) : null
  if (!a) return null
  const last = lastBalance(store.balances, a.id)
  if (!last) return { last: null, rows: [] as { ym: string; end: number }[] }
  const off = needsHolidays(store.settings, store.schedules) ? offDays(store.holidaySets, `${addYm(last.date.slice(0, 7), -2)}-01`, `${addYm(ym.value, 8)}-01`) ?? new Set<string>() : new Set<string>()
  const from = ym.value < last.date.slice(0, 7) ? last.date.slice(0, 7) : ym.value
  return { last, rows: (projectAccount(a, store, off, from, 6) ?? []).map((r) => ({ ym: r.ym, end: r.end })) }
})
const fcMax = computed(() => Math.max(1, ...(forecast.value?.rows ?? []).map((r) => Math.abs(r.end))))

// ---------- the remainder ----------
const remainderTarget = computed(() => props.flow.dist.remainderTarget)
// the split is the user's setting: it applies with or without a 여유 전부 target (rc2-15c, review rc2-r10 F-1)
const split = computed(() => splitRemainder(props.flow.dist.remainder, store.remainderSplit))
const ratioSum = computed(() => Math.round(store.remainderSplit.reduce((a, x) => a + x.ratio, 0) * 100))

// ---------- the pay card ----------
const income = computed(() => props.flow.income)
const sentRows = computed(() => props.flow.nodes.filter((n) => n.kind === 'target' && n.targetKind !== 'remainder' && n.amount !== 0))
/** S-31, rc2-13c: what leaves the pay account and no target sends — its regular transfers (보냄) and subscriptions (지출) */
const payOutSent = computed(() => props.flow.plan.payOut.items.filter((i) => i.kind === 'transfer'))
const payOutSpent = computed(() => props.flow.plan.payOut.items.filter((i) => i.kind !== 'transfer')) // subscriptions, and living items of outgo cards (S-35)

// ---------- a card's bill, the subscriptions paid from an account (S-27) ----------
const bill = computed(() => (node.value?.kind === 'card' ? props.flow.plan.cards.find((b) => b.cardId === node.value!.cardId) ?? null : null))
const subsOut = computed(() => (node.value?.kind === 'subs' ? props.flow.plan.subs.find((x) => `sb:${x.accountId ?? ''}` === node.value!.id) ?? null : null))
/**
 * The paying account's whole month (spec 018 S-6, the old '대금 계좌 이체' block, kept on the card's box): every card's
 * spendings and refills through that account, and their sum.
 */
const payout = computed(() => (bill.value ? props.flow.dist.payouts.find((p) => p.accountId === bill.value!.accountId) ?? null : null))
const payoutParts = computed(() => (['card', 'refill'] as const).filter((k) => payout.value && payout.value[k] !== 0))
/** the card of a card's bill, with its paying account (rc2-8d: changed right here) */
const billCards = computed(() => (bill.value ? store.cards.filter((c) => c.id === bill.value!.cardId) : []))
// ---------- a 나가는 만큼 target: what it pays for, each part with its date (S-26); 0-won parts are not listed ----------
const outgoRows = computed(() => (node.value?.outgo?.items ?? []).filter((i) => Math.round(i.amount) !== 0).map((i, n) => ({
  key: `${i.kind}:${i.id}:${n}`,
  kind: i.kind,
  name: i.kind === 'round' || i.kind === 'spendSubs' || (i.kind === 'living' && !i.name) ? t(`flow.part.${i.kind}`) : i.name,
  sub: [i.cardId ? store.cards.find((c) => c.id === i.cardId)?.name : '', i.kind === 'card' ? t('flow.part.card') : '', i.date ? when(i.date) : ''].filter(Boolean).join(' · '),
  amount: i.amount,
})))
const transfer = computed(() => (node.value?.transferId ? transferName(node.value.transferId) ?? null : null))

// ---------- an income card (S-33) ----------
const incomeLine = computed(() => {
  const k = node.value?.kind === 'income' ? node.value.incomeKey : undefined
  if (!k) return null
  if (k.startsWith('x:')) {
    const x = props.flow.income.extras.find((e) => `x:${e.id}` === k)
    return x ? { name: x.name, expected: null as number | null, received: x.amount as number | null, used: x.amount, date: x.date, extra: true, accountId: null as string | null } : null
  }
  const r = props.flow.income.rows.find((x) => x.key === k)
  const item = store.incomes.find((i) => i.id === k)
  return r ? { name: r.name ?? t('flow.salary'), expected: r.expected, received: r.received, used: r.used, date: node.value!.date ?? '', extra: false, accountId: k === 'salary' ? props.flow.payAccountId : item?.accountId ?? null } : null
})
// ---------- an account (allotment) card (S-34) ----------
const allot = computed(() => (node.value?.kind === 'account' && node.value.targetIds ? node.value : null))
const allotTargets = computed(() => (allot.value?.targetIds ?? []).map((id) => props.flow.nodes.find((n) => n.targetId === id)).filter((n): n is FlowNode => !!n).map((n) => {
  const tg = store.targets.find((x) => x.id === n.targetId)
  return { n, label: tg ? `${t(`flow.label.${tg.kind === 'fixed' || tg.kind === 'remainder' ? 'other' : tg.kind}`)} · ${t(`flow.mode.${modeOf(tg)}`)}` : '' }
}))
const allotIn = computed(() => (allot.value ? props.flow.transfers.filter((x) => x.transfer.toAccountId === allot.value!.accountId) : []))
/** the outgo cards attached to the card chosen (an account card, the pay card, an income card) */
const attached = computed(() => (node.value ? props.flow.map.cards.filter((c) => c.kind === 'outgo' && c.source === node.value!.id) : []))
// ---------- an outgo card (S-35) ----------
const outgoMonth = computed(() => (node.value?.kind === 'outgo' ? props.flow.outgo.find((m) => m.card.id === node.value!.outgoId) ?? null : null))
const sourceName = (id: string | undefined) => {
  if (!id) return payName.value
  const c = props.flow.map.cards.find((x) => x.id === id)
  return c ? look(c).title : payName.value
}

// ---------- a phase ----------
const phaseView = computed(() => {
  const p = phase.value
  if (!p) return null
  const start = p.from < ym.value && (p.to === null || ym.value <= p.to) ? ym.value : p.from
  const before = phaseAt(store.phases, addYm(p.from, -1))
  const amounts = store.targets.filter((x) => Object.hasOwn(p.amounts, x.id)).map((x) => ({ id: x.id, name: x.name, now: p.amounts[x.id] ?? 0, was: before && before.id !== p.id ? before.amounts[x.id] ?? null : null }))
  const f = flowAt(store, start)
  const d = monthMoney(store, start).dist
  const parts: RatioPart[] = BAR_KEYS.map((k) => ({ label: barName(k), amount: manLegend(f.parts[k]), value: f.parts[k], tone: BAR_TONE[k], color: barColor(k), tip: t('flow.barTip', { name: barName(k), amount: fmtMoney(f.parts[k]) }) }))
  return { p, no: numbers.value[p.id] ?? 0, start, amounts, parts, rest: d.remainder, totals: f.totals }
})
</script>

<template>
  <aside class="fpanel card fbox" :class="{ inph: phone }" :aria-label="node ? look(node).title : phase ? phase.name : t('flow.thisMonth')" data-testid="flow-box">
    <!-- nothing chosen: to do, the transfer schedule, the phases -->
    <template v-if="!node && !phaseView">
      <div class="ph"><div class="pht"><h2>{{ ym === thisYm() ? t('flow.thisMonth') : t('flow.monthBox', { ym: ymLabel(ym) }) }}</h2></div></div>
      <InfoSection :title="t('flow.todo')">
        <p v-if="!unlinked.length && !short" class="hint">{{ t('flow.noTodo') }}</p>
        <div v-for="n in unlinked" :key="n.id" class="todo" data-testid="todo-unlinked">
          <Icon name="alert" :size="18" class="ti" />
          <span class="tt"><b>{{ t('flow.unlinkedTitle', { name: n.name ?? '', amount: fmtMoney(n.amount) }) }}</b><small>{{ t('flow.unlinkedText') }}</small></span>
          <button class="btn sm" type="button" @click="emit('link', n.targetId!)">{{ t('flow.pickAccount') }}</button>
        </div>
        <div v-if="short" class="todo" data-testid="todo-short">
          <Icon name="alert" :size="18" class="ti" />
          <span class="tt"><b>{{ t('flow.shortTitle') }}</b><small>{{ t(flow.totals.left < 0 ? 'flow.shortTargets' : 'flow.shortText', { amount: fmtMoney(-flow.totals.rest) }) }}</small></span>
          <button class="btn sm" type="button" @click="emit('select', { node: 'pay' })">{{ t('flow.see') }}</button>
        </div>
      </InfoSection>
      <InfoSection :title="t('flow.schedule')">
        <div class="srow"><span class="dchip num">{{ t('flow.day', { n: dayOf(flow.transferDate) }) }}</span><span class="sn">{{ t('flow.schedPay', { from: payName, n: sentTo }) }}</span><b class="num">{{ fmtMoney(flow.totals.sent - (flow.dist.payOutSent ?? 0)) }}</b></div>
        <button v-for="x in flow.transfers" :key="x.transfer.id" class="srow click" type="button" data-testid="sched-transfer" @click="emit('editTransfer', x.transfer.id)">
          <span class="dchip num">{{ t('flow.day', { n: dayOf(x.at.date) }) }}</span><span class="sn">{{ accName(x.transfer.fromAccountId) }} → {{ accName(x.transfer.toAccountId) }}</span><b class="num">{{ fmtMoney(x.transfer.amount) }}</b>
        </button>
      </InfoSection>
      <InfoSection :title="t('flow.phases')">
        <template #right><button class="lnk" type="button" data-testid="add-phase" @click="emit('addPhase')"><Icon name="k-plus" :size="16" />{{ t('flow.addPhase') }}</button></template>
        <p v-if="!phaseRows.length" class="hint">{{ t('flow.noPhase') }}</p>
        <button v-for="r in phaseRows" :key="r.p.id" class="prow" type="button" data-testid="phase-row" :data-phase="r.p.name" @click="emit('select', { phase: r.p.id })">
          <span class="pno" :style="phaseColors(r.no)">{{ t('payroll.phaseNo', { n: r.no }) }}</span>
          <span class="pn"><b>{{ r.p.name }}</b><small class="num">{{ ymLabel(r.p.from) }} ~ {{ r.p.to ? ymLabel(r.p.to) : t('flow.ongoing') }}</small><small v-if="r.p.note" class="pmemo">{{ r.p.note }}</small></span>
          <span v-if="r.now" class="pill ok">{{ t('flow.now') }}</span>
        </button>
      </InfoSection>
      <InfoSection v-if="drawn.absent.length" :title="t('flow.absent.title', { n: drawn.absent.length })" data-testid="absent">
        <template #right><IconButton :icon="absentOpen ? 'chev-d' : 'chev-r'" size="sm" :label="t('flow.absent.title', { n: drawn.absent.length })" :expanded="absentOpen" data-testid="absent-toggle" @click="absentOpen = !absentOpen" /></template>
        <template v-if="absentOpen">
          <small class="hint">{{ t('flow.absent.hint') }}</small>
          <div v-for="n in drawn.absent" :key="n.id" class="lrow" data-testid="absent-row" :data-name="n.name">
            <span class="atile" :style="{ background: soft(look(n).tone), color: ink(look(n).tone) }" aria-hidden="true"><Icon :name="look(n).icon" :size="16" /></span>
            <button class="ln aname" type="button" @click="emit('select', { node: n.id })">{{ n.name }}<small>{{ n.targetKind ? t(`flow.label.${n.targetKind === 'fixed' || n.targetKind === 'remainder' ? 'other' : n.targetKind}`) : '' }}</small></button>
            <IconButton icon="pencil" size="sm" variant="pri" :label="t('flow.absent.edit', { name: n.name ?? '' })" @click="emit('editTarget', n.targetId!)" />
          </div>
        </template>
      </InfoSection>
    </template>

    <!-- a phase -->
    <template v-else-if="phaseView">
      <div class="ph">
        <span class="pno" :style="phaseColors(phaseView.no)">{{ t('payroll.phaseNo', { n: phaseView.no }) }}</span>
        <div class="pht"><h2>{{ phaseView.p.name }}</h2><p class="hint num">{{ ymLabel(phaseView.p.from) }} ~ {{ phaseView.p.to ? ymLabel(phaseView.p.to) : t('flow.ongoing') }}</p></div>
        <IconButton icon="pencil" variant="pri" :label="t('payroll.editPhaseOf', { name: phaseView.p.name })" @click="emit('editPhase', phaseView.p.id)" />
        <IconButton v-if="!phone" icon="k-x" :label="t('flow.close')" @click="emit('close')" />
      </div>
      <InfoSection v-if="phaseView.amounts.length" :title="t('flow.phaseFrom', { ym: ymLabel(phaseView.p.from) })">
        <div v-for="a in phaseView.amounts" :key="a.id" class="kv"><span>{{ a.name }}</span><span class="num"><s v-if="a.was !== null && a.was !== a.now" class="was">{{ fmtMoney(a.was) }}</s><b>{{ fmtMoney(a.now) }}</b></span></div>
      </InfoSection>
      <InfoSection :title="t('flow.phaseRest', { ym: ymLabel(phaseView.start) })">
        <template #right><b class="num big" :class="{ bad: phaseView.rest < 0 }">{{ fmtMoney(phaseView.rest) }}</b></template>
        <RatioBar :parts="phaseView.parts" :label="t('flow.bar')" :height="16" />
        <small class="hint num">{{ t('flow.kLeft', { amount: fmtMoney(phaseView.totals.left) }) }} · {{ t('flow.kSpend', { amount: fmtMoney(-phaseView.totals.spend) }) }}</small>
        <small v-if="phaseView.p.note" class="hint">{{ phaseView.p.note }}</small>
      </InfoSection>
      <div class="foot">
        <button class="btn sm" type="button" @click="emit('month', phaseView.start)">{{ t('flow.phaseGo', { ym: ymLabel(phaseView.start) }) }}</button>
        <button class="btn sm" type="button" @click="emit('addPhase')"><Icon name="k-plus" :size="16" />{{ t('flow.addPhase') }}</button>
      </div>
    </template>

    <!-- a card -->
    <template v-else-if="node">
      <div class="ph">
        <span class="tile" :data-icon="look(node).icon" :style="{ background: soft(look(node).tone), color: ink(look(node).tone) }" aria-hidden="true"><Icon :name="look(node).icon" :size="20" /></span>
        <div class="pht">
          <h2>{{ look(node).title }}</h2>
          <p class="hint">
            <template v-if="node.kind === 'target'">{{ node.unlinked ? t('flow.noAccount') : node.accountId ? [accName(node.accountId), bankLine(store.accounts.find((a) => a.id === node!.accountId) ?? {})].filter(Boolean).join(' · ') : '' }}<template v-if="node.targetKind"> · {{ labelLine(node.targetKind) }}</template></template>
            <template v-else-if="node.kind === 'pay'">{{ flow.payAccountId ? bankLine(store.accounts.find((a) => a.id === flow.payAccountId) ?? {}) : t('payroll.payAccountNone') }}</template>
            <template v-else-if="node.kind === 'transfer' && transfer">{{ transfer.name }}</template>
            <template v-else-if="node.kind === 'account'">{{ bankLine(store.accounts.find((a) => a.id === node!.accountId) ?? {}) }}</template>
            <template v-else-if="node.kind === 'income' && incomeLine">{{ incomeLine.extra ? t('flow.inc.extra') : t('flow.inc.title') }} · {{ dateLabel(incomeLine.date, flow.period) }}</template>
            <template v-else-if="node.kind === 'outgo'">{{ t(`flow.oc.kind.${node.outgoKind ?? 'regular'}`) }} · {{ t('flow.oc.on', { name: sourceName(node.source) }) }}</template>
          </p>
        </div>
        <IconButton v-if="node.kind === 'target'" icon="pencil" variant="pri" :label="t('flow.editOf', { name: node.name ?? '' })" @click="emit('editTarget', node.targetId!)" />
        <IconButton v-if="node.kind === 'transfer'" icon="pencil" variant="pri" :label="t('flow.editOf', { name: transfer?.name ?? '' })" @click="emit('editTransfer', node.transferId!)" />
        <IconButton v-if="node.kind === 'outgo'" icon="pencil" variant="pri" :label="t('flow.oc.edit', { name: look(node).title })" data-testid="edit-outgo" @click="emit('editOutgo', node.outgoId!)" />
        <IconButton v-if="!phone" icon="k-x" :label="t('flow.close')" @click="emit('close')" />
      </div>

      <!-- the pay card: the month's simulation -->
      <template v-if="node.kind === 'pay'">
        <InfoSection :title="t('flow.incoming')">
          <template #right><RouterLink class="lnk" to="/income">{{ t('flow.incomeLink') }} →</RouterLink></template>
          <b class="num huge">{{ fmtMoney(flow.totals.in) }}</b>
          <span v-if="payTried" class="pill warn tryp">{{ t('payroll.payTemp') }}</span>
          <div v-for="r in income.rows" :key="r.key" class="lrow"><i class="dot" :style="{ background: mark('in') }"></i><span class="ln">{{ r.name ?? t('flow.salary') }}<small>{{ t('flow.day', { n: r.day }) }}</small></span>
            <Marker :state="r.received !== null ? 'ok' : 'est'" :name="r.name ?? t('flow.salary')" /><b class="num">{{ fmtMoney(r.used) }}</b></div>
          <div v-for="x in income.extras" :key="x.id" class="lrow"><i class="dot" :style="{ background: mark('in') }"></i><span class="ln">{{ x.name }}<small>{{ t('flow.extra') }} · {{ fmtDate(x.date) }}</small></span><b class="num">{{ fmtMoney(x.amount) }}</b></div>
          <div class="btns"><button class="btn sm" type="button" data-testid="edit-pay" @click="emit('payDialog')">{{ t('payroll.editPay') }}</button></div>
        </InfoSection>
        <InfoSection :title="t('flow.sending')">
          <template #right><b class="num">{{ fmtMoney(flow.totals.sent) }}</b></template>
          <button v-for="n in sentRows" :key="n.id" class="lrow click" type="button" data-testid="sent-row" :data-name="n.name" @click="emit('select', { node: n.id })"><i class="dot" :style="{ background: mark(look(n).tone === 'warn' ? n.tone as Tone : look(n).tone) }"></i><span class="ln">{{ n.name }}<small>{{ t('flow.day', { n: dayOf(n.date) }) }}</small></span><b class="num">{{ fmtMoney(n.amount) }}</b></button>
          <button v-for="x in payOutSent" :key="`tr:${x.id}`" class="lrow click" type="button" data-testid="pay-sent" @click="emit('select', { node: `tr:${x.id}` })"><i class="dot" :style="{ background: mark('out') }"></i><span class="ln">{{ x.name }}<small>{{ t('flow.day', { n: dayOf(x.date) }) }}</small></span><b class="num">{{ fmtMoney(x.amount) }}</b></button>
          <div class="kv tot"><span>{{ t('flow.leftAfter') }}</span><b class="num">{{ fmtMoney(flow.totals.left) }}</b></div>
        </InfoSection>
        <InfoSection :title="t('flow.spendMonth')">
          <template #right><RouterLink class="lnk" to="/spend/general">{{ t('flow.spendLink') }} →</RouterLink></template>
          <p v-if="!flow.spend.items.filter((o) => o.from === 'remainder').length && !payOutSpent.length" class="hint">{{ t('flow.spendNone') }}</p>
          <div v-for="(x, i) in payOutSpent" :key="`po-${i}`" class="lrow" data-testid="pay-spent"><i class="dot" :style="{ background: mark('spend') }"></i><span class="ln">{{ x.name }}<small>{{ fmtDate(x.date) }}</small></span><b class="num">{{ fmtMoney(x.amount) }}</b></div>
          <div v-for="(o, i) in flow.spend.items.filter((x) => x.from === 'remainder')" :key="i" class="lrow"><i class="dot" :style="{ background: mark('spend') }"></i><span class="ln">{{ o.spending.name }}<small>{{ fmtDate(o.round.date) }}</small></span><b class="num">{{ fmtMoney(o.amount) }}</b></div>
          <div class="kv tot" data-testid="rest-line"><span>{{ t('flow.restEq') }}</span><b class="num" :class="{ bad: flow.totals.rest < 0 }">{{ fmtMoney(flow.totals.rest) }}</b></div>
          <p v-if="!remainderTarget" class="hint">{{ t('payroll.leftoverNote') }}</p>
          <div class="btns">
            <button class="btn sm" type="button" @click="emit('view', 'pay')">{{ t('flow.calc') }}</button>
            <!-- W-20 (S-34): the left over is the pay card's, so its split opens here too (also with a 여유 전부 target) -->
            <button class="btn sm" type="button" @click="emit('splitDialog')">{{ t('flow.split') }}</button>
          </div>
        </InfoSection>
      </template>

      <!-- an income card (S-33): what came in, or what is expected; the account it comes into -->
      <template v-else-if="node.kind === 'income' && incomeLine">
        <InfoSection :title="t('flow.inc.used')" data-testid="income-box">
          <template #right><RouterLink class="lnk" to="/income">{{ t('flow.inc.edit') }} →</RouterLink></template>
          <b class="num huge">{{ fmtMoney(incomeLine.used) }}</b>
          <div v-if="incomeLine.expected !== null" class="kv"><span>{{ t('flow.inc.expected') }}</span><b class="num">{{ fmtMoney(incomeLine.expected) }}</b></div>
          <div class="kv"><span>{{ t('flow.inc.received') }}</span><span class="num"><Marker :state="incomeLine.received !== null ? 'ok' : 'est'" :name="incomeLine.name" /> <b>{{ incomeLine.received !== null ? fmtMoney(incomeLine.received) : '—' }}</b></span></div>
          <div class="kv"><span>{{ t('flow.inc.account') }}</span><b>{{ incomeLine.accountId ? accName(incomeLine.accountId) : t('flow.inc.noAccount') }}</b></div>
          <small class="hint">{{ t('flow.inc.pooled', { pay: payName }) }}</small>
          <div class="btns"><button class="btn sm" type="button" data-testid="add-outgo" :aria-label="t('flow.acc.addOutgoLabel', { name: incomeLine.name })" @click="emit('addOutgo', { income: node.incomeKey! })"><Icon name="k-plus" :size="16" />{{ t('flow.acc.addOutgo') }}</button></div>
        </InfoSection>
      </template>

      <!-- an account (allotment) card (S-34): what it gets, by purpose; what comes from other accounts; its outgo cards -->
      <template v-else-if="allot">
        <InfoSection :title="t('flow.acc.targets')" data-testid="allot-box">
          <template #right><b class="num">{{ fmtMoney(flow.map.links.filter((l) => l.to === allot!.id).reduce((a, l) => a + l.amount, 0)) }}</b></template>
          <button v-for="r in allotTargets" :key="r.n.id" class="lrow click" type="button" data-testid="allot-target" :data-name="r.n.name" @click="emit('select', { node: r.n.id })">
            <i class="dot" :style="{ background: mark(r.n.tone as Tone) }"></i><span class="ln">{{ r.n.name }}<small>{{ r.label }} · {{ t('flow.day', { n: dayOf(r.n.date) }) }}</small></span><b class="num">{{ fmtMoney(r.n.amount) }}</b>
          </button>
          <button v-for="x in allotIn" :key="x.transfer.id" class="lrow click" type="button" data-testid="allot-in" @click="emit('select', { node: `tr:${x.transfer.id}` })">
            <!-- a regular transfer's own icon (S-24), else the receiving account's: it is no card of its own since W-20 -->
            <span class="atile" :data-icon="transferIcon(x.transfer, store.accounts.find((a) => a.id === x.transfer.toAccountId))" :style="{ background: soft('out'), color: ink('out') }" aria-hidden="true"><Icon :name="transferIcon(x.transfer, store.accounts.find((a) => a.id === x.transfer.toAccountId))" :size="16" /></span><span class="ln">{{ x.transfer.name }}<small>{{ t('flow.acc.transfersIn') }} · {{ accName(x.transfer.fromAccountId) }} · {{ t('flow.day', { n: dayOf(x.at.date) }) }}</small></span><b class="num">{{ fmtMoney(x.transfer.amount) }}</b>
          </button>
          <p v-if="!flow.map.links.some((l) => l.to === allot!.id)" class="hint" data-testid="own-hint">{{ t('flow.acc.own') }}</p>
          <div class="btns">
            <button class="btn sm" type="button" data-testid="add-outgo" :aria-label="t('flow.acc.addOutgoLabel', { name: look(allot).title })" @click="emit('addOutgo', { accountId: allot.accountId! })"><Icon name="k-plus" :size="16" />{{ t('flow.acc.addOutgo') }}</button>
            <button class="btn sm" type="button" data-testid="add-target-to" :aria-label="t('flow.acc.addTargetLabel', { name: look(allot).title })" @click="emit('addTargetTo', allot.accountId!)"><Icon name="k-plus" :size="16" />{{ t('flow.acc.addTarget') }}</button>
          </div>
        </InfoSection>
      </template>

      <!-- an outgo card (S-35): its items with their month's amounts and dates; a deposit card what goes into its account -->
      <template v-else-if="node.kind === 'outgo' && outgoMonth">
        <InfoSection :title="node.outgoKind === 'deposit' ? t('flow.oc.depositIn') : t('flow.oc.items')" data-testid="outgo-box">
          <b class="num huge">{{ fmtMoney(outgoMonth.amount) }}</b>
          <p v-if="!outgoMonth.parts.length" class="hint">{{ t('flow.oc.none') }}</p>
          <div v-for="(i, n) in outgoMonth.parts" :key="`${i.type}:${i.id}:${n}`" class="lrow" data-testid="outgo-item" :data-type="i.type">
            <i class="dot" :style="{ background: mark(node.outgoKind === 'deposit' ? 'saving' : 'spend') }"></i><span class="ln">{{ i.name }}<small class="num">{{ t(`flow.oc.part.${i.type}`) }} · {{ when(i.date) }}</small></span><b class="num">{{ fmtMoney(i.amount) }}</b>
          </div>
          <small v-if="node.source === 'pay' || node.source?.startsWith('in:')" class="hint">{{ t('flow.oc.leavesPay', { pay: payName }) }}</small>
          <div class="btns"><button class="btn sm" type="button" @click="emit('editOutgo', node.outgoId!)"><Icon name="pencil" :size="16" />{{ t('flow.edit') }}</button></div>
        </InfoSection>
      </template>

      <!-- a target -->
      <template v-else-if="node.kind === 'target'">
        <InfoSection :title="t('flow.received')">
          <template v-if="adjusted" #right><span class="pill warn">{{ t('payroll.adjusted') }}</span></template>
          <span class="amtline"><s v-if="adjusted" class="was num">{{ fmtMoney(adjusted.orig) }}</s><b class="num huge" :class="{ bad: node.amount < 0 }">{{ fmtMoney(node.amount) }}</b></span>
          <small class="hint">{{ t('flow.fromPay', { from: payName, day: dayOf(node.date) }) }} · {{ detail }}<template v-if="adjusted?.reason"> · {{ adjusted.reason }}</template></small>
          <small v-if="node.addedSpend" class="hint">{{ t('flow.addedSpendLine', { amount: fmtMoney(node.addedSpend) }) }}</small>
          <!-- S-26: 나가는 만큼 in parts — each subscription, card, transfer and living item with its date; 0-won parts are not listed -->
          <dl v-if="outgoRows.length" class="parts" data-testid="outgo-parts" :aria-label="t('flow.outgoParts')">
            <div v-for="r in outgoRows" :key="r.key" class="kv" data-testid="outgo-part" :data-part="r.kind"><dt>{{ r.name }}<small v-if="r.sub" class="num">{{ r.sub }}</small></dt><dd class="num">{{ fmtMoney(r.amount) }}</dd></div>
          </dl>
          <RouterLink v-if="menu" class="lnk" :to="menu.to">{{ t('payroll.splitIn', { menu: menu.label }) }}</RouterLink>
          <div class="btns">
            <button v-if="node.targetKind && adjustable(node.targetKind)" class="btn sm" type="button" :aria-label="t('payroll.adjustOf', { name: node.name ?? '' })" @click="emit('adjust', node.targetId!)">{{ t('flow.adjust') }}</button>
            <button v-if="node.targetKind === 'saving' || node.targetKind === 'invest' || node.targetKind === 'remainder'" class="btn sm" type="button" :aria-label="t('payroll.viewOf', { name: node.name ?? '' })" @click="emit('view', node.id)">{{ t('flow.calc') }}</button>
            <!-- S-34: a target with no account picks one (the remainder target with none is the left over itself) -->
            <button v-if="target && !target.accountId && target.kind !== 'remainder'" class="btn sm pri" type="button" @click="emit('link', node.targetId!)">{{ t('flow.pickAccount') }}</button>
            <button v-if="target && sendKind(target) && (target.kind === 'fixed' || modeOf(target) === 'amount')" class="btn sm" type="button" data-testid="change-from" @click="emit('changeFrom', 'target', node.targetId!)"><Icon name="swap" :size="16" />{{ t('flow.change.btn') }}</button>
          </div>
          <small v-if="target && sendKind(target) && (target.fromYm || target.stopYm)" class="hint num" data-testid="target-range">{{ target.fromYm && target.stopYm ? t('flow.range.between', { from: ymLabel(target.fromYm), to: ymLabel(target.stopYm) }) : target.fromYm ? t('flow.range.since', { ym: ymLabel(target.fromYm) }) : t('flow.range.until', { ym: ymLabel(target.stopYm!) }) }}</small>
          <small v-if="target && sendKind(target) && modeOf(target) === 'outgo'" class="hint" data-testid="mode-outgo">{{ t('flow.mode.outgo') }} · {{ t('flow.modeHint.outgo') }}</small>
          <!-- what '조정' does (the old monthly table's foot, S-12 row 3) -->
          <small v-if="node.targetKind && adjustable(node.targetKind)" class="hint" data-testid="adjust-note">{{ t('payroll.simFoot') }}</small>
        </InfoSection>
        <InfoSection v-if="groupRows.length" :title="t('flow.items')">
          <div v-for="r in groupRows" :key="r.account.id" class="lrow"><span class="ln">{{ r.account.name }}<small>{{ bankLine(r.account) }}</small></span><b class="num">{{ fmtMoney(r.amount) }}</b></div>
        </InfoSection>
        <InfoSection v-if="node.targetKind === 'remainder'" :title="t('flow.split')" data-testid="split-box">
          <div v-for="s in store.remainderSplit" :key="s.id" class="lrow"><span class="ln">{{ s.name }}<small class="mono">{{ s.code }} · {{ pctOf(s.ratio) }}%</small></span><b class="num">{{ fmtMoney(split.find((x) => x.id === s.id)?.amount ?? 0) }}</b></div>
          <p v-if="!store.remainderSplit.length" class="hint">{{ t('payroll.splitEmpty') }}</p>
          <small v-if="store.remainderSplit.length && ratioSum !== 100" class="warnt">{{ t('payroll.ratioSum', { n: ratioSum }) }}</small>
          <div class="btns"><button class="btn sm" type="button" @click="emit('splitDialog')">{{ t('flow.split') }}</button></div>
        </InfoSection>
        <InfoSection v-if="target?.note" :title="t('flow.memo')"><p class="memo">{{ target.note }}</p></InfoSection>
      </template>

      <!-- a card's bill (S-27): one card, its date, its subscriptions, spendings and refills, its paying account -->
      <template v-else-if="node.kind === 'card' && bill">
        <InfoSection :title="t('flow.bill.title')" data-testid="bill">
          <template #right><small class="hint num" data-testid="bill-date">{{ t('flow.bill.on', { date: when(bill.date) }) }}</small></template>
          <b class="num huge">{{ fmtMoney(node.amount) }}</b>
          <div v-for="(i, n) in bill.items" :key="n" class="lrow" data-testid="bill-item" :data-part="i.kind">
            <i class="dot" :style="{ background: mark('spend') }"></i><span class="ln">{{ i.name }}<small class="num">{{ t(i.kind === 'sub' ? 'flow.bill.subs' : `flow.bill.${i.kind}`) }} · {{ i.kind === 'sub' ? t('flow.bill.charged', { date: fmtDate(i.date) }) : fmtDate(i.date) }}</small></span><b class="num">{{ fmtMoney(i.amount) }}</b>
          </div>
          <small v-if="!bill.carrier && bill.subsBy" class="hint">{{ t('flow.bill.subsApart', { name: targetName(bill.subsBy) }) }}</small>
        </InfoSection>
        <!-- the paying account's month (spec 018 S-6): what every card of it counts this month -->
        <InfoSection v-if="payout && payoutParts.length" :title="t('payroll.payouts.title')" data-testid="payouts">
          <ul class="po"><li data-testid="payout" :data-account="accName(payout.accountId)"><dl>
            <div v-for="k in payoutParts" :key="k" class="kv" :data-part="k"><dt>{{ t(`payroll.payouts.${k}`) }}</dt><dd class="num">{{ fmtMoney(payout[k]) }}</dd></div>
            <div class="kv tot" data-part="total"><dt>{{ t('payroll.payouts.total') }}</dt><dd class="num">{{ fmtMoney(payout.card + payout.refill) }}</dd></div>
          </dl></li></ul>
          <!-- who pays it (rc2-11 item 2): the 나가는 만큼 target that sends this account's card money, else the left over -->
          <small class="hint" data-testid="payout-hint">{{ bill.carrier ? t('flow.bill.accountHintBy', { name: accName(payout.accountId), target: targetName(bill.carrier) }) : t('flow.bill.accountHint', { name: accName(payout.accountId) }) }}</small>
        </InfoSection>
        <!-- rc2-8d: the card and the account it is paid from, changed here -->
        <InfoSection v-if="billCards.length" :title="t('flow.cardPay.section')" data-testid="bill-cards">
          <div v-for="c in billCards" :key="c.id" class="lrow" data-testid="bill-card" :data-card="c.id">
            <i class="dot" :style="{ background: mark('spend') }"></i>
            <span class="ln">{{ c.name }}<small data-testid="bill-card-account">{{ c.accountId ? t('flow.cardPay.line', { name: accName(c.accountId) }) : t('flow.cardPay.none') }}</small></span>
            <button class="btn sm" type="button" :aria-label="t('flow.cardPay.changeOf', { name: c.name })" data-testid="card-pay-change" @click="emit('cardAccount', c.id)">{{ t('flow.cardPay.change') }}</button>
          </div>
        </InfoSection>
        <InfoSection :title="t('flow.bill.who')">
          <button v-if="bill.carrier" class="lrow click" type="button" data-testid="bill-carrier" @click="emit('select', { node: `t:${bill.carrier}` })"><i class="dot" :style="{ background: mark('spend') }"></i><span class="ln">{{ t('flow.bill.by', { name: targetName(bill.carrier) }) }}</span></button>
          <p v-else class="hint" data-testid="bill-apart">{{ t('flow.bill.apart', { pay: payName }) }}</p>
        </InfoSection>
      </template>

      <!-- the subscriptions paid straight from an account (S-27): each charge on its date -->
      <template v-else-if="node.kind === 'subs' && subsOut">
        <InfoSection :title="t('flow.subsBox.title')" data-testid="subs-out">
          <b class="num huge">{{ fmtMoney(node.amount) }}</b>
          <div v-for="(i, n) in subsOut.items" :key="n" class="lrow" data-testid="subs-item"><i class="dot" :style="{ background: mark('spend') }"></i><span class="ln">{{ i.name }}<small class="num">{{ when(i.date) }}</small></span><b class="num">{{ fmtMoney(i.amount) }}</b></div>
          <button v-if="subsOut.carrier" class="lrow click" type="button" @click="emit('select', { node: `t:${subsOut.carrier}` })"><i class="dot" :style="{ background: mark('spend') }"></i><span class="ln">{{ t('flow.subsBox.by', { name: targetName(subsOut.carrier) }) }}</span></button>
          <!-- S-31: paid straight from the pay account: off the left over, nobody sends it -->
          <div v-else class="lrow" data-testid="subs-apart"><i class="dot" :style="{ background: mark('spend') }"></i><span class="ln">{{ t('flow.bill.apart', { pay: payName }) }}</span></div>
        </InfoSection>
      </template>

      <!-- a regular transfer -->
      <template v-else-if="node.kind === 'transfer' && transfer">
        <InfoSection :title="t('flow.received')">
          <b class="num huge">{{ fmtMoney(transfer.amount) }}</b>
          <small class="hint">{{ accName(transfer.fromAccountId) }} → {{ accName(transfer.toAccountId) }}</small>
          <small class="hint num">{{ transfer.stopYm ? t('flow.transferWhenTo', { day: transfer.day, from: ymLabel(transfer.fromYm), to: ymLabel(transfer.stopYm) }) : t('flow.transferWhen', { day: transfer.day, from: ymLabel(transfer.fromYm) }) }}</small>
          <div class="btns"><button class="btn sm" type="button" data-testid="change-from" @click="emit('changeFrom', 'transfer', transfer.id)"><Icon name="swap" :size="16" />{{ t('flow.change.btn') }}</button></div>
        </InfoSection>
      </template>

      <!-- what leaves the card's account and what stays -->
      <InfoSection v-if="outs.length" :title="t('flow.outgoing')">
        <component :is="r.transferId || r.node ? 'button' : 'div'" v-for="r in outs" :key="r.key" class="lrow" :class="{ click: !!(r.transferId || r.node) }" :type="r.transferId || r.node ? 'button' : undefined" data-testid="out-row" :data-node="r.node" @click="r.transferId ? emit('editTransfer', r.transferId) : r.node && emit('select', { node: r.node })">
          <i class="dot" :style="{ background: mark(r.tone) }"></i><span class="ln">{{ r.name }}<small class="num">{{ r.sub }}</small></span><b class="num" :class="{ apart: r.apart }">{{ fmtMoney(r.amount) }}</b>
        </component>
        <!-- an account whose transfers leave its own balance (rc2-11 item 3) -->
        <small v-if="node.kind === 'account' && !node.targetIds" class="hint" data-testid="own-hint">{{ t('flow.ownHint') }}</small>
        <div v-if="node.kind === 'target'" class="kv tot"><span>{{ t('flow.leftHere') }}</span><b class="num" :style="{ color: ink('rest') }" data-testid="left-here">{{ fmtMoney(Math.max(0, node.amount) - outSum - actualOut) }}</b></div>
        <small v-if="node.kind === 'target' && actualOut" class="hint num" data-testid="left-actual">{{ t(actualOut > 0 ? 'flow.leftActualMore' : 'flow.leftActualLess', { amount: fmtMoney(Math.abs(actualOut)) }) }}</small>
      </InfoSection>
      <!-- the outgo cards attached here (S-35) -->
      <InfoSection v-if="attached.length || node.kind === 'pay'" :title="t('flow.oc.items')" data-testid="attached">
        <button v-for="c in attached" :key="c.id" class="lrow click" type="button" data-testid="attached-row" :data-node="c.id" @click="emit('select', { node: c.id })">
          <i class="dot" :style="{ background: mark(c.outgoKind === 'deposit' ? 'saving' : 'spend') }"></i><span class="ln">{{ look(c).title }}<small>{{ t(`flow.oc.kind.${c.outgoKind ?? 'regular'}`) }} · {{ when(c.date) }}</small></span><b class="num">{{ fmtMoney(c.amount) }}</b>
        </button>
        <div v-if="node.kind === 'pay'" class="btns"><button class="btn sm" type="button" data-testid="add-outgo" :aria-label="t('flow.acc.addOutgoLabel', { name: payName })" @click="emit('addOutgo', flow.payAccountId ? { accountId: flow.payAccountId } : { income: 'salary' })"><Icon name="k-plus" :size="16" />{{ t('flow.acc.addOutgo') }}</button></div>
      </InfoSection>
      <InfoSection v-if="forecast" :title="t('flow.forecast')">
        <template v-if="forecast.last" #right><small class="hint num">{{ t('flow.forecastLast', { date: fmtDate(forecast.last.date), amount: fmtMoney(forecast.last.amount) }) }}</small></template>
        <p v-if="!forecast.rows.length" class="hint">{{ t('flow.forecastNone') }}</p>
        <div v-else class="mini" role="img" :aria-label="forecast.rows.map((r) => `${ymLabel(r.ym)} ${fmtMoney(r.end)}`).join(', ')">
          <span v-for="r in forecast.rows" :key="r.ym" class="mcol" :class="{ on: r.ym === ym }"><i :style="{ height: `${Math.max(4, (Math.abs(r.end) / fcMax) * 56)}px`, background: r.end < 0 ? 'var(--warn)' : undefined }"></i><small class="num">{{ Number(r.ym.slice(5)) }}</small></span>
        </div>
        <div v-if="forecast.rows.length" class="kv"><small class="hint num">{{ t('flow.forecastAt', { ym: ymLabel(forecast.rows[0]!.ym), amount: fmtMoney(forecast.rows[0]!.end) }) }}</small><b class="num">{{ ymLabel(forecast.rows.at(-1)!.ym) }} {{ fmtMoney(forecast.rows.at(-1)!.end) }}</b></div>
      </InfoSection>
      <div v-if="forecastId || node.kind === 'pay'" class="foot">
        <button v-if="forecastId" class="btn sm" type="button" @click="emit('openAccount', forecastId)">{{ t('flow.openAccount') }}</button>
        <button v-if="forecastId || node.kind === 'pay'" class="btn sm" type="button" data-testid="send-on" @click="emit('addTransfer', node.kind === 'pay' ? undefined : forecastId!)"><Icon name="k-plus" :size="16" />{{ t('flow.sendOn') }}</button>
        <button v-if="node.kind === 'pay'" class="btn sm pri" type="button" @click="emit('payDialog')">{{ t('flow.tryPay') }}</button>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.fbox{flex:none;width:100%}
.fbox.inph{border:0;background:transparent}
.fbox.inph .ph h2{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.fbox .ph{align-items:center}
.tile{flex:none;width:40px;height:40px;border-radius:10px;display:grid;place-items:center}
.pno{flex:none;display:inline-flex;align-items:center;height:24px;padding:0 8px;border-radius:6px;background:var(--fill);color:var(--text-2);font-size:12px;font-weight:700;white-space:nowrap}
.hint{font-size:12px;color:var(--subtle);margin:0}
.todo{display:flex;align-items:center;gap:10px;padding:12px;border:1px solid color-mix(in srgb,var(--warn) 35%,transparent);border-radius:8px;background:var(--warn-soft)}
.todo .ti{flex:none;color:var(--warn-text)}
.tt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.tt b{font-size:14px;overflow-wrap:anywhere}
.tt small{font-size:12px;color:var(--warn-text);overflow-wrap:anywhere}
.srow{display:flex;align-items:center;gap:10px;min-height:36px;width:100%;padding:0;border:0;background:none;color:var(--text);font:inherit;text-align:left}
.srow.click{cursor:pointer;border-radius:6px}
.srow.click:hover{background:var(--surface-2)}
.dchip{flex:none;min-width:40px;padding:2px 6px;border-radius:5px;background:var(--fill);font-size:12px;font-weight:700;text-align:center}
.sn{flex:1;min-width:0;font-size:14px;overflow-wrap:anywhere}
.lnk{display:inline-flex;align-items:center;gap:4px;padding:0;border:0;background:none;color:var(--primary-text);font:inherit;font-size:13px;font-weight:600;text-decoration:none;cursor:pointer}
.prow{display:flex;align-items:center;gap:10px;width:100%;padding:6px 4px;border:0;border-radius:6px;background:none;color:var(--text);font:inherit;text-align:left;cursor:pointer}
.prow:hover{background:var(--surface-2)}
.pn{flex:1;min-width:0;display:flex;flex-direction:column}
.pn b{font-size:14px;font-weight:600;overflow-wrap:anywhere}
.pn small{font-size:12px;color:var(--subtle)}
.pmemo{overflow-wrap:anywhere}
.kv{display:flex;align-items:baseline;justify-content:space-between;gap:10px;font-size:14px}
.kv > span:first-child{color:var(--muted);overflow-wrap:anywhere;min-width:0}
.kv.tot{padding-top:8px;border-top:1px solid var(--divider);font-weight:600}
.po{list-style:none;margin:0;padding:0}
.po dl{margin:0;display:flex;flex-direction:column;gap:6px}
.po dt{color:var(--muted)}
.po dd{margin:0;font-weight:700;white-space:nowrap}
.was{margin-right:8px;color:var(--subtle);font-weight:400;font-size:13px}
.big{font-size:17px;font-weight:800}
.huge{font-size:22px;font-weight:800;letter-spacing:-.02em}
.bad{color:var(--warn-text)}
.amtline{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px}
.tryp{align-self:flex-start}
.lrow{display:flex;align-items:center;gap:10px;width:100%;min-height:40px;padding:2px 0;border:0;background:none;color:var(--text);font:inherit;text-align:left}
.lrow.click{cursor:pointer;border-radius:6px}
.lrow.click:hover{background:var(--surface-2)}
.lrow .dot{flex:none;width:8px;height:8px;border-radius:50%}
.lrow .ln{flex:1;min-width:0;display:flex;flex-direction:column;font-size:14px;overflow-wrap:anywhere}
.lrow .ln small{font-size:12px;color:var(--subtle)}
.lrow b{flex:none;font-size:15px;font-weight:700;white-space:nowrap}
.btns{display:flex;flex-wrap:wrap;gap:8px}
.memo{margin:0;font-size:14px;overflow-wrap:anywhere}
.warnt{font-size:12px;color:var(--warn-text)}
.mini{display:flex;align-items:flex-end;gap:8px;height:80px}
.mcol{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px}
.mcol i{display:block;width:100%;max-width:36px;border-radius:3px 3px 0 0;background:var(--bal)}
.mcol.on i{background:var(--primary)}
.mcol small{font-size:11px;color:var(--subtle)}
.mcol.on small{color:var(--primary-text);font-weight:700}
.foot{flex-wrap:wrap}
.mono{font-family:var(--f-mono,monospace)}
.atile{flex:none;width:28px;height:28px;border-radius:8px;display:grid;place-items:center}
.lrow .kin{flex:1;min-width:0;padding:0}
.lrow .aname{padding:0;border:0;background:none;color:var(--text);font:inherit;font-size:14px;text-align:left;cursor:pointer}
.lrow .aname:hover{color:var(--primary-text)}
.lrow b.apart{color:var(--subtle);font-weight:600}
.parts{margin:0;display:flex;flex-direction:column;gap:4px;padding:8px 10px;border-radius:8px;background:var(--surface-2)}
.parts dt{color:var(--muted);min-width:0;overflow-wrap:anywhere}
.parts dt small{display:block;font-size:12px;color:var(--subtle)}
.parts dd{margin:0;font-weight:700;white-space:nowrap}
</style>
