import { chargeKrw, monthlyKrw, num, planAt } from '@allot/core/calc'
import type { Subscription } from '@allot/core/data/types'
import { computed, type Ref } from 'vue'

import { t } from '../../../i18n'
import { fxAmount, rateFor, rateNum } from '../../../lib/currency'
import { wonText } from '../../../lib/format'
import { cycleLabel, statusLabel } from '../../../lib/labels'
import { monthBasis, ymOfDay } from '../../../lib/month'
import { pricedSettings, store } from '../../../lib/store'

const PLAN_KEYS = ['plan', 'amount', 'currency', 'vat', 'cycle', 'status'] as const
const planLabel = (): Record<(typeof PLAN_KEYS)[number], string> => ({
  plan: t('subscriptions.plan'),
  amount: t('subscriptions.amount'),
  currency: t('subscriptions.currency'),
  vat: 'VAT',
  cycle: t('subscriptions.cycle'),
  status: t('subscriptions.status'),
})
function show(k: (typeof PLAN_KEYS)[number], p: Subscription) {
  if (k === 'amount')
    return p.currency !== 'KRW' ? fxAmount(p.currency, p.amount) : wonText(p.amount)
  if (k === 'cycle') return cycleLabel(p.cycle)
  if (k === 'status') return statusLabel(p.status)
  if (k === 'vat') return `${p.vat}%`
  return String(p[k] || '—')
}

/** Step 2's derived numbers: the plan changes in force, the monthly preview and the rate of the currency. */
export function useSubPlan(edit: Ref<Subscription | null>, ym: () => string) {
  /** Fields where a plan change already in effect at the page's month overrides the base value being edited. */
  const overridden = computed(() => {
    const e = edit.value
    if (!e?.id) return null
    // a change is in effect from the month whose period holds its date (spec 018 S-3)
    const applied = store.planChanges.filter(
      (c) => c.subId === e.id && c.effective && ymOfDay(c.effective) <= ym(),
    )
    if (!applied.length) return null
    const eff = planAt(e, store.planChanges, ym(), monthBasis.value)
    const fields = PLAN_KEYS.filter((k) => eff[k] !== e[k]).map((k) => ({
      k,
      label: planLabel()[k],
      base: show(k, e),
      now: show(k, eff),
    }))
    return fields.length ? { fields, changes: applied } : null
  })
  const draft = computed(() => ({
    ...edit.value!,
    amount: Number(edit.value!.amount) || 0,
    vat: Number(edit.value!.vat) || 0,
  }))
  const monthly = computed(
    () =>
      wonText(monthlyKrw(draft.value, pricedSettings())) +
      (draft.value.cycle === 'yearly'
        ? ` ${t('subscriptions.yearOf', { amount: wonText(chargeKrw(draft.value, pricedSettings())) })}`
        : ''),
  )
  // the rate of the item's currency (USD: the settings' one, shown as before)
  const fx = computed(() => {
    const r = rateFor(edit.value!.currency, store.settings, store.currencies)
    return r ? `₩${edit.value!.currency === 'USD' ? num(r.rate) : rateNum(r.rate)}` : '—'
  })
  return { overridden, monthly, fx }
}
export type Overridden = NonNullable<ReturnType<typeof useSubPlan>['overridden']['value']>
