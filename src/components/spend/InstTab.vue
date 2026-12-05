<script setup lang="ts">
import { computed, ref } from 'vue'

import type { Card, Spending, SpendingRound } from '../../data/types'
import { t } from '../../i18n'
import type { ActualOf } from '../../lib/actuals'
import {
  addYm,
  billingDayOf,
  cardBillDate,
  cardBillYm,
  needsHolidays,
  spendingIn,
  spendingKrw,
  ymLabel,
} from '../../lib/calc'
import { downloadCsv } from '../../lib/csv'
import { fmtDate, fmtMoney } from '../../lib/display'
// 할부 tab (spec 011 S-4, S-6, S-7; spec 022 R-4: the design's cards — name and its line, the round amount, the state,
// 실제 금액 넣기, the 회차 띠 with 냄 · 다음 · 남음). Kept from the screen before (R-5): the filters (진행 중 / 완료 / 전체,
// 내는 방식), the picked one's details (총액 · 회당 · 낸 금액 · 남은 금액, how it is paid and where it counts, the rounds
// table with each round's 고치기, the notes and memo), 고치기 (SpendEditor), 중도 완납, 취소 / 다시 켜기, and the three
// summary cards. A buffer use (spec 013 S-8) is listed here too: its rounds are the refills. Every number from calc.ts.
import { vEll } from '../../lib/ell'
import { monthShort } from '../../lib/format'
import { offDays } from '../../lib/holidays-lazy'
import { monthBasis, roundYmOf, ymOfDay } from '../../lib/month'
import { spendingCsvRows } from '../../lib/spending-csv'
import { store, upsertSpending } from '../../lib/store'
import { vTip } from '../../lib/tooltip'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import EmptyState from '../ui/EmptyState.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconButton from '../ui/IconButton.vue'
import KvTiles from '../ui/KvTiles.vue'
import Mark from '../ui/Mark.vue'
import MiniBars from '../ui/MiniBars.vue'
import Note from '../ui/Note.vue'
import PanelRow from '../ui/PanelRow.vue'
import Pill from '../ui/Pill.vue'
import RatioBar from '../ui/RatioBar.vue'
import RoundStrip from '../ui/RoundStrip.vue'
import Seg from '../ui/Seg.vue'
import { mark, NONE } from '../ui/tone'
import PayOffDialog from './PayOffDialog.vue'
import RoundEditor from './RoundEditor.vue'
import { markFor } from './useActual'

const props = defineProps<{ ym: string }>()
const emit = defineEmits<{
  edit: [s: Spending]
  actual: [of: Extract<ActualOf, { kind: 'round' }>, name: string, when: string]
}>()

// the month a date lies in: the one whose period holds it (spec 018 S-3)
const mon = (d: string) => monthShort(Number(ymOfDay(d).slice(5, 7)))
const monOf = (m: string) => monthShort(Number(m.slice(5, 7)))
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const ymText = (d: string) => ymLabel(ymOfDay(d)).replace('.', '. ')
/** The card bill date of a buffer use (its note): the first billing date after the card's usage period, moved for holidays. */
function billOf(s: Spending, card: Card | null) {
  const ym = cardBillYm(s.bought, card, store.settings)
  const off = !needsHolidays(store.settings, store.schedules)
    ? new Set<string>()
    : (offDays(store.holidaySets, `${addYm(ym, -1)}-01`, `${addYm(ym, 2)}-01`) ?? new Set<string>())
  return cardBillDate(s.bought, card, store.settings, off)
}

const inst = computed(() => store.spendings.filter((s) => s.how !== 'lump'))
/** The KRW principal as it was fixed when the spending was saved: its own rate and buffer (S-3). */
const principalOf = (s: Spending) =>
  spendingKrw(s.amount, s.currency, {
    fxRate: s.fxRate ?? store.settings.fxRate,
    fxBuffer: s.fxBuffer ?? store.settings.fxBuffer,
  })
/** The total: the principal plus the fee (only a card installment has one). */
const totalOf = (s: Spending) =>
  principalOf(s) + (s.how === 'installment' && s.payBy === 'card' ? s.fee : 0)

const items = computed(() =>
  inst.value.map((s) => {
    const live = s.rounds.filter((r) => r.state !== 'merged').sort((a, b) => a.no - b.no)
    const left = live.filter((r) => r.state === 'left')
    const paid = live.filter((r) => r.state === 'paid')
    const next = s.cancelled ? undefined : left[0]
    const last = live[live.length - 1]
    const sum = (l: SpendingRound[]) => l.reduce((a, r) => a + r.amount, 0)
    // the round the page's month counts (a card bill with the pay before it, spec 018 S-5): its actual amount is written here
    const now = s.cancelled ? undefined : live.find((r) => roundYmOf(s, r) === props.ym)
    return {
      s,
      live,
      left,
      paid,
      next,
      last,
      now,
      n: live.length,
      paidN: paid.length,
      leftSum: sum(left),
      paidSum: sum(paid),
      liveSum: sum(live),
      done: !left.length,
      active: !s.cancelled && !!left.length,
    }
  }),
)
type Item = (typeof items.value)[number]

// ---------- filters and the list (next round first; the ones with none last, latest ended first) ----------
const status = ref<'on' | 'done' | 'all'>('on')
const how = ref<'' | 'installment' | 'split' | 'buffer'>('')
const inStatus = (i: Item, id: string) => id === 'all' || (id === 'on' ? i.active : i.done)
const statusOpts = computed(() =>
  (['on', 'done', 'all'] as const).map((id) => ({
    id,
    label: t(`spending.inst.filter.${id}` as 'spending.inst.filter.on'),
    count: items.value.filter((i) => inStatus(i, id)).length,
  })),
)
const howOpts = computed(() => [
  ['', t('spending.inst.how.all')] as const,
  ['installment', t('spending.inst.how.installment')] as const,
  ['split', t('spending.inst.how.split')] as const,
  ['buffer', t('spending.inst.how.buffer')] as const,
])
const shown = computed(() =>
  items.value
    .filter((i) => inStatus(i, status.value) && (!how.value || i.s.how === how.value))
    .sort((a, b) => {
      const x = a.next?.date,
        y = b.next?.date
      if (x && y) return x < y ? -1 : x > y ? 1 : a.s.name.localeCompare(b.s.name)
      if (x || y) return x ? -1 : 1
      const p = a.last?.date ?? '',
        q = b.last?.date ?? ''
      return p < q ? 1 : p > q ? -1 : a.s.name.localeCompare(b.s.name)
    }),
)

/** The page's CSV button (spec 013 S-17): the spendings shown with these filters, one row per round. */
function exportCsv() {
  downloadCsv(
    `allot-spending-installments-${props.ym}.csv`,
    spendingCsvRows(shown.value.map((i) => i.s)),
  )
}
defineExpose({ exportCsv })

const howText = (s: Spending) =>
  `${t(`spending.inst.howText.${s.how as 'installment'}`, { n: s.count })}${s.how === 'installment' ? ` · ${s.fee > 0 ? t('spending.inst.withFee') : t('spending.inst.free')}` : ''}`
/** A card in the list: the design's lines, the strip and its legend. */
const card = (i: Item) => {
  const r = i.now ?? i.next ?? i.last
  const of = i.now ? { kind: 'round' as const, spending: i.s, round: i.now } : null
  const nextNo = i.next?.no
  const cells = i.live.map((x) => {
    const st =
      x.state === 'paid'
        ? ('paid' as const)
        : x.no === nextNo
          ? ('next' as const)
          : ('left' as const)
    const what =
      st === 'paid'
        ? t('spending.inst.st.paid')
        : st === 'next'
          ? t('spending.inst.st.next')
          : t('spending.inst.st.left')
    return {
      state: st,
      tip: `${roundLabel(i.s, x.no)} · ${what} · ${md(x.date)} · ${fmtMoney(x.amount)}`,
    }
  })
  const legend = [
    {
      state: 'paid' as const,
      label: t('spending.inst.st.paid'),
      value: t('spending.d22.legendN', { n: i.paidN, amount: fmtMoney(i.paidSum) }),
    },
    {
      state: 'next' as const,
      label: t('spending.inst.st.next'),
      value: i.next
        ? t('spending.d22.legendNext', { no: i.next.no, date: md(i.next.date) })
        : t('spending.d22.none'),
    },
    {
      state: 'left' as const,
      label: t('spending.inst.st.left'),
      value: t('spending.d22.legendN', { n: s(i).leftN, amount: fmtMoney(s(i).leftSum) }),
    },
  ]
  const state = i.s.cancelled
    ? t('spending.inst.state.cancelled')
    : i.done
      ? t('spending.inst.state.done')
      : t('spending.inst.state.active')
  return {
    i,
    of,
    amount: fmtMoney(r?.amount ?? 0),
    eachLbl: t(`spending.inst.eachLbl.${i.s.how as 'installment'}`),
    cells,
    legend,
    state,
    mk: of ? markFor(of, i.s.name) : null,
    note: [
      howText(i.s),
      i.next
        ? t('spending.inst.next', { date: md(i.next.date) })
        : i.s.cancelled && i.left.length
          ? t('spending.inst.cancelledNext')
          : t('spending.inst.finished', { ym: i.last ? ymText(i.last.date) : '—' }),
      payShort(i.s),
    ]
      .filter(Boolean)
      .join(' · '),
    off: i.s.cancelled || i.done,
  }
}
/** A cancelled one's rounds left count nowhere: 남음 shows them as 0. */
const s = (i: Item) => ({
  leftN: i.s.cancelled ? 0 : i.left.length,
  leftSum: i.s.cancelled ? 0 : i.leftSum,
})
const payShort = (x: Spending) => {
  const c = x.cardId ? store.cards.find((y) => y.id === x.cardId) : undefined
  if (c) return c.name + (c.last4 ? ` ${c.last4}` : '')
  return t(`spending.gen.pay.${x.payBy}` as 'spending.gen.pay.card')
}
const list = computed(() => shown.value.map(card))

// ---------- the three cards (S-7) ----------
const k1 = computed(() => {
  const on = items.value.filter((i) => i.active)
  const cardN = on.filter((i) => i.s.how === 'installment').length
  const buffer = on.filter((i) => i.s.how === 'buffer').length
  return {
    n: on.length,
    left: on.reduce((a, i) => a + i.leftSum, 0),
    sub:
      t('spending.inst.k1Sub', { card: cardN, split: on.length - cardN - buffer }) +
      (buffer ? t('spending.inst.k1SubBuffer', { n: buffer }) : ''),
    rows: on.map((i) => ({
      key: i.s.id,
      name: t('spending.inst.progLabel', { name: i.s.name, done: i.paidN, n: i.n }),
      v: i.leftSum,
    })),
  }
})
const k2 = computed(() => {
  const months = Array.from({ length: 6 }, (_, k) => addYm(props.ym, k))
  const per = months.map((m) => {
    const x = spendingIn(inst.value, m, monthBasis.value)
    return { m, v: x.remainder + x.subs, n: x.items.length }
  })
  const max = Math.max(0, ...per.map((p) => p.v))
  const top = max ? per.find((p) => p.v === max) : undefined
  return {
    badge: `${monOf(months[0]!)} ~ ${monOf(months[5]!)}`,
    value: per[0]!.v,
    right: `${monOf(per[1]!.m)} ${fmtMoney(per[1]!.v)}`,
    sub:
      t('spending.inst.k2Sub', { now: per[0]!.n, next: per[1]!.n }) +
      (top ? t('spending.inst.k2Top', { month: monOf(top.m) }) : ''),
    bars: per.map((p, k) => ({
      label: monOf(p.m),
      value: p.v,
      current: k === 0,
      tip: `${monOf(p.m)} ${fmtMoney(p.v)}`,
    })),
    aria: per.map((p) => `${monOf(p.m)} ${fmtMoney(p.v)}`).join(', '),
  }
})
const k3 = computed(() => {
  const live = items.value.filter((i) => !i.s.cancelled && i.s.how === 'installment')
  const fees = live.filter((i) => i.s.fee > 0)
  const fee = fees.reduce((a, i) => a + i.s.fee, 0)
  const principal = fees.reduce((a, i) => a + totalOf(i.s) - i.s.fee, 0)
  return {
    fee,
    n: fees.length,
    free: live.length - fees.length,
    right:
      fees.length === 1
        ? fees[0]!.s.name
        : fees.length
          ? t('spending.inst.count', { n: fees.length })
          : '',
    parts: [
      { label: t('spending.inst.principal'), value: principal, color: NONE.mark },
      { label: t('spending.inst.feeWord'), value: fee, color: mark('spend') },
    ],
    principal,
  }
})

// ---------- the one opened: its details ----------
const opened = ref('')
const toggle = (id: string) => {
  opened.value = opened.value === id ? '' : id
  error.value = ''
}
function detail(i: Item) {
  const sp = i.s
  const totalSub =
    sp.how === 'split'
      ? t('spending.inst.totalSplit')
      : sp.how === 'buffer'
        ? t('spending.inst.totalBuffer')
        : sp.fee > 0
          ? t('spending.inst.totalFee', { p: fmtMoney(totalOf(sp) - sp.fee), f: fmtMoney(sp.fee) })
          : t('spending.inst.totalFree')
  const orig = sp.rounds.filter((r) => r.no <= sp.count).sort((a, b) => a.no - b.no)
  // the per-round amount is the first round that is neither edited nor the last (the last takes the odd won); with none, the first round
  const lastO = orig[orig.length - 1]
  const eachR = orig.find((r) => !r.edited && r !== lastO) ?? orig[0]
  const editedN = sp.rounds.filter((r) => r.edited && r.state !== 'merged').length
  const lastDiffers = !!lastO && !!eachR && lastO !== eachR && lastO.amount !== eachR.amount
  const eachSub =
    [
      ...(lastDiffers ? [t('spending.inst.eachLast', { amount: fmtMoney(lastO!.amount) })] : []),
      ...(editedN ? [t('spending.inst.eachEdited', { n: editedN })] : []),
    ].join(' · ') || t('spending.inst.eachSame', { n: sp.count })
  const end = i.last ? ymText(i.last.date) : '—'
  const leftSum = sp.cancelled ? 0 : i.leftSum
  const leftSub =
    sp.cancelled && i.left.length
      ? t('spending.inst.leftCancelled')
      : i.left.length
        ? t('spending.inst.leftN', { n: i.left.length, ym: end })
        : t('spending.inst.leftDone', { ym: end })
  const per =
    sp.how === 'split'
      ? {
          monthly: t('spending.inst.interval.monthly', {
            day: Number(sp.rounds[0]?.date.slice(8, 10) ?? 1),
          }),
          biweekly: t('spending.inst.interval.biweekly'),
          custom: t('spending.inst.interval.custom'),
        }[sp.interval ?? 'monthly']
      : ''
  // the card (spec 013 S-13): a chosen one names itself and its billing day; a buffer use names the account whose buffer pays
  const c = sp.cardId ? (store.cards.find((x) => x.id === sp.cardId) ?? null) : null
  const acc = c?.accountId ? (store.accounts.find((a) => a.id === c.accountId) ?? null) : null
  const cardLabel = c ? c.name + (c.last4 ? ` ${c.last4}` : '') : t('spending.gen.pay.card')
  const pay =
    sp.how === 'buffer'
      ? acc
        ? t('spending.inst.payBuffer', {
            card: cardLabel,
            account: acc.name,
            buffer: fmtMoney(acc.buffer ?? 0),
          })
        : t('spending.inst.payBufferNone', { card: cardLabel })
      : sp.payBy === 'card'
        ? c
          ? t('spending.inst.payCardNamed', {
              card: cardLabel,
              day: billingDayOf(c, store.settings),
            })
          : t('spending.inst.pay.card', { day: store.settings.billingDay })
        : `${t(`spending.inst.pay.${sp.payBy}` as 'spending.inst.pay.salary')}${per ? ` · ${per}` : ''}`
  // a card installment counts with the pay before each bill (spec 018 S-5); a split, also one paid by card, on the dates it is paid
  const where =
    sp.how === 'buffer'
      ? t('spending.inst.whereBuffer', { account: acc?.name ?? '—' })
      : t(
          `spending.inst.where.${sp.how === 'split' && sp.payBy === 'card' ? 'salary' : sp.payBy}` as 'spending.inst.where.card',
        )
  // an edited round or an early payoff may leave the rounds adding up to something else than the total (S-4)
  const total = totalOf(sp)
  const diff = sp.rounds.some((r) => r.edited || r.state === 'merged') ? i.liveSum - total : 0
  const fee = sp.how === 'installment' && sp.fee > 0 ? sp.fee : 0
  const rem = lastO && eachR ? lastO.amount - eachR.amount : 0
  const notes = [
    sp.cancelled
      ? t('spending.inst.noteCancelled')
      : i.done
        ? t('spending.inst.noteDone')
        : sp.how === 'split'
          ? t('spending.inst.noteSplit')
          : sp.how === 'buffer'
            ? t('spending.inst.noteBuffer', {
                total: fmtMoney(total),
                date: md(billOf(sp, c)),
                account: acc?.name ?? '—',
                month: orig[0] ? mon(orig[0].date) : '—',
                each: fmtMoney(eachR?.amount ?? 0),
              })
            : t('spending.inst.noteCard'),
    ...(fee ? [t('spending.inst.noteFee', { fee: fmtMoney(fee), n: sp.count })] : []),
    ...(!editedN && rem > 0 && sp.how === 'installment'
      ? [t('spending.inst.noteRemainder', { amount: fmtMoney(rem) })]
      : []),
  ]
  const nextNo = i.next?.no
  const rounds = [...sp.rounds]
    .sort((a, b) => a.no - b.no)
    .map((r) => {
      const st =
        r.state === 'merged'
          ? 'merged'
          : r.state === 'paid'
            ? 'paid'
            : r.no === nextNo
              ? 'next'
              : 'left'
      const rym = roundYmOf(sp, r)
      const m = monOf(rym)
      const none = r.state === 'merged' || (sp.cancelled && r.state === 'left')
      const reflect = none
        ? t('spending.inst.reflectNone')
        : sp.payBy === 'subs'
          ? t('spending.inst.reflectSubs', { month: m })
          : t('spending.inst.reflectRem', { month: m })
      const paidIn = !none && rym !== ymOfDay(r.date) ? t('spending.paidIn', { month: m }) : ''
      const of = none ? null : { kind: 'round' as const, spending: sp, round: r }
      return {
        r,
        st,
        label: roundLabel(sp, r.no),
        reflect,
        paidIn,
        rym,
        of,
        mk: of ? markFor(of, `${sp.name} ${roundLabel(sp, r.no)}`) : null,
      }
    })
  const x = diff
  return {
    s: sp,
    notes,
    rounds,
    pay,
    where,
    leftN: i.left.length,
    stats: [
      { k: t('spending.inst.total'), v: fmtMoney(total), x: totalSub },
      { k: t('spending.inst.each'), v: fmtMoney(eachR?.amount ?? 0), x: eachSub },
      {
        k: t('spending.inst.paid'),
        v: fmtMoney(i.paidSum),
        x: i.paidN
          ? t('spending.inst.paidN', { n: i.paidN })
          : i.left[0]
            ? t('spending.inst.paidFrom', { date: md(i.left[0].date) })
            : '—',
      },
      { k: t('spending.inst.left'), v: fmtMoney(leftSum), x: leftSub },
    ],
    diffText: !x
      ? ''
      : t(x > 0 ? 'spending.inst.diffMore' : 'spending.inst.diffLess', {
          amount: fmtMoney(Math.abs(x)),
        }),
    sub: `${howText(sp)} · ${t(sp.how === 'split' ? 'spending.inst.boughtSplit' : 'spending.inst.bought', { date: fmtDate(sp.bought) })}`,
  }
}
function roundLabel(sp: Spending, no: number) {
  return no <= sp.count
    ? t('spending.inst.roundOf', { no, n: sp.count })
    : t('spending.inst.payoffRound')
}
const ST_TONE: Record<string, 'in' | 'warn' | 'none'> = {
  paid: 'in',
  next: 'warn',
  left: 'none',
  merged: 'none',
}
const det = computed(() => {
  const i = shown.value.find((x) => x.s.id === opened.value)
  return i ? detail(i) : null
})

// ---------- a round, an early payoff, a cancel ----------
const roundNo = ref<number | null>(null)
const paying = ref(false)
const asking = ref(false)
const busy = ref(false)
const error = ref('')
async function setCancelled(cancelled: boolean) {
  const x = det.value?.s
  if (!x) return
  busy.value = true
  error.value = ''
  try {
    await upsertSpending({ ...(JSON.parse(JSON.stringify(x)) as Spending), cancelled })
    asking.value = false
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
const openAct = (of: Extract<ActualOf, { kind: 'round' }>, name: string) =>
  emit('actual', of, name, md(of.round.date))
</script>

<template>
  <div
    class="spbody flex min-w-0 flex-col"
    data-testid="spend-inst"
  >
    <div
      class="ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    >
      <Seg
        v-model="status"
        :items="statusOpts"
        :label="t('spending.inst.byStatus')"
      />
      <Dropdown
        v-model="how"
        :options="howOpts"
        :title="t('spending.inst.howLabel')"
      />
      <span class="grow" />
      <span class="text-12 text-ink-3">{{ t('spending.inst.order') }}</span>
    </div>

    <EmptyState
      v-if="!list.length"
      :title="t('spending.emptyTitle')"
      :hint="t('spending.emptyInst')"
    />
    <div
      data-testid="spi"
      class="flex flex-col gap-3 border-t border-t-line px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      v-for="c in list"
      :key="c.i.s.id"
      :class="['spi', { off: c.off }]"
      :data-spending="c.i.s.id"
    >
      <div
        data-testid="spi1"
        class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 [.spi.off_&]:opacity-75"
      >
        <span class="spcn flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
          ><b
            data-testid="spnm"
            v-ell
            class="block max-w-full min-w-0 overflow-hidden text-15 text-15! font-semibold text-ellipsis whitespace-nowrap"
            >{{ c.i.s.name }}</b
          ><small
            v-ell
            class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
            >{{ c.note }}</small
          ></span
        >
        <span class="hrow flex flex-wrap items-center justify-end gap-2.5 gap-2.5!">
          <span class="spamt flex flex-col items-end gap-0.5"
            ><b class="text-15 font-bold whitespace-nowrap text-spend-ink tabular-nums">{{
              c.amount
            }}</b
            ><small class="text-11 text-ink-3">{{ c.eachLbl }}</small></span
          >
          <Mark
            v-if="c.mk"
            :mark="c.mk"
            focusable
          /><Pill
            v-else
            :tone="c.off ? 'none' : 'brand'"
            >{{ c.state }}</Pill
          >
        </span>
      </div>
      <RoundStrip
        :cells="c.cells"
        :legend="c.legend"
        :label="t('spending.d22.stripLabel', { name: c.i.s.name, done: c.i.paidN, n: c.i.n })"
        :off="c.off"
      />
      <!-- rule 6: the row's actions are icons in one zone: 실제 금액, 회차 보기 (opens the rounds), 고치기 -->
      <span class="racts inline-flex flex-none items-center justify-end gap-2.5 self-end"
        ><span class="inline-flex items-center justify-end gap-0.5">
          <IconButton
            v-if="c.of"
            icon="receipt"
            sm
            :kind="c.mk?.cls === 'ok' ? undefined : 'pri'"
            :label="`${c.i.s.name} ${c.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')}`"
            :tip="c.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')"
            @click="openAct(c.of, c.i.s.name)"
          />
          <IconButton
            :icon="opened === c.i.s.id ? 'chev-d' : 'chev-r'"
            sm
            :expanded="opened === c.i.s.id ? 'true' : 'false'"
            :label="`${c.i.s.name} ${opened === c.i.s.id ? t('spending.d22.hideRounds') : t('spending.d22.showRounds')}`"
            :tip="opened === c.i.s.id ? t('spending.d22.hideRounds') : t('spending.d22.showRounds')"
            @click="toggle(c.i.s.id)"
          />
          <IconButton
            icon="pencil"
            sm
            :label="t('common.editLabel', { name: c.i.s.name })"
            :tip="t('kit.edit')"
            @click="emit('edit', c.i.s)"
          /> </span
      ></span>

      <div
        data-testid="spdet"
        v-if="det && opened === c.i.s.id"
        class="flex flex-col gap-3 rounded-[10px] border border-line bg-panel p-3.5"
        :data-detail="c.i.s.id"
      >
        <div class="hrow flex flex-wrap items-center justify-between gap-2.5">
          <span class="text-12 text-ink-3">{{ det.sub }}</span>
          <span class="hrow flex flex-wrap items-center gap-1.5! gap-2.5">
            <Button
              sm
              :aria-label="t('common.editLabel', { name: det.s.name })"
              @click="emit('edit', det.s)"
              >{{ t('common.edit') }}</Button
            >
            <Button
              v-if="det.leftN && !det.s.cancelled"
              sm
              @click="paying = true"
              >{{ t('spending.inst.payoff') }}</Button
            >
            <Button
              v-if="!det.s.cancelled"
              sm
              kind="bad"
              @click="asking = true"
              >{{ t('spending.inst.cancel') }}</Button
            >
            <Button
              v-else
              sm
              :disabled="busy"
              @click="setCancelled(false)"
              >{{ t('spending.inst.resume') }}</Button
            >
          </span>
        </div>
        <Note
          v-if="error"
          warn
          role="alert"
          >{{ error }}</Note
        >
        <KvTiles :items="det.stats" />
        <div class="flex flex-wrap gap-x-4.5 gap-y-1.5 text-13">
          <span
            ><span class="text-12 text-ink-3">{{ t('spending.inst.payLabel') }}</span>
            {{ det.pay }}</span
          ><span
            ><span class="text-12 text-ink-3">{{ t('spending.inst.whereLabel') }}</span>
            {{ det.where }}</span
          >
        </div>
        <div class="relative overflow-x-auto">
          <table
            data-testid="sptbl"
            class="tbl sptbl w-full border-collapse text-14"
          >
            <thead>
              <tr>
                <th
                  class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                  scope="col"
                >
                  {{ t('spending.inst.col.round') }}
                </th>
                <th
                  class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                  scope="col"
                >
                  {{ t('spending.inst.col.date') }}
                </th>
                <th
                  scope="col"
                  class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                >
                  {{ t('spending.inst.col.amount') }}
                </th>
                <th
                  class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                  scope="col"
                >
                  {{ t('spending.inst.col.reflect') }}
                </th>
                <th
                  class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                  scope="col"
                >
                  {{ t('spending.inst.col.state') }}
                </th>
                <th
                  scope="col"
                  class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
                >
                  <span
                    class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
                    >{{ t('common.edit') }}</span
                  >
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="x in det.rounds"
                :key="x.r.no"
                :class="{ off: x.st === 'merged' }"
              >
                <td
                  class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                >
                  {{ x.label }}
                </td>
                <td
                  class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                  :data-paid-in="x.paidIn ? x.rym : undefined"
                >
                  {{ x.r.date
                  }}<small
                    v-if="x.paidIn"
                    class="block text-12 font-normal text-ink-3"
                    >{{ x.paidIn }}</small
                  >
                </td>
                <td
                  class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle font-semibold tabular-nums first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                >
                  {{ fmtMoney(x.r.amount)
                  }}<small
                    v-if="x.r.edited && x.st !== 'merged'"
                    v-tip="t('spending.inst.editedTitle')"
                    class="text-12 text-ink-3"
                    tabindex="0"
                    >{{ t('spending.inst.edited') }}</small
                  >
                  <small
                    v-if="x.mk?.cls === 'ok' && x.mk.hasD"
                    class="block text-12 font-normal text-ink-3"
                    :style="{ color: x.mk.dfg }"
                    >{{ x.mk.actL }} · {{ x.mk.d }}</small
                  >
                </td>
                <td
                  class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                >
                  {{ x.reflect }}
                </td>
                <td
                  class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                >
                  <Pill :tone="ST_TONE[x.st]">{{
                    t(`spending.inst.st.${x.st}` as 'spending.inst.st.paid')
                  }}</Pill>
                </td>
                <td
                  class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle first:pl-5 last:pr-5 [.sptbl_tr.off_&]:text-ink-3"
                >
                  <span
                    class="hrow flex flex-nowrap! flex-wrap items-center justify-end gap-1! gap-2.5"
                  >
                    <IconButton
                      v-if="x.of && x.mk"
                      icon="receipt"
                      sm
                      :label="`${det.s.name} ${x.label} ${x.mk.cls === 'ok' ? t('actual.fix') : t('actual.write')}`"
                      @click="openAct(x.of, `${det.s.name} ${x.label}`)"
                    />
                    <IconButton
                      v-if="x.st !== 'merged'"
                      icon="pencil"
                      sm
                      :label="
                        t('common.editLabel', {
                          name:
                            x.r.no <= det.s.count
                              ? t('spending.inst.roundName', { no: x.r.no })
                              : x.label,
                        })
                      "
                      @click="roundNo = x.r.no"
                    />
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <Note
          v-if="det.diffText"
          warn
          role="status"
          >{{ det.diffText }}</Note
        >
        <p
          v-for="(n, k) in det.notes"
          :key="k"
          class="m-0 text-12 text-ink-3"
        >
          {{ n }}
        </p>
        <p
          v-if="det.s.note"
          class="m-0 text-12 text-ink-3"
        >
          <b>{{ t('spending.inst.memo') }}</b> {{ det.s.note }}
        </p>
      </div>
    </div>

    <section
      data-testid="spkp"
      class="grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] gap-3 border-t border-t-line px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
      :aria-label="t('spending.inst.summaryLabel')"
    >
      <div
        data-testid="spk"
        class="spk flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h3 class="m-0 text-14 font-bold">{{ t('spending.inst.k2') }}</h3>
          <span
            data-testid="hint"
            class="text-12 text-ink-3"
            >{{ k2.badge }}</span
          >
        </div>
        <b
          data-testid="spkv"
          class="spkv text-20 font-bold wrap-anywhere tabular-nums"
          >{{ fmtMoney(k2.value) }}
          <small class="text-12 font-semibold text-ink-3">{{ k2.right }}</small></b
        >
        <span class="text-12 text-ink-3">{{ k2.sub }}</span>
        <MiniBars
          :bars="k2.bars"
          :label="k2.aria"
          width="100%"
          current="var(--out)"
        />
      </div>
      <div
        data-testid="spk"
        class="spk flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h3 class="m-0 text-14 font-bold">{{ t('spending.inst.k1') }}</h3>
          <span
            data-testid="hint"
            class="text-12 text-ink-3"
            >{{ t('spending.inst.count', { n: k1.n }) }}</span
          >
        </div>
        <b
          data-testid="spkv"
          class="spkv text-20 font-bold wrap-anywhere tabular-nums"
          >{{ fmtMoney(k1.left) }}
          <small class="text-12 font-semibold text-ink-3">{{
            t('spending.inst.k1Right')
          }}</small></b
        >
        <span class="text-12 text-ink-3">{{ k1.n ? k1.sub : t('spending.inst.k1Empty') }}</span>
        <div>
          <PanelRow
            v-for="g in k1.rows"
            :key="g.key"
            plain
            :name="g.name"
            :dot="mark('spend')"
            :amount="fmtMoney(g.v)"
          />
        </div>
      </div>
      <div
        data-testid="spk"
        class="spk flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h3 class="m-0 text-14 font-bold">
            {{ t('spending.inst.k3') }}<HelpButton :text="t('spending.inst.k3Help')" />
          </h3>
          <span
            data-testid="hint"
            class="text-12 text-ink-3"
            >{{ t('spending.inst.k3Badge', { n: k3.n }) }}</span
          >
        </div>
        <b
          data-testid="spkv"
          class="spkv text-20 font-bold wrap-anywhere tabular-nums"
          >{{ fmtMoney(k3.fee) }}
          <small class="text-12 font-semibold text-ink-3">{{ k3.right }}</small></b
        >
        <span class="text-12 text-ink-3">{{ t('spending.inst.k3Sub', { free: k3.free }) }}</span>
        <RatioBar
          v-if="k3.n"
          :parts="k3.parts"
          :label="t('spending.inst.k3Aria', { p: fmtMoney(k3.principal), f: fmtMoney(k3.fee) })"
        />
      </div>
    </section>

    <RoundEditor
      v-if="roundNo !== null && det"
      :spending="det.s"
      :no="roundNo"
      @close="roundNo = null"
    />
    <PayOffDialog
      v-if="paying && det"
      :spending="det.s"
      @close="paying = false"
    />
    <Dialog
      v-if="asking && det"
      :title="t('spending.inst.cancelAsk', { name: det.s.name })"
      :width="480"
      @close="asking = false"
    >
      <Note>{{ t('spending.inst.cancelBody') }}</Note>
      <Note
        v-if="error"
        warn
        role="alert"
        >{{ error }}</Note
      >
      <template #foot>
        <span class="grow" />
        <Button
          sm
          kind="ghost"
          @click="asking = false"
          >{{ t('spending.inst.cancelKeep') }}</Button
        >
        <Button
          sm
          kind="danger"
          :disabled="busy"
          @click="setCancelled(true)"
          >{{ t('spending.inst.cancelDo') }}</Button
        >
      </template>
    </Dialog>
  </div>
</template>
