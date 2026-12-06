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

import { t, type MessageKey } from '../../i18n'
import { wonText } from '../../lib/format'
import { deleteItem, saveItem, sessionScope, store } from '../../lib/store'

// The state of the 총액 수정 dialog (see TotalDialog.vue): the month's adjustment or the phase's amount, its preview and
// the save / revert calls.
export function useTotalForm(
  props: { target: AllocationTarget; ym: string },
  emit: (e: 'close') => void,
) {
  const existing = adjustOf(store.monthAdjusts, props.ym, props.target.id)
  const ps = phaseScope(props.target, store, props.ym)
  const phase = 'phase' in ps ? ps.phase : null
  const n = phase ? (phaseNumbers(store.phases)[phase.id] ?? 0) : 0
  const group =
    props.target.kind === 'saving' || props.target.kind === 'invest' ? props.target.kind : null
  const cat = group ? t(`budget.${group}.cat` as MessageKey) : ''

  const start = adjustStart(store, props.ym, props.target)
  const scope = ref<AdjustScope>(phase && !existing ? 'phase' : 'month')
  const draft = ref<number | null>(
    scope.value === 'phase' && phase ? (phase.amounts[props.target.id] ?? 0) : start.current,
  )
  const reason = ref(existing?.reason ?? '')
  const value = computed(() => (typeof draft.value === 'number' ? draft.value : 0))
  const preview = computed(() =>
    adjustPreview(store, props.ym, props.target.id, value.value, scope.value),
  )

  const scopes = computed(() => [
    { id: 'month' as AdjustScope, label: t('budget.adjust.scopeMonth') },
    ...(phase ? [{ id: 'phase' as AdjustScope, label: t('budget.total.scopePhase', { n }) }] : []),
  ])
  const scopeHint = computed(() => {
    if (scope.value === 'phase' && phase)
      return phase.to
        ? t('budget.total.scopeHint', { to: phase.to })
        : t('budget.total.scopeHintOpen')
    return t('budget.adjust.hintMonth', { ym: ymLabel(props.ym) })
  })
  const onlyMonth = 'reason' in ps ? ps.reason : null
  const kindLabel = t(`payroll.kind.${props.target.kind}` as MessageKey)
  const amountSplit = onlyMonth === 'amountSplit'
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
  const baseLine =
    phase && !amountSplit ? t('budget.total.nowLine', { n, phase: phase.name }) : kindLabel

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
    baseLine,
    draft,
    preview,
    value,
    cat,
    scope,
    scopes,
    scopeHint,
    onlyMonth,
    reason,
    restName,
    signed,
    itemRows,
    amountSplit,
    group,
    itemSum,
    busy,
    error,
    revert,
    save,
  }
}
