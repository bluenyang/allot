// 현황 (spec 019 S-13, S-14): what the page and its info box show of one month, worked out once from the store. The
// money comes from `monthMoney` (src/lib/calc.ts) and `homeFigures` (src/lib/home.ts); this file only words it.
import { computed, type Ref } from 'vue'
import { store } from '../../lib/store'
import { ctxOf, modeOf, monthMoney, outgoPlan, parseDate, sendKind, splitRemainder, unallocated, type TargetOutgo } from '../../lib/calc'
import { homeFigures, KIND_ICON, outItems, rowTone } from '../../lib/home'
import { targetIconOf } from '../../lib/icon-pick'
import { monthDatesOf } from '../../lib/month'
import { kindDetail } from '../../lib/labels'
import { pctOf } from '../../lib/budget-page'
import { fmtMoney } from '../../lib/display'
import { monthShort } from '../../lib/format'
import { t } from '../../i18n'
import type { AllocationKind } from '../../data/types'
import type { Tone } from '../ui/tone'

/** Where each target is managed (S-13: every 나갈 돈 line goes to its menu; /pay became /flow, spec 019 S-12). */
export const OUT_PATH: Record<AllocationKind, string> = {
  living: '/living', subscriptions: '/spend/subs', fixed: '/flow', saving: '/saving', invest: '/invest', remainder: '/flow',
}
/** 돈의 흐름 on the month 현황 shows (Flow.vue reads `?ym=`). */
export const flowTo = (ym: string) => `/flow?ym=${ym}`
/** A target's menu; 돈의 흐름 carries the month. */
export const outPath = (kind: AllocationKind, ym: string) => (OUT_PATH[kind] === '/flow' ? flowTo(ym) : OUT_PATH[kind])

export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtMoney(Math.abs(n))
export const mdShort = (s: string) => { const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}` }

export interface SendRow { key: string; name: string; kind: AllocationKind; amount: number; tone: Tone; icon: string; sub: string; to: string }

export function useHome(ym: Ref<string>) {
  const money = computed(() => monthMoney(store, ym.value))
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
  const plan = computed(() => outgoPlan(store, ym.value, ctxOf(store), spend.value))
  /** The spendings 빠짐 counts (rc2-11 item 1): off the left over, but the card money a target sends — their sum is `fig.out`. */
  const outs = computed(() => outItems(spend.value.items, plan.value.cards, store.targets))
  /** The subscriptions paid from the pay account that no target sends (spec 019 S-31): in 빠짐 too, so its count and list hold them. */
  const payOuts = computed(() => plan.value.payOut.items.filter((i) => i.kind !== 'transfer')) // its subscriptions and the living items of its outgo cards (spec 019 S-35)
  /** A 나가는 만큼 line in short (S-26): its subscriptions, cards, transfers and living items, each sum not 0. */
  const outgoLine = (o: TargetOutgo | undefined) => {
    const sum = (kinds: string[]) => (o?.items ?? []).filter((i) => kinds.includes(i.kind)).reduce((a, i) => a + i.amount, 0)
    const n = (o?.items ?? []).filter((i) => i.kind === 'sub').length
    const parts = [
      [sum(['sub', 'round', 'spendSubs']), t('dashboard.home.outSubs', { n, amount: fmtMoney(sum(['sub', 'round', 'spendSubs'])) })],
      [sum(['card']), t('dashboard.home.outCard', { amount: fmtMoney(sum(['card'])) })],
      // a transfer into the account pays part of what leaves it (review rc2-r6 F-1): the line says the net
      [sum(['transfer', 'transferIn']), t('dashboard.home.outXfer', { amount: fmtMoney(sum(['transfer', 'transferIn'])) })],
      [sum(['living']), t('dashboard.home.outLiving', { amount: fmtMoney(sum(['living'])) })],
    ] as const
    return [t('flow.mode.outgo'), ...parts.filter(([v]) => Math.round(v) !== 0).map(([, text]) => text)].join(' · ')
  }
  /** A row's icon: its target's one icon (rc2-10 item 4, the same as 돈의 흐름's card), else its kind's. */
  const iconOf = (key: string, kind: AllocationKind) => { const tg = store.targets.find((x) => x.id === key); return tg ? targetIconOf(tg, store.accounts) : KIND_ICON[kind] }
  /** 보냄: every target but the remainder, in the user's order (the subscription line names the spendings it carries, S-14). */
  const sends = computed<SendRow[]>(() => dist.value.rows.filter((r) => r.kind !== 'remainder').map((r) => {
    const tg = store.targets.find((x) => x.id === r.key)
    const mode = tg && sendKind(tg) ? modeOf(tg) : null
    // S-25, S-26: the line says how the amount is found — 나가는 만큼 in parts, 고정 the phase's amount; the label alone no longer does
    // a 저축 / 투자 target on one of its items' accounts sends that account's items (spec 019 S-25, rc2-16c)
    const acc = tg?.accountId ? store.accounts.find((a) => a.id === tg.accountId) : undefined
    const ownItems = (r.kind === 'saving' || r.kind === 'invest') && acc && acc.group === r.kind ? t('dashboard.home.accountItems', { name: acc.name }) : ''
    const base = mode === 'outgo' ? r.detail || outgoLine(plan.value.byTarget[r.key])
      : mode === 'amount' ? r.detail || kindDetail('fixed')
      : r.kind === 'subscriptions' ? t('dashboard.home.subsSub', { n: activeSubs.value, amount: fmtMoney(subsMonthly.value) }) : r.detail || ownItems || kindDetail(r.kind)
    const added = r.kind === 'subscriptions' && fig.value.subsSpend > 0 ? ` · ${t('dashboard.home.subsAdded', { amount: fmtMoney(fig.value.subsSpend) })}` : ''
    return { key: r.key, name: r.name, kind: r.kind, amount: r.amount, tone: rowTone(r, store.targets, store.accounts), icon: iconOf(r.key, r.kind), sub: base + added, to: outPath(r.kind, ym.value) }
  }).concat(plan.value.payOut.items.filter((i) => i.kind === 'transfer').map((i): SendRow => ({
    // S-31, rc2-13c: a regular transfer out of the pay account is money sent (기타, the send colour), on its own date
    key: `po-${i.id}`, name: i.name, kind: 'fixed', amount: i.amount, tone: 'out', icon: 'swap', sub: t('dashboard.home.payOutSent', { date: mdShort(i.date) }), to: outPath('fixed', ym.value),
  }))))

  /** The basis pill: every line received, the salary not yet, or some other line not yet. */
  const basis = computed(() =>
    income.value.allReceived ? { tone: 'in' as Tone, icon: 'k-check', text: t('dashboard.home.basisReceived') }
    : salary.value.received === null ? { tone: 'warn' as Tone, icon: 'clock', text: t('dashboard.home.basisBeforePay') }
    : { tone: 'bal' as Tone, icon: 'clock', text: t('dashboard.home.basisPartly') })

  // the split is the user's setting: it applies with or without a 여유 전부 target (rc2-15c, review rc2-r10 F-1)
  const split = computed(() => splitRemainder(dist.value.remainder, store.remainderSplit))
  const spare = computed(() => unallocated(dist.value, store.remainderSplit))
  /** 여유 어디에 둘까: the remainder split, or the remainder target alone, or the pay account. */
  const places = computed(() => {
    const d = dist.value
    const rest = fig.value.rest
    if (!split.value.length && !d.remainderTarget) return [{ key: 'pay', name: t('dashboard.home.payAccount'), sub: t('dashboard.home.noTarget'), amount: Math.max(spare.value, 0) }]
    if (!split.value.length && d.remainderTarget) return [{ key: d.remainderTarget.id, name: d.remainderTarget.name, sub: t('dashboard.home.allOfIt'), amount: Math.max(rest, 0) }]
    return split.value.map((x, i, all) => ({
      key: x.id, name: x.name, amount: x.amount,
      sub: i === all.length - 1 ? t('dashboard.home.restOfIt') : t('dashboard.home.ratioOf', { pct: pctOf(x.ratio) }),
    }))
  })
  const why = computed(() => {
    const rest = fig.value.rest
    if (rest < 0) return t('dashboard.home.whyShort', { amount: fmtMoney(-rest) })
    if (salary.value.received === null) return t('dashboard.home.whyWait')
    const d = income.value.diff
    return d > 0 ? t('dashboard.home.whyMore', { amount: fmtMoney(d) }) : d < 0 ? t('dashboard.home.whyLess', { amount: fmtMoney(-d) }) : ''
  })
  /** The next yearly income of another month (the note under the income lines). */
  const laterIn = computed(() => {
    const x = income.value.later[0]
    return x ? t('dashboard.home.laterNote', { month: monthShort(Number(x.ym.slice(5))), name: x.name, amount: fmtMoney(x.amount) }) : ''
  })

  return { money, dist, income, spend, outs, payOuts, fig, dates, salary, xfer, sends, basis, split, spare, places, why, laterIn }
}
