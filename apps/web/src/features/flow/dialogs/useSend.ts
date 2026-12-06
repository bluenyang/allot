import { phaseAt, phaseNumbers } from '@allot/core/calc'
import type { AllocationTarget, DayShift } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import { t } from '../../../i18n'
import { startsInPast, thisYm } from '../../../lib/month'
import { newTargetOps } from '../../../lib/send-change'
import { saveBatch, saveItem, store } from '../../../lib/store'

// State and save of SendDialog (spec 019 S-15, S-8): money sent every month from an account of 자금 흐름.
export function useSend(
  props: { fromId: string; ym: string; payName: string },
  emit: (e: 'close') => void,
) {
  const now = thisYm()
  const payAcc = computed(() =>
    store.accounts.some((a) => a.id === store.settings.payAccountId)
      ? store.settings.payAccountId!
      : null,
  )
  /** 'pay' = the pay account; else an account id */
  const from = ref(props.fromId && props.fromId !== payAcc.value ? props.fromId : 'pay')
  const to = ref('')
  const name = ref('')
  const how = ref<'amount' | 'outgo'>('amount')
  const amount = ref<number | null>(null)
  const day = ref(String(store.settings.transferDay))
  const fromYm = ref(props.ym)
  const stop = ref('')
  const shift = ref<DayShift>('none')
  const note = ref('')
  const error = ref('')
  const busy = ref(false)
  const isPay = computed(() => from.value === 'pay')
  const fromOpts = computed(() => [
    ['pay', props.payName] as const,
    ...store.accounts.filter((a) => a.id !== payAcc.value).map((a) => [a.id, a.name] as const),
  ])
  const toOpts = computed(() => [
    ['', t('flow.send.pick')] as const,
    ...store.accounts
      .filter((a) => a.id !== (isPay.value ? payAcc.value : from.value))
      .map((a) => [a.id, a.name] as const),
  ])
  watch(from, () => {
    if (to.value && !toOpts.value.some((o) => o[0] === to.value)) to.value = ''
  })
  // the name follows the account it goes to until the user types one
  let autoName = ''
  watch(to, (id) => {
    const n = store.accounts.find((a) => a.id === id)?.name ?? ''
    if (!name.value.trim() || name.value === autoName) name.value = n
    autoName = n
  })
  const phase = computed(() => phaseAt(store.phases, props.ym))
  const phaseLabel = computed(() =>
    phase.value
      ? t('flow.phaseChip', {
          n: phaseNumbers(store.phases)[phase.value.id] ?? 0,
          name: phase.value.name,
        })
      : '',
  )
  const HOWS = computed(() =>
    (['amount', 'outgo'] as const).map((id) => ({ id, label: t(`flow.mode.${id}`) })),
  )
  const SHIFTS = computed(() =>
    (['before', 'none', 'after'] as const).map((id) => ({
      id,
      label: t(`settings.general.shiftShort.${id}`),
    })),
  )
  const dayOpts = Array.from(
    { length: 31 },
    (_, i) => [String(i + 1), t('transfers.dayOf', { n: i + 1 })] as const,
  )
  /** rc2-10 item 11: from the pay account it starts in the month looked at, from another account in its start month — a past one is said */
  const pastWarn = computed(() =>
    startsInPast(isPay.value ? props.ym : fromYm.value) ? t('flow.pastWarn') : '',
  )
  function problem(): string | null {
    if (!to.value) return t('flow.send.needTo')
    if (!name.value.trim()) return t('transfers.needName')
    if (isPay.value) return null
    if (from.value === to.value) return t('transfers.sameAccount')
    if (typeof amount.value !== 'number' || !(amount.value >= 1)) return t('transfers.needAmount')
    if (!fromYm.value) return t('transfers.needFrom')
    if (stop.value && stop.value <= fromYm.value) return t('transfers.stopEarly')
    return null
  }
  async function save() {
    error.value = problem() ?? ''
    if (error.value) return
    busy.value = true
    try {
      if (isPay.value) {
        // the target sends from the month looked at: the months before keep their numbers (rc2-7c, review rc2-r4 F-2)
        const ops = newTargetOps(
          store.phases,
          {
            name: name.value.trim(),
            accountId: to.value,
            amountMode: how.value,
            amount: typeof amount.value === 'number' ? amount.value : 0,
            note: note.value,
          },
          props.ym,
        )
        if (ops.length > 1) await saveBatch(ops)
        else
          await saveItem('targets', { id: '', ...(ops[0]!.data as Omit<AllocationTarget, 'id'>) })
      } else {
        await saveItem('transfers', {
          id: '',
          name: name.value.trim(),
          fromAccountId: from.value,
          toAccountId: to.value,
          amount: amount.value as number,
          day: Number(day.value),
          fromYm: fromYm.value,
          stopYm: stop.value || null,
          shift: shift.value,
          note: note.value,
        })
      }
      emit('close')
    } catch (e) {
      error.value = (e as Error).message
    } finally {
      busy.value = false
    }
  }
  return {
    now,
    from,
    to,
    name,
    how,
    amount,
    day,
    fromYm,
    stop,
    shift,
    note,
    error,
    busy,
    isPay,
    fromOpts,
    toOpts,
    phase,
    phaseLabel,
    HOWS,
    SHIFTS,
    dayOpts,
    pastWarn,
    save,
  }
}
