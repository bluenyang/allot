import {
  adjustOf,
  adjustPreview,
  adjustStart,
  phaseScope,
  withAdjust,
  withTotal,
  withoutAdjust,
  type AdjustScope,
} from '@allot/core/budget-page'
import { groupAt, phaseNumbers, ymLabel } from '@allot/core/calc'
import type { AllocationTarget } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import { t, type MessageKey } from '../../../i18n'
import { wonText } from '../../../lib/format'
import { deleteItem, saveItem, sessionScope, store } from '../../../lib/store'

// State and actions of AdjustDialog (spec 013 S-14): see the dialog for what each scope writes.
export function useAdjust(
  props: { target: AllocationTarget; ym: string; pay: number },
  emit: (e: 'close') => void,
) {
  const existing = adjustOf(store.monthAdjusts, props.ym, props.target.id)
  const ps = phaseScope(props.target, store, props.ym)
  const phase = 'phase' in ps ? ps.phase : null
  const n = phase ? (phaseNumbers(store.phases)[phase.id] ?? 0) : 0
  const group =
    props.target.kind === 'saving' || props.target.kind === 'invest' ? props.target.kind : null
  const cat = group ? t(`budget.${group}.cat` as MessageKey) : ''

  // What the dialog shows, pre-fills and steps from: in the ratio split the month's total, which the items share; else the
  // target's value (review rc2-1 F-1).
  const start = adjustStart(store, props.ym, props.target, props.pay)
  const scope = ref<AdjustScope>('month')
  const draft = ref<number | null>(start.current)
  const reason = ref(existing?.reason ?? '')
  const value = computed(() => (typeof draft.value === 'number' ? draft.value : 0))
  const preview = computed(() =>
    adjustPreview(store, props.ym, props.target.id, value.value, scope.value, props.pay),
  )

  const QUICK = [-100_000, -50_000, 50_000, 100_000]
  const quickLabel = (d: number) =>
    t(d < 0 ? 'budget.adjust.minus' : 'budget.adjust.plus', { n: Math.abs(d) / 10_000 })
  const bump = (d: number) => {
    draft.value = Math.max(0, value.value + d)
  }

  const scopes = computed(() => [
    { id: 'month' as AdjustScope, label: t('budget.adjust.scopeMonth') },
    ...(phase ? [{ id: 'phase' as AdjustScope, label: t('budget.adjust.scopePhase') }] : []),
  ])
  const scopeHint = computed(() => {
    if (scope.value === 'phase' && phase) {
      const range = phase.to ? `${phase.from} ~ ${phase.to}` : `${phase.from} ~`
      return t(group ? 'budget.adjust.hintPhaseRatio' : 'budget.adjust.hintPhase', { n, range })
    }
    return t('budget.adjust.hintMonth', { ym: ymLabel(props.ym) })
  })
  const onlyMonth = 'reason' in ps ? ps.reason : null
  const kindLabel = t(`payroll.kind.${props.target.kind}` as MessageKey)
  const amountSplit = onlyMonth === 'amountSplit'
  /**
   * What each item gets after the change: the ratio split shares the total by ratio; the amount split spreads the month's
   * value over the items in proportion to their amounts (review rc2-1 F-2) — unless no item sends that month.
   */
  const itemRows = computed(() => {
    if (!group || (amountSplit && start.base <= 0)) return []
    const v = value.value
    const adjusts =
      scope.value === 'month'
        ? withAdjust(store.monthAdjusts, props.ym, props.target.id, v)
        : withoutAdjust(store.monthAdjusts, props.ym, props.target.id)
    const phases =
      scope.value === 'phase' && phase
        ? withTotal(store.phases, phase.id, props.target.id, v)
        : store.phases
    return groupAt(group, store.accounts, phases, store.targets, store.settings, props.ym, adjusts)
      .rows
  })
  const itemSum = computed(() => itemRows.value.reduce((a, r) => a + r.amount, 0))
  const restName = computed(() => {
    const r = store.targets.find((x) => x.kind === 'remainder')
    return r ? t('budget.total.restOf', { name: r.name }) : t('budget.total.rest')
  })
  const signed = (x: number) => (x < 0 ? `−${wonText(-x)}` : wonText(x))
  const title = t('budget.adjust.title', { name: props.target.name })
  const desc = t('budget.adjust.desc', { ym: ymLabel(props.ym), kind: kindLabel })

  const error = ref('')
  const busy = ref(false)
  async function run(fn: () => Promise<unknown>) {
    busy.value = true
    error.value = ''
    try {
      await fn()
      emit('close')
    } catch (e) {
      error.value = (e as Error).message
    } finally {
      busy.value = false
    }
  }
  function save() {
    const amount = value.value
    void run(async () => {
      if (scope.value === 'month') {
        await saveItem('monthAdjusts', {
          id: existing?.id ?? '',
          ym: props.ym,
          targetId: props.target.id,
          amount,
          reason: reason.value,
        })
        return
      }
      if (!phase) return
      const s = sessionScope()
      const next = withTotal(store.phases, phase.id, props.target.id, amount).find(
        (p) => p.id === phase.id,
      )!
      await saveItem('phases', next)
      if (existing && s.alive()) await deleteItem('monthAdjusts', existing.id)
    })
  }
  function revert() {
    if (existing) void run(() => deleteItem('monthAdjusts', existing.id))
  }
  return {
    existing,
    start,
    group,
    cat,
    draft,
    value,
    preview,
    QUICK,
    quickLabel,
    bump,
    scope,
    scopes,
    scopeHint,
    onlyMonth,
    kindLabel,
    amountSplit,
    itemRows,
    itemSum,
    restName,
    signed,
    title,
    desc,
    reason,
    error,
    busy,
    save,
    revert,
  }
}
