import { addYm, spendingIn } from '@allot/core/calc'
import type { Spending } from '@allot/core/data/types'
import { computed, type ComputedRef } from 'vue'

import { mark, NONE } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { monthBasis } from '../../../lib/month'
import { monOf, totalOf, type Item } from './instData'

/** The three cards (S-7): what is left, the next six months and the fees. */
export function useInstSummary(
  ym: () => string,
  inst: ComputedRef<Spending[]>,
  items: ComputedRef<Item[]>,
) {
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
    const months = Array.from({ length: 6 }, (_, k) => addYm(ym(), k))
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
  return { k1, k2, k3 }
}
