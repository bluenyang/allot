import { addYm, monthlyKrw, monthMoney, num, planAt } from '@allot/core/calc'
import type { Plan, PlanChange, Subscription } from '@allot/core/data/types'
import { computed, ref, watch, type Ref } from 'vue'

import { t } from '../../../i18n'
import { chargeLabel, currencyCodes } from '../../../lib/currency'
import { fmtMoney } from '../../../lib/display'
import { cycleLabel, statusLabel } from '../../../lib/labels'
import { monthBasis, periodOfYm, thisYm, ymOfDay } from '../../../lib/month'
import { pricedSettings, store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'
import { KEEP, useChangeFields } from './useChangeFields'

const DATE = /^\d{4}-\d{2}-\d{2}$/
// the default date: the first day of next month (of its period, spec 018 S-3)
const nextStart = () => periodOfYm(addYm(thisYm(), 1)).start
const blank = (): PlanChange => ({
  id: '',
  subId: store.subscriptions[0]?.id ?? '',
  effective: nextStart(),
  to: {},
  note: '',
})
const keepLabel = () => t('subscriptions.unchanged')
const chargeText = (p: Plan) => chargeLabel(p, num)
const mo = (p: Subscription) => (p.status === 'active' ? monthlyKrw(p, pricedSettings()) : 0)
export const delta = (n: number) =>
  Math.abs(n) < 1 ? '' : ` (${n > 0 ? '+' : '−'}${fmtMoney(Math.abs(n))})`

/** The 플랜 전환 dialog's state: the draft change, its two steps, the options and the preview. */
export function useChangeForm(initial: PlanChange | null, onClosed: () => void) {
  /** the step shown, 1-based (the kit's Dialog) */
  const step = ref(1)
  function validate(c: PlanChange) {
    if (!c.subId) {
      step.value = 1
      return t('subscriptions.needSub')
    }
    if (!Object.keys(c.to).length) return t('subscriptions.needField')
    return null
  }
  const {
    item: edit,
    error,
    busy,
    open,
    close,
    save,
    remove,
  } = useEditor('planChanges', blank, validate)
  open(initial ?? undefined)
  const title = initial
    ? t('subscriptions.editChangeTitle', {
        name: store.subscriptions.find((s) => s.id === initial.subId)?.name ?? '',
      })
    : t('subscriptions.addChange')
  watch(edit, (v) => {
    if (!v) onClosed()
  })

  const askDel = ref(false)
  const steps = computed(() => [t('subscriptions.stepTarget'), t('subscriptions.stepNewPlan')])
  // 그대로, KRW, USD and every listed code (spec 013 S-23); the stored code stays an option
  const currencyOpts = computed(() => [
    { id: KEEP, label: keepLabel() },
    ...currencyCodes(store.currencies, initial?.to.currency).map((id) => ({
      id: id as string,
      label: id,
    })),
  ])
  const cycleOpts = computed(() => [
    { id: KEEP, label: keepLabel() },
    ...(['monthly', 'yearly'] as const).map((id) => ({ id: id as string, label: cycleLabel(id) })),
  ])
  const statusOpts = computed(() => [
    { id: KEEP, label: keepLabel() },
    ...(['active', 'company', 'cancelled'] as const).map((id) => ({
      id: id as string,
      label: statusLabel(id),
    })),
  ])

  // ---------- step 1 ----------
  const subs = computed(() => store.subscriptions)
  const subOpts = computed(() => {
    const opts: (readonly [string, string])[] = subs.value.map((x) => [x.id, x.name] as const)
    const cur = edit.value?.subId ?? ''
    return cur && !opts.some((o) => o[0] === cur) ? [...opts, [cur, cur] as const] : opts
  })
  const subId = computed({
    get: () => edit.value!.subId,
    set: (v: string) => {
      edit.value!.subId = v
    },
  })
  const sub = computed(() => subs.value.find((s) => s.id === edit.value?.subId))
  const others = computed(() => store.planChanges.filter((c) => c.id !== edit.value?.id))
  // No date is "날짜 미정" (`effective: null`).
  const undated = computed({
    get: () => !DATE.test(edit.value?.effective ?? ''),
    set: (on: boolean) => {
      edit.value!.effective = on ? null : nextStart()
    },
  })
  const effective = computed({
    get: () => edit.value!.effective ?? '',
    set: (v: string) => {
      edit.value!.effective = v === '' ? null : v
    },
  })
  const current = computed(() => {
    const s = sub.value
    if (!s) return ''
    const p = planAt(s, others.value, thisYm(), monthBasis.value)
    return `${(p.plan || '—').split('\n')[0]} · ${chargeText(p)} / ${p.cycle === 'yearly' ? t('subscriptions.perYear') : t('subscriptions.perMonth')}${p.status === 'active' ? '' : ` · ${statusLabel(p.status)}`}`
  })

  // ---------- step 2 ----------
  // the month the change comes in: the one whose period holds its date (an undated one: this month)
  const month = computed(() => (undated.value ? thisYm() : ymOfDay(edit.value!.effective!)))
  // VAT is always there; it only counts for a foreign currency, which the hint says.
  const isForeign = computed(() => {
    const c =
      edit.value?.to.currency ??
      (sub.value
        ? planAt(sub.value, others.value, month.value, monthBasis.value).currency
        : undefined)
    return !!c && c !== 'KRW'
  })
  /** Monthly amount of this subscription and the subscription transfer, without and with the change, in the month it applies. */
  const pv = computed(() => {
    const e = edit.value
    const s = sub.value
    if (!e || !s) return null
    // the draft dated on the month's first day, so an undated change shows in this month too
    const draft: PlanChange = { ...e, effective: periodOfYm(month.value).start, to: { ...e.to } }
    const withDraft = [...others.value, draft]
    return {
      before: mo(planAt(s, others.value, month.value, monthBasis.value)),
      after: mo(planAt(s, withDraft, month.value, monthBasis.value)),
      // Both sides carry the month's one-off spendings, so the difference stays the plan change's own.
      xa: monthMoney({ ...store, planChanges: others.value }, month.value).transfer.transfer,
      xb: monthMoney({ ...store, planChanges: withDraft }, month.value).transfer.transfer,
    }
  })

  function next() {
    if (!edit.value!.subId) {
      error.value = t('subscriptions.needSub')
      return
    }
    error.value = ''
    step.value = 2
  }
  async function confirmDelete() {
    askDel.value = false
    await remove()
  }
  return {
    ...useChangeFields(edit),
    /** the draft, non-null while the dialog is shown (it only renders then) */
    change: edit as Ref<PlanChange>,
    edit,
    step,
    steps,
    title,
    error,
    busy,
    close,
    save,
    askDel,
    isNew: !initial,
    currencyOpts,
    cycleOpts,
    statusOpts,
    subOpts,
    subId,
    undated,
    effective,
    current,
    isForeign,
    pv,
    next,
    confirmDelete,
  }
}
export type ChangeForm = ReturnType<typeof useChangeForm>
