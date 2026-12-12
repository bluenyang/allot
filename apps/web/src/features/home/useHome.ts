import { pctOf } from '@allot/core/budget-page'
import {
  addYm,
  bufferBill,
  cardBillsIn,
  leftoverAfterTransfer,
  modeOf,
  needsHolidays,
  paysAfter31,
  sendKind,
  splitRemainder,
  type TargetOutgo,
  unallocated,
  upcomingPayments,
} from '@allot/core/calc'
import type { AllocationKind } from '@allot/core/data/types'
import { moneyFlow } from '@allot/core/money-flow'
// 현황 (spec 019 S-13, S-14; rebuilt from the design system in 0.1.10): what the screen and its info box show of one
// month, worked out once from the store and put into words. The money comes from `moneyFlow` (src/lib/money-flow.ts, spec 021 R-5: `monthMoney` laid out as 자금 흐름 shows it),
// `homeFigures` (src/lib/home.ts) and the lists of src/lib/home-lists.ts; this file only words them.
import { computed, type Ref } from 'vue'

import type { IconName } from '../../components/ui/icons'
import type { Tone } from '../../components/ui/tone'
import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { monthShort } from '../../lib/format'
import { offDays } from '../../lib/holidays-lazy'
import { homeFigures, KIND_ICON, outItems, rowTone } from '../../lib/home'
import { duePays, planChangeDelta, subsTrend } from '../../lib/home-lists'
import { targetIconOf } from '../../lib/icon-pick'
import { kindDetail } from '../../lib/labels'
import { monthBasis, monthDatesOf, ymOfDay } from '../../lib/month'
import { pricedSettings, store } from '../../lib/store'
import { exportHomeCsv } from './homeCsv'
import { kitIcon, mdShort, outPath, type SendRow } from './homeUi'

export function useHome(ym: Ref<string>, now: Date) {
  // the month's money as 자금 흐름 lays it out (spec 021 R-5: one calculation for 자금 흐름, 현황 and the tools)
  const flow = computed(() => moneyFlow(store, ym.value))
  const money = computed(() => flow.value.money)
  const dist = computed(() => money.value.dist)
  const income = computed(() => money.value.income)
  const spend = computed(() => money.value.spend)
  const fig = computed(() => homeFigures(money.value))
  const dates = computed(() => monthDatesOf(ym.value))
  const salary = computed(() => income.value.rows.find((r) => r.key === 'salary')!)
  const xfer = computed(() => money.value.transfer)
  const activeSubs = computed(() => xfer.value.items.length)
  const subsMonthly = computed(() => xfer.value.monthlySum + xfer.value.yearlyMonthly)

  /** What each 나가는 만큼 target pays for this month (spec 019 S-26), for its line. */
  const plan = computed(() => flow.value.plan)
  /** The spendings 빠짐 counts (rc2-11 item 1): off the left over, but the card money a target sends — their sum is `fig.out`. */
  const outs = computed(() => outItems(spend.value.items, plan.value.cards, store.targets))
  /** The subscriptions paid from the pay account that no target sends (spec 019 S-31): in 빠짐 too. */
  const payOuts = computed(() => plan.value.payOut.items.filter((i) => i.kind !== 'transfer'))
  /** A 나가는 만큼 line in short (S-26): its subscriptions, cards, transfers and living items, each sum not 0. */
  const outgoLine = (o: TargetOutgo | undefined) => {
    const sum = (kinds: string[]) =>
      (o?.items ?? []).filter((i) => kinds.includes(i.kind)).reduce((a, i) => a + i.amount, 0)
    const n = (o?.items ?? []).filter((i) => i.kind === 'sub').length
    const parts = [
      [
        sum(['sub', 'round', 'spendSubs']),
        t('dashboard.home.outSubs', {
          n,
          amount: fmtMoney(sum(['sub', 'round', 'spendSubs'])),
        }),
      ],
      [sum(['card']), t('dashboard.home.outCard', { amount: fmtMoney(sum(['card'])) })],
      // a transfer into the account pays part of what leaves it (review rc2-r6 F-1): the line says the net
      [
        sum(['transfer', 'transferIn']),
        t('dashboard.home.outXfer', {
          amount: fmtMoney(sum(['transfer', 'transferIn'])),
        }),
      ],
      [sum(['living']), t('dashboard.home.outLiving', { amount: fmtMoney(sum(['living'])) })],
    ] as const
    return [
      t('flow.mode.outgo'),
      ...parts.filter(([v]) => Math.round(v) !== 0).map(([, text]) => text),
    ].join(' · ')
  }
  /** A row's icon: its target's one icon (rc2-10 item 4, the same as 돈의 흐름's card), else its kind's. */
  const iconOf = (key: string, kind: AllocationKind): IconName => {
    const tg = store.targets.find((x) => x.id === key)
    return kitIcon(tg ? targetIconOf(tg, store.accounts) : KIND_ICON[kind])
  }
  /** 보냄: every target but the remainder, in the user's order (the subscription line names the spendings it carries, S-14). */
  const sends = computed<SendRow[]>(() =>
    dist.value.rows
      .filter((r) => r.kind !== 'remainder')
      .map((r) => {
        const tg = store.targets.find((x) => x.id === r.key)
        const mode = tg && sendKind(tg) ? modeOf(tg) : null
        // a 저축 / 투자 target on one of its items' accounts sends that account's items (spec 019 S-25, rc2-16c)
        const acc = tg?.accountId ? store.accounts.find((a) => a.id === tg.accountId) : undefined
        const ownItems =
          (r.kind === 'saving' || r.kind === 'invest') && acc && acc.use === r.kind
            ? t('dashboard.home.accountItems', { name: acc.name })
            : ''
        const base =
          mode === 'outgo'
            ? r.detail || outgoLine(plan.value.byTarget[r.key])
            : mode === 'amount'
              ? r.detail || kindDetail('fixed')
              : r.kind === 'subscriptions'
                ? t('dashboard.home.subsSub', {
                    n: activeSubs.value,
                    amount: fmtMoney(subsMonthly.value),
                  })
                : r.detail || ownItems || kindDetail(r.kind)
        const added =
          r.kind === 'subscriptions' && fig.value.subsSpend > 0
            ? ` · ${t('dashboard.home.subsAdded', { amount: fmtMoney(fig.value.subsSpend) })}`
            : ''
        return {
          key: r.key,
          name: r.name,
          kind: r.kind,
          amount: r.amount,
          tone: rowTone(r, store.targets, store.accounts),
          icon: iconOf(r.key, r.kind),
          sub: base + added,
          to: outPath(r.kind, ym.value),
        }
      })
      .concat(
        plan.value.payOut.items
          .filter((i) => i.kind === 'transfer')
          .map((i): SendRow => ({
            // S-31, rc2-13c: a regular transfer out of the pay account is money sent (기타, the send colour), on its own date
            key: `po-${i.id}`,
            name: i.name,
            kind: 'fixed',
            amount: i.amount,
            tone: 'out',
            icon: 'swap',
            sub: t('dashboard.home.payOutSent', { date: mdShort(i.date) }),
            to: outPath('fixed', ym.value),
          })),
      ),
  )

  /** The basis pill: every line received, the salary not yet, or some other line not yet. */
  const basis = computed(() =>
    income.value.allReceived
      ? {
          tone: 'in' as Tone,
          icon: 'check' as IconName,
          text: t('dashboard.home.basisReceived'),
        }
      : salary.value.received === null
        ? {
            tone: 'warn' as Tone,
            icon: 'clock' as IconName,
            text: t('dashboard.home.basisBeforePay'),
          }
        : {
            tone: 'bal' as Tone,
            icon: 'clock' as IconName,
            text: t('dashboard.home.basisPartly'),
          },
  )

  // the split is the user's setting: it applies with or without a 여유 전부 target (rc2-15c, review rc2-r10 F-1)
  const split = computed(() => splitRemainder(dist.value.remainder, store.remainderSplit))
  const spare = computed(() => unallocated(dist.value, store.remainderSplit))
  /** 여유 어디에 둘까: the remainder split, or the remainder target alone, or the pay account. */
  const places = computed(() => {
    const d = dist.value
    const rest = fig.value.rest
    if (!split.value.length && !d.remainderTarget)
      return [
        {
          key: 'pay',
          name: t('dashboard.home.payAccount'),
          sub: t('dashboard.home.noTarget'),
          amount: Math.max(spare.value, 0),
        },
      ]
    if (!split.value.length && d.remainderTarget)
      return [
        {
          key: d.remainderTarget.id,
          name: d.remainderTarget.name,
          sub: t('dashboard.home.allOfIt'),
          amount: Math.max(rest, 0),
        },
      ]
    return split.value.map((x, i, all) => ({
      key: x.id,
      name: x.name,
      amount: x.amount,
      sub:
        i === all.length - 1
          ? t('dashboard.home.restOfIt')
          : t('dashboard.home.ratioOf', { pct: pctOf(x.ratio) }),
    }))
  })
  const why = computed(() => {
    const rest = fig.value.rest
    if (rest < 0) return t('dashboard.home.whyShort', { amount: fmtMoney(-rest) })
    if (salary.value.received === null) return t('dashboard.home.whyWait')
    const d = income.value.diff
    return d > 0
      ? t('dashboard.home.whyMore', { amount: fmtMoney(d) })
      : d < 0
        ? t('dashboard.home.whyLess', { amount: fmtMoney(-d) })
        : ''
  })
  /** The next yearly income of another month (the note under the income lines). */
  const laterIn = computed(() => {
    const x = income.value.later[0]
    return x
      ? t('dashboard.home.laterNote', {
          month: monthShort(Number(x.ym.slice(5))),
          name: x.name,
          amount: fmtMoney(x.amount),
        })
      : ''
  })

  // ---------- payments (예정 and 곧 나가는 돈) ----------
  // spec 027 R-1: a buffer use's one card payment is due on its card's bill date, beside the refills
  const bufferPays = computed(() =>
    store.spendings.flatMap((sp) => {
      const card = sp.cardId ? store.cards.find((c) => c.id === sp.cardId) : undefined
      const bill = bufferBill(sp, card, store.settings, off.value)
      return bill ? [{ spending: sp, date: bill.date, amount: bill.amount }] : []
    }),
  )
  const pays = computed(() =>
    duePays(
      store.subscriptions,
      store.planChanges,
      pricedSettings(),
      store.spendings,
      now,
      31,
      bufferPays.value,
    ),
  )
  const later = computed(() =>
    paysAfter31(store.subscriptions, store.planChanges, pricedSettings(), now),
  )
  /** The closest payment when nothing falls in the next 31 days. */
  const nearest = computed(() =>
    pays.value.length
      ? null
      : (upcomingPayments(store.subscriptions, store.planChanges, pricedSettings(), now, 800)[0] ??
        null),
  )
  // Holidays for the day shift: the month before and after are needed too (a shift moves at most 31 days).
  const off = computed<ReadonlySet<string>>(() => {
    if (!needsHolidays(store.settings, store.schedules)) return new Set()
    return (
      offDays(store.holidaySets, `${addYm(ym.value, -2)}-01`, `${addYm(ym.value, 3)}-01`) ??
      new Set()
    )
  })
  /** The cards' own bills this month's money pays (rc2-10 item 1, S-28): the nearest in the head, every card in the tooltip. */
  const cardBills = computed(() =>
    cardBillsIn(store.cards, ym.value, store.settings, monthBasis.value),
  )
  /** "이체 후 남는 금액" (D-9): this transfer minus the payments until the next transfer. */
  const left = computed(() => leftoverAfterTransfer(store, ym.value, off.value, store.spendings))
  const trend = computed(() => subsTrend(store, ym.value))
  const changeDelta = (id: string, eff: string) => planChangeDelta(store, id, ymOfDay(eff))

  const exportCsv = () => exportHomeCsv({ ym, dist, dates, sends, xfer, split, spare, spend })

  return {
    flow,
    money,
    dist,
    income,
    spend,
    outs,
    payOuts,
    fig,
    dates,
    salary,
    xfer,
    sends,
    basis,
    split,
    spare,
    places,
    why,
    laterIn,
    pays,
    later,
    nearest,
    cardBills,
    left,
    trend,
    changeDelta,
    exportCsv,
  }
}
