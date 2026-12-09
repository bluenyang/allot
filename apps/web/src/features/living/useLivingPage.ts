import { accountLine, baseAmount, shareOf } from '@allot/core/budget-page'
import {
  addYm,
  bufferGauge,
  livingAt,
  livingSplitAt,
  nextTransferYm,
  phaseAt,
  phaseNumbers,
  ymd,
} from '@allot/core/calc'
import { computed, ref, watch } from 'vue'

import { bandOf } from '../../components/budget/band'
import { t } from '../../i18n'
import { livingCsvRows } from '../../lib/budget-view'
import { downloadCsv } from '../../lib/csv'
import { fmtDate, fmtMoney } from '../../lib/display'
import { manLegend, monthLong, monthShort } from '../../lib/format'
import { offDays } from '../../lib/holidays-lazy'
import { monthDatesOf, thisYm } from '../../lib/month'
import { localToday } from '../../lib/now'
import { store } from '../../lib/store'
import { amountBars, daysMeter, partMeter } from '../../lib/tile-draw'
import { monthsAround, trendOf } from '../../lib/trend'
import { view } from '../../lib/view'
import {
  type ViewCell,
  type ViewDetail,
  type ViewRow,
  type ViewTile,
  type StatusTone,
} from '../budget/viewTypes'

// The values of the 생활 page: the strip, the tiles, the item list, the 합계 status, the aside of the chosen item and the CSV
// (Living.vue only wires the editor, the tabs and the template).
export function useLivingPage() {
  const v = (key: string, vars?: Record<string, string | number>) =>
    t(`budget.v.${key}` as Parameters<typeof t>[0], vars)
  const m = (key: string, vars?: Record<string, string | number>) =>
    t(`budget.living.${key}` as Parameters<typeof t>[0], vars)
  const nowYm = thisYm()
  const todayStr = ymd(localToday())
  const ym = computed({
    get: () => view.ym,
    set: (x: string) => {
      if (x) view.ym = x
    },
  })
  const monthName = computed(() => monthLong(Number(ym.value.slice(5, 7))))
  const nextName = computed(() => monthLong(Number(addYm(ym.value, 1).slice(5, 7))))
  const off = computed(
    () =>
      offDays(store.holidaySets, `${addYm(nowYm, -1)}-01`, `${addYm(nowYm, 3)}-01`) ??
      new Set<string>(),
  )
  const lv = computed(() => livingAt(store.livingItems, store.phases, ym.value))
  const lvNext = computed(() => livingAt(store.livingItems, store.phases, addYm(ym.value, 1)))
  const phase = computed(() => phaseAt(store.phases, ym.value))
  const numbers = computed(() => phaseNumbers(store.phases))
  const target = computed(() => store.targets.find((x) => x.kind === 'living') ?? null)
  const linked = computed(() =>
    target.value?.accountId
      ? (store.accounts.find((a) => a.id === target.value!.accountId) ?? null)
      : null,
  )
  const nextYm = computed(() =>
    nextTransferYm(todayStr, store.settings, store.off ?? off.value, store.cards),
  )
  const nextDate = computed(() => monthDatesOf(nextYm.value).transfer.date)
  const band = (x: string) => bandOf(store.phases, x)

  const cells = computed<ViewCell[]>(() => {
    const a = linked.value
    return [
      {
        label: t('budget.fromPay', { name: target.value?.name ?? m('cat') }),
        value: fmtMoney(lv.value.sum),
        big: true,
        sub: m('srcSub', { day: store.settings.transferDay }),
      },
      {
        label: t('budget.account'),
        value: a ? a.name : t('budget.notLinked'),
        sub: a
          ? [accountLine(a), t('budget.bufferOf', { amount: fmtMoney(a.buffer ?? 0) })]
              .filter(Boolean)
              .join(' · ')
          : t('budget.linkHint'),
      },
      {
        label: t('budget.day'),
        value: t('budget.dayValue', { day: store.settings.transferDay }),
        sub: t('budget.nextTransfer', { date: fmtDate(nextDate.value) }),
      },
    ]
  })

  const tiles = computed<ViewTile[]>(() => {
    const a = linked.value
    const g = a ? bufferGauge(a, store, todayStr) : null
    const next = livingAt(store.livingItems, store.phases, nextYm.value).sum
    return [
      // the living sum is a plan: two months back and three ahead, so a phase or a new item shows (2026-12-06)
      {
        k: 'month',
        tone: 'out',
        label: v('tileLiving', { month: monthName.value }),
        value: fmtMoney(lv.value.sum),
        sub: m('kpiSumSub', { amount: fmtMoney(lvNext.value.sum) }),
        trend: trendOf(
          monthsAround(ym.value, 2).map((x) => ({
            ym: x,
            v: livingAt(store.livingItems, store.phases, x).sum,
          })),
          nowYm,
          `(${t('mf.expected')})`,
        ),
      },
      {
        k: 'count',
        tone: 'bal',
        label: m('kpiCount'),
        value: m('kpiCountValue', { n: store.livingItems.length }),
        sub: m('kpiCountSub', {
          n: store.livingItems.filter((x) => Object.keys(x.amounts ?? {}).length).length,
        }),
        // each item's amount this month, the largest first
        bars: amountBars(
          [...lv.value.rows]
            .sort((x, y) => y.amount - x.amount)
            .map((r) => ({ name: r.item.name, v: r.amount })),
          m('kpiCount'),
        ),
      },
      g
        ? {
            k: 'buffer',
            tone: 'bal',
            label: m('kpiBuffer'),
            value: fmtMoney(g.buffer),
            sub: m('kpiBufferSub', { used: fmtMoney(g.used), left: fmtMoney(g.left) }),
            warn: g.left < 0 ? v('bufferShort') : undefined,
            // how much of the buffer is in use
            meter: partMeter(
              g.used,
              g.buffer,
              m('kpiBufferSub', { used: fmtMoney(g.used), left: fmtMoney(g.left) }),
            ),
          }
        : {
            k: 'buffer',
            tone: 'bal',
            label: m('kpiBuffer'),
            value: t('budget.notLinked'),
            sub: m('kpiBufferNone'),
            meter: partMeter(0, 0, m('kpiBufferNone')),
          },
      {
        k: 'next',
        tone: 'out',
        label: v('tileNext'),
        value: fmtDate(nextDate.value),
        sub: v('nextSub', { amount: fmtMoney(next) }),
        // the days from the last transfer to the next
        meter: daysMeter(
          monthDatesOf(addYm(nextYm.value, -1)).transfer.date,
          nextDate.value,
          localToday(),
        ),
      },
    ]
  })

  const nextAmount = (id: string) => lvNext.value.rows.find((r) => r.item.id === id)?.amount ?? 0
  const rows = computed<ViewRow[]>(() =>
    lv.value.rows.map(({ item, amount }) => {
      const base = baseAmount(item, phase.value)
      const share = shareOf(amount, lv.value.sum)
      return {
        id: item.id,
        name: item.name,
        sub: item.note || undefined,
        tags: [
          item.kind,
          ...(item.from && item.from > ym.value ? [t('budget.fromMonth', { ym: item.from })] : []),
        ].filter(Boolean),
        amount: fmtMoney(base.amount),
        amountSub:
          base.phased && phase.value
            ? t('budget.phaseAmount', { n: numbers.value[phase.value.id] ?? 0 })
            : t('budget.monthly'),
        acct: item.payMethod || '—',
        goal: {
          text: m('share', { pct: Math.round(share) }),
          w: share,
          label: v('thisMonthIs', { amount: fmtMoney(amount) }),
        },
        end: fmtMoney(nextAmount(item.id)),
      }
    }),
  )
  const status = computed(() => {
    const x = target.value
    const sp = livingSplitAt(store, ym.value)
    const cards = sp.cards.map((c) =>
      t('budget.status.livingCard', { amount: fmtMoney(c.amount), card: c.name }),
    )
    if (!x)
      return {
        msg: [t('budget.status.livingNoTarget'), ...cards].join(' · '),
        tone: 'warn' as StatusTone,
      }
    return {
      msg: [
        t('budget.status.livingBy', { amount: fmtMoney(sp.byTarget), name: x.name }),
        ...cards,
      ].join(' · '),
      tone: 'muted' as StatusTone,
    }
  })

  const selected = ref<string | null>(null)
  watch(
    rows,
    (r) => {
      if (!r.some((x) => x.id === selected.value)) selected.value = r[0]?.id ?? null
    },
    { immediate: true },
  )
  const detail = computed<ViewDetail | null>(() => {
    const item = store.livingItems.find((x) => x.id === selected.value)
    if (!item) return null
    const months = Array.from({ length: 6 }, (_, i) => addYm(ym.value, i))
    const amounts = months.map((x) => livingAt([item], store.phases, x).sum)
    const base = baseAmount(item, phase.value)
    const amount = amounts[0] ?? 0
    return {
      kicker: v('livingKicker'),
      name: item.name,
      line: [item.kind, item.payMethod].filter(Boolean).join(' · '),
      bars: months.map((x, i) => ({
        label: monthShort(Number(x.slice(5, 7))),
        value: amounts[i]!,
        current: i === 0,
        projected: i > 0,
        top: manLegend(amounts[i]!),
        tip: `${v('ym', { year: Number(x.slice(0, 4)), month: monthLong(Number(x.slice(5, 7))) })} · ${fmtMoney(amounts[i]!)}`,
      })),
      chartLabel: v('livingChart', { name: item.name }),
      legend: { solid: v('legThisMonth', { month: monthName.value }), projected: v('legAhead') },
      rows: [
        { k: t('budget.editor.amountLiving'), v: fmtMoney(base.amount) },
        {
          k: t('budget.editor.from'),
          v: item.from
            ? t('budget.editor.fromKept', { ym: item.from })
            : t('budget.editor.fromStart'),
        },
        {
          k: t('budget.editor.phases'),
          v: v('phaseCount', { n: Object.keys(item.amounts ?? {}).length }),
        },
        { k: v('rowShare'), v: m('share', { pct: Math.round(shareOf(amount, lv.value.sum)) }) },
        { k: v('rowMonth', { month: monthName.value }), v: fmtMoney(amount), strong: true },
      ],
      editLabel: v('editName', { name: item.name }),
    }
  })

  function exportCsv() {
    const H = (k: string) => v(`csv.${k}`)
    const head = {
      name: H('name'),
      kind: H('kind'),
      method: H('method'),
      amount: H('amount'),
      month: H('month'),
      from: H('from'),
      note: H('note'),
    }
    downloadCsv(`allot-living-${ym.value}.csv`, livingCsvRows(head, lv.value.rows))
  }

  return {
    v,
    m,
    nowYm,
    ym,
    monthName,
    nextName,
    lv,
    target,
    band,
    cells,
    tiles,
    rows,
    status,
    selected,
    detail,
    exportCsv,
  }
}
