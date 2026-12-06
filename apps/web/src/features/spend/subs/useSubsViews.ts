import { addYm, changesIn, monthMoney, planAt, ymRange } from '@allot/core/calc'
import type { PlanChange, Subscription } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import { t, type MessageKey } from '../../../i18n'
import { fxAmount } from '../../../lib/currency'
import { fmtMoney } from '../../../lib/display'
import { shareText, wonText } from '../../../lib/format'
import { cycleLabel, statusLabel } from '../../../lib/labels'
import { monthBasis, thisYm, ymOfDay } from '../../../lib/month'
import { store } from '../../../lib/store'
import { firstLine, monthly } from './subsRow'
import type { SubsRows } from './useSubsRows'

const remainderName = computed(() => store.targets.find((x) => x.kind === 'remainder')?.name ?? '')

export type SubsPreviewState = ReturnType<typeof useSubsPreview>
export type SubsCalcState = ReturnType<typeof useSubsCalc>

/** 전환 미리보기: two months side by side, what differs and the transfer's note. */
export function useSubsPreview() {
  const from = ref(thisYm())
  const nextDated = computed(
    () =>
      store.planChanges
        .filter((c) => c.effective && ymOfDay(c.effective) > thisYm())
        .map((c) => ymOfDay(c.effective!))
        .sort()[0],
  )
  const to = ref(nextDated.value ?? addYm(thisYm(), 1))
  const cmp = computed(() => {
    const a = monthMoney(store, from.value).transfer
    const b = monthMoney(store, to.value).transfer
    const ids = new Set([...a.items, ...b.items].map((i) => i.sub.id))
    const all = [...ids].map((id) => {
      const x = a.items.find((i) => i.sub.id === id)
      const y = b.items.find((i) => i.sub.id === id)
      return {
        id,
        name: (y ?? x)!.sub.name,
        before: x,
        after: y,
        diff: (y?.monthly ?? 0) - (x?.monthly ?? 0),
      }
    })
    const changed = all.filter(
      (r) => Math.abs(r.diff) >= 1 || r.before?.sub.plan !== r.after?.sub.plan,
    )
    return {
      a,
      b,
      changed,
      rest: all.length - changed.length,
      sa: a.monthlySum + a.yearlyMonthly,
      sb: b.monthlySum + b.yearlyMonthly,
    }
  })
  const previewNote = computed(() => {
    const { a, b } = cmp.value
    const d = b.transfer - a.transfer
    const range = `${fmtMoney(a.transfer)} → ${fmtMoney(b.transfer)}`
    if (d === 0) return t('subscriptions.noteSame', { amount: fmtMoney(a.transfer) })
    const keys = remainderName.value
      ? d > 0
        ? 'noteUpTo'
        : 'noteDownTo'
      : d > 0
        ? 'noteUp'
        : 'noteDown'
    return t(`subscriptions.${keys}` as MessageKey, { range, rem: remainderName.value })
  })
  return { from, to, cmp, previewNote }
}

export const planAmt = (i?: { sub: Subscription; monthly: number }) =>
  i ? `${firstLine(i.sub.plan) || '—'} · ${fmtMoney(i.monthly)}` : '—'

// ---------- changes ----------
function describe(c: PlanChange) {
  const base = store.subscriptions.find((s) => s.id === c.subId)
  const parts: string[] = []
  if (c.to.plan) parts.push(firstLine(c.to.plan))
  const code = c.to.currency ?? base?.currency
  if (c.to.amount != null)
    parts.push(code && code !== 'KRW' ? fxAmount(code, c.to.amount) : wonText(c.to.amount))
  if (c.to.cycle) parts.push(cycleLabel(c.to.cycle))
  if (c.to.status) parts.push(statusLabel(c.to.status))
  return parts.join(' · ')
}
/** 변경 일정: every plan change by date, with its effect on the monthly sum. */
export const useSubsChanges = () =>
  computed(() =>
    [...store.planChanges]
      .sort((a, b) => ((a.effective ?? '9999') < (b.effective ?? '9999') ? -1 : 1))
      .map((c) => {
        const base = store.subscriptions.find((s) => s.id === c.subId)
        let effect: number | null = null
        let title = base?.name ?? c.subId
        if (base && c.effective) {
          const m = ymOfDay(c.effective)
          const others = store.planChanges.filter((x) => x.id !== c.id)
          const before = planAt(base, others, m, monthBasis.value)
          const after = planAt(base, store.planChanges, m, monthBasis.value)
          effect = monthly(after) - monthly(before)
          if (firstLine(before.plan) !== firstLine(after.plan))
            title = `${base.name} · ${firstLine(before.plan) || '—'} → ${firstLine(after.plan) || '—'}`
        }
        return {
          c,
          title,
          name: base?.name ?? c.subId,
          detail: [describe(c), c.note].filter(Boolean).join(' · '),
          effect,
        }
      }),
  )

/** 이체액 계산: two months, 12 months of needed transfers and each subscription's share. */
export function useSubsCalc(ym: () => string, rows: SubsRows) {
  const subsName = computed(
    () =>
      store.targets.find((x) => x.kind === 'subscriptions')?.name ??
      t('subscriptions.transferName'),
  )
  const spendSubs = (m: string) => monthMoney(store, m).spend.subs
  const calcs = computed(() =>
    [ym(), addYm(ym(), 1)].map((m, i) => {
      const x = i === 0 ? rows.xfer.value : rows.xferNext.value
      return {
        m,
        title: `${t('subscriptions.ymTitle', { y: m.slice(0, 4), m: Number(m.slice(5, 7)) })}${changesIn(store.planChanges, m, monthBasis.value).length ? ` ${t('subscriptions.withChange')}` : ''}`,
        lines: [
          { k: t('subscriptions.monthlyTotal'), v: fmtMoney(x.monthlySum + x.yearlyMonthly) },
          {
            k: rows.otherForeign.value
              ? t('currency.fxBufferEach')
              : t('subscriptions.fxBuffer', { pct: store.settings.fxBuffer }),
            v: `+${fmtMoney(x.buffer)}`,
          },
          ...(spendSubs(m) > 0
            ? [{ k: t('subscriptions.spendLine'), v: `+${fmtMoney(spendSubs(m))}` }]
            : []),
          { k: t('subscriptions.neededTransfer'), v: fmtMoney(x.needed) },
          {
            k: t('subscriptions.roundTo', {
              unit: fmtMoney(store.settings.subRound),
              name: subsName.value,
            }),
            v: fmtMoney(x.transfer),
          },
        ],
      }
    }),
  )
  const chartFrom = ref(thisYm())
  const pick = ref(thisYm())
  const series = computed(() =>
    ymRange(chartFrom.value, 12).map((m) => {
      const v = monthMoney(store, m).transfer.needed
      const changed = changesIn(store.planChanges, m, monthBasis.value).length > 0
      return {
        label: m.slice(2).replace('-', '.'),
        value: v,
        current: m === pick.value,
        tip: `${m.slice(0, 4)}.${m.slice(5, 7)} ${fmtMoney(v)}${changed ? ` · ${t('transferChart.changed')}` : ''}`,
      }
    }),
  )
  const shares = computed(() => {
    const x = monthMoney(store, pick.value).transfer
    const total = x.monthlySum + x.yearlyMonthly
    return x.items.map((i) => ({
      id: i.sub.id,
      name: i.sub.name,
      plan: i.sub.plan,
      monthly: i.monthly,
      pct: shareText(i.monthly, total),
    }))
  })
  return { calcs, chartFrom, pick, series, shares }
}
