import {
  adjustable,
  adjustOf,
  adjustPreview,
  adjustStart,
  phaseScope,
  withTotal,
} from '@allot/core/budget-page'
import { addYm, modeOf, phaseNumbers, sendKind, splitOf, ymLabel } from '@allot/core/calc'
import { computed, ref, watch } from 'vue'

import { t } from '../../../i18n'
import { wonText } from '../../../lib/format'
import { monthDatesOf } from '../../../lib/month'
import { deleteItem, saveItem, sessionScope, store } from '../../../lib/store'

type Scope = 'month' | 'phase' | 'new'

// State and save of FlowEditDialog (spec 022 R-4): one target of the pay split, its amount and where the change goes.
export function useFlowEdit(
  props: { ym: string; pay: number; targetId?: string | null },
  emit: {
    (e: 'close'): void
    (e: 'newPhase', draft: { from: string; amounts: Record<string, number> }): void
  },
) {
  const targets = computed(() => store.targets.filter((x) => adjustable(x.kind)))
  const options = computed(() => targets.value.map((x) => [x.id, x.name] as const))
  const tid = ref<string>(
    props.targetId && targets.value.some((x) => x.id === props.targetId)
      ? props.targetId
      : (targets.value[0]?.id ?? ''),
  )
  const target = computed(() => targets.value.find((x) => x.id === tid.value) ?? null)

  const ps = computed(() =>
    target.value ? phaseScope(target.value, store, props.ym) : { reason: 'noPhase' as const },
  )
  const phase = computed(() => ('phase' in ps.value ? ps.value.phase : null))
  const phaseNo = computed(() =>
    phase.value ? (phaseNumbers(store.phases)[phase.value.id] ?? 0) : 0,
  )
  /** a phase amount is what this target sends: 고정, or a Savings / Investment total split by ratio */
  const isGroup = (k: string) => k === 'saving' || k === 'invest'
  const amountTarget = computed(
    () =>
      !!target.value &&
      ((sendKind(target.value) && modeOf(target.value) === 'amount') ||
        (isGroup(target.value.kind) &&
          splitOf(target.value.kind as 'saving' | 'invest', store.settings) === 'ratio')),
  )
  const existing = computed(() =>
    target.value ? adjustOf(store.monthAdjusts, props.ym, target.value.id) : undefined,
  )
  const start = computed(() =>
    target.value
      ? adjustStart(store, props.ym, target.value, props.pay)
      : { base: 0, current: 0, total: false },
  )

  const scope = ref<Scope>('month')
  const draft = ref<number | null>(start.value.current)
  const reason = ref(existing.value?.reason ?? '')
  watch(tid, () => {
    draft.value = start.value.current
    reason.value = existing.value?.reason ?? ''
    if ((scope.value === 'phase' && !phase.value) || (scope.value === 'new' && !amountTarget.value))
      scope.value = 'month'
  })
  const value = computed(() => (typeof draft.value === 'number' ? draft.value : 0))
  const next = computed(() => addYm(props.ym, 1))
  const range = computed(() =>
    phase.value
      ? `${ymLabel(phase.value.from)} ~ ${phase.value.to ? ymLabel(phase.value.to) : t('flow.ongoing')}`
      : '',
  )
  const scopes = computed(() => [
    { id: 'month' as Scope, label: t('mf.edit.month'), desc: ymLabel(props.ym) },
    {
      id: 'phase' as Scope,
      label: t('mf.edit.phase'),
      desc: phase.value ? range.value : t('mf.edit.noPhase'),
      off: !phase.value,
    },
    {
      id: 'new' as Scope,
      label: t('mf.edit.new'),
      desc: amountTarget.value
        ? t('mf.edit.from', { ym: ymLabel(next.value) })
        : t('mf.edit.noAmount'),
      off: !amountTarget.value,
    },
  ])
  const preview = computed(() =>
    target.value && scope.value !== 'new'
      ? adjustPreview(store, props.ym, target.value.id, value.value, scope.value, props.pay)
      : null,
  )
  const signed = (x: number) => (x < 0 ? `−${wonText(-x)}` : wonText(x))
  const restName = computed(() => {
    const r = store.targets.find((x) => x.kind === 'remainder')
    return r ? t('budget.total.restOf', { name: r.name }) : t('budget.total.rest')
  })
  const day = computed(() => Number(monthDatesOf(props.ym).transfer.date.slice(8)))
  const when = computed(() =>
    scope.value === 'month'
      ? t('mf.edit.whenMonth', { ym: ymLabel(props.ym) })
      : scope.value === 'phase'
        ? t('mf.edit.whenPhase', { n: phaseNo.value, range: range.value })
        : t('mf.edit.whenNew', { ym: ymLabel(next.value) }),
  )
  const title = computed(() =>
    target.value ? t('mf.edit.title', { name: target.value.name }) : t('mf.edit.titleNone'),
  )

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
    const tg = target.value
    if (!tg) return
    const amount = value.value
    if (scope.value === 'new') {
      emit('newPhase', {
        from: next.value,
        amounts: { ...phase.value?.amounts, [tg.id]: amount },
      })
      return
    }
    void run(async () => {
      if (scope.value === 'month') {
        await saveItem('monthAdjusts', {
          id: existing.value?.id ?? '',
          ym: props.ym,
          targetId: tg.id,
          amount,
          reason: reason.value,
        })
        return
      }
      const p = phase.value
      if (!p) return
      const s = sessionScope()
      const old = existing.value
      await saveItem(
        'phases',
        withTotal(store.phases, p.id, tg.id, amount).find((x) => x.id === p.id)!,
      )
      if (old && s.alive()) await deleteItem('monthAdjusts', old.id)
    })
  }
  return {
    targets,
    options,
    tid,
    target,
    existing,
    start,
    scope,
    draft,
    reason,
    scopes,
    preview,
    signed,
    restName,
    day,
    when,
    title,
    error,
    busy,
    save,
  }
}
