import { computed, type ComputedRef } from 'vue'

import { mark } from '../../components/ui/tone'
import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { monthShort } from '../../lib/format'
import { ymOfDay } from '../../lib/month'
import { subName, type store } from '../../lib/store'
import { mdShort } from './homeUi'
import type { HomeBase } from './useHomeBase'

/** 이번 달: where 여유 goes and the trend of the subscription bars. */
export function useHomeMonth(
  base: HomeBase,
  nextChanges: ComputedRef<(typeof store.planChanges)[number][]>,
) {
  const { fig, dist, h, ym } = base
  const restNote = computed(() => {
    const amt = fmtMoney(fig.value.rest)
    if (fig.value.short) return t('dashboard.home.restNoteShort', { amount: amt })
    return dist.value.remainderTarget
      ? t('dashboard.home.restNoteTo', { amount: amt, name: dist.value.remainderTarget.name })
      : t('dashboard.home.restNotePay', { amount: amt })
  })
  /** The card of where this month's 여유 goes (user, 2026-12-03: "{target} 나누기" was unclear); its rows name the targets. */
  const splitTitle = computed(() =>
    !dist.value.remainderTarget && h.spare.value < 0
      ? t('dashboard.short')
      : t('dashboard.restGoes'),
  )
  const splitRows = computed(() => {
    const d = dist.value
    if (d.remainderTarget || h.split.value.length) {
      if (h.split.value.length)
        return h.split.value.map((x) => ({
          key: x.id,
          name: x.name,
          amount: x.amount,
          dot: mark('rest'),
        }))
      return [
        {
          key: d.remainderTarget!.id,
          name: d.remainderTarget!.name,
          amount: Math.max(fig.value.rest, 0),
          dot: mark('rest'),
        },
      ]
    }
    return [
      {
        key: 'pay',
        name: t('dashboard.inPayAccount'),
        amount: Math.abs(h.spare.value),
        dot: mark(h.spare.value < 0 ? 'warn' : 'rest'),
      },
    ]
  })
  const trendBars = computed(() =>
    h.trend.value.map((b) => {
      const name = monthShort(Number(b.ym.slice(5)))
      return {
        label: name,
        value: b.v,
        current: b.ym === ym.value,
        tip: `${name} ${fmtMoney(b.v)}`,
      }
    }),
  )
  const trendLabel = computed(() =>
    t('dashboard.trendLabel', { list: trendBars.value.map((b) => b.tip).join(', ') }),
  )
  const trendChange = computed(() => {
    const last = h.trend.value.at(-1)!.ym
    const c = nextChanges.value.find((x) => ymOfDay(x.effective!) <= last)
    if (!c) return null
    return {
      when: mdShort(c.effective!),
      name: subName(c.subId),
      plan: c.to.plan ?? '',
      delta: h.changeDelta(c.id, c.effective!),
    }
  })
  return { restNote, splitTitle, splitRows, trendBars, trendLabel, trendChange }
}
