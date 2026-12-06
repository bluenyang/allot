import { spendingIn } from '@allot/core/calc'
import type { PayBy, Spending } from '@allot/core/data/types'
import { computed, type Ref } from 'vue'

import { mark, NONE } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { monthBasis } from '../../../lib/month'
import type { useGeneralRows } from './useGeneralRows'

type Rows = ReturnType<typeof useGeneralRows>

/** The three cards under the list (S-7): this month, to come by month, by payment method. */
export function useGeneralCards(gr: Rows, ymRef: Ref<string>) {
  const { general, mon, krw, payName } = gr
  const rows = gr.rows
  const names = (list: Spending[]) => {
    const u = [...new Set(list.map((s) => s.name))]
    return u.slice(0, 2).join(' · ') + (u.length > 2 ? ` +${u.length - 2}` : '')
  }
  const live = computed(() => general.value.filter((s) => !s.cancelled))
  // 1) the month: what the general spendings put on it (spendingIn): off the remainder and onto the subscription transfer
  const k1 = computed(() => {
    const m = spendingIn(general.value, ymRef.value, monthBasis.value)
    const list = [...new Map(m.items.map((i) => [i.spending.id, i.spending])).values()]
    return {
      total: m.remainder + m.subs,
      rem: m.remainder,
      subs: m.subs,
      n: list.length,
      names: names(list),
    }
  })
  // 2) to come: not cancelled, not paid, counted in a month after this one; sums by month
  const k2 = computed(() => {
    const by = new Map<string, { sum: number; list: Spending[] }>()
    for (const r of rows.value) {
      if ((r.st !== 'planned' && r.st !== 'billing') || r.rym <= ymRef.value) continue
      const g = by.get(r.rym) ?? { sum: 0, list: [] }
      g.sum += r.krw
      g.list.push(r.s)
      by.set(r.rym, g)
    }
    const months = [...by.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([m, g]) => ({ m, ...g }))
    const head = months.length > 4 ? months.slice(0, 3) : months
    const tail = months.length > 4 ? months.slice(3) : []
    const list = head.map((g) => ({
      key: g.m,
      label: mon(g.m),
      sub: g.list.map((s) => s.name).join(', '),
      v: g.sum,
    }))
    if (tail.length)
      list.push({
        key: 'later',
        label: t('spending.gen.later', { n: tail.length }),
        sub: '',
        v: tail.reduce((a, g) => a + g.sum, 0),
      })
    const first = months[0],
      last = months[months.length - 1]
    return {
      total: months.reduce((a, g) => a + g.sum, 0),
      n: months.reduce((a, g) => a + g.list.length, 0),
      list,
      range:
        !first || !last
          ? ''
          : first.m === last.m
            ? mon(first.m)
            : `${mon(first.m)} ~ ${mon(last.m)}`,
    }
  })
  // 3) by payment method: every spending that is not cancelled
  const k3 = computed(() => {
    const sum = (p: PayBy) =>
      live.value.filter((s) => s.payBy === p).reduce((a, s) => a + krw(s), 0)
    const parts = [
      { label: payName('card'), value: sum('card'), color: mark('spend') },
      { label: payName('salary'), value: sum('salary'), color: NONE.mark },
      { label: payName('subs'), value: sum('subs'), color: 'bg-line-2' },
    ]
    return { parts, total: parts.reduce((a, p) => a + p.value, 0), n: live.value.length }
  })
  const k1Parts = computed(() => [
    { label: t('spending.gen.fromRem'), value: k1.value.rem, color: mark('spend') },
    { label: t('spending.gen.toSubs'), value: k1.value.subs, color: NONE.mark },
  ])

  return { k1, k2, k3, k1Parts }
}
