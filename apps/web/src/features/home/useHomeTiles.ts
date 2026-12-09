import { barKeyOf } from '@allot/core/calc'
import { moneyFlow } from '@allot/core/money-flow'
import { computed, onBeforeUnmount, ref } from 'vue'
import type { LocationQueryRaw } from 'vue-router'

import { type Tone } from '../../components/ui/tone'
import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { barName } from '../../lib/flow-look'
import { monthShort } from '../../lib/format'
import { homeFigures } from '../../lib/home'
import { monthBar } from '../../lib/month-bar'
import { store } from '../../lib/store'
import { monthsAround, trendOf } from '../../lib/trend'
import { signed } from './homeUi'
import type { HomeBase } from './useHomeBase'

export type Box = 'inc' | 'send' | 'out' | 'rest'

/** The four numbers and the bar: the tiles with their trends, the bar of where the money goes, the automatic transfers. */
export function useHomeTiles(base: HomeBase) {
  const { route, router, h, fig, dates, ym, thisYm, month, d22 } = base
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
   * The bar of where the month's money ends up (user, 2026-12-08: 지출 · 저축 · 여유, the same bar as 자금 흐름; user,
   * 2026-12-09: by what is left in each account, as the flow map's cards show it): 지출 (what the accounts paid out),
   * 저축 (what is left in the saving and investing accounts), then 여유 (what is left in the others; or the part past
   * 들어옴, hatched). `monthBar` (src/lib/month-bar.ts), the same builder as 자금 흐름's.
   */
  const mb = computed(() => monthBar(h.flow.value, fig.value.in))
  const where = computed(() => mb.value.where)
  const bar = computed(() => mb.value.parts)
  const barRest = computed(() => mb.value.rest)
  const barRestTip = computed(() => mb.value.restTip)
  const barShort = computed(() => mb.value.short)
  const barLabel = computed(() =>
    t('dashboard.home.barLabel', {
      month: monthShort(month.value),
      list: [
        ...bar.value,
        { label: t('dashboard.home.kpi.rest'), value: where.value.rest },
        ...(barShort.value > 0 ? [{ label: d22('over'), value: barShort.value }] : []),
      ]
        .map((p) => `${p.label} ${fmtMoney(p.value)}`)
        .join(', '),
    }),
  )
  // the bar's own whole (design review 2026-12-09): 지출 + 저축 + 여유, past 들어옴 by what the month is short (review #88 I-2)
  const barHint = computed(() => {
    const w = where.value
    return w.short > 0
      ? d22('whereHintOut', { amount: fmtMoney(w.spend + w.save + w.rest) })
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
  return {
    box,
    boxTo,
    closeBox,
    openBox,
    tiles,
    trendFor,
    bar,
    barLabel,
    barHint,
    barRest,
    barRestTip,
    autoRows,
    phone,
  }
}
