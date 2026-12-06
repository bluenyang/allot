import { phaseNumbers } from '@allot/core/calc'
import { computed, ref } from 'vue'

import { t } from '../../../i18n'
import { store } from '../../../lib/store'
import { changeOptions, changePlan } from './changePlan'

// State and save of ChangeFromDialog (spec 019 S-16, S-30; rc2-7b): the account a fixed target or a regular transfer is
// sent from. The plan and the options are in ./changePlan; nothing before the month looked at moves.
export function useChangeFrom(
  props: { kind: 'target' | 'transfer'; id: string; ym: string; payName: string },
  emit: { (e: 'close'): void; (e: 'done'): void },
) {
  const payAcc = computed(() =>
    store.accounts.some((a) => a.id === store.settings.payAccountId)
      ? store.settings.payAccountId!
      : null,
  )
  const numbers = computed(() => phaseNumbers(store.phases))
  const to = ref('')
  const error = ref('')
  const busy = ref(false)
  const target = computed(() =>
    props.kind === 'target' ? (store.targets.find((x) => x.id === props.id) ?? null) : null,
  )
  const transfer = computed(() =>
    props.kind === 'transfer' ? (store.transfers.find((x) => x.id === props.id) ?? null) : null,
  )
  const name = computed(() => target.value?.name ?? transfer.value?.name ?? '')
  const opts = computed(() =>
    changeOptions(store, target.value, transfer.value, payAcc.value, props.payName),
  )
  const plan = computed(() =>
    changePlan(store, {
      pick: to.value,
      target: target.value,
      transfer: transfer.value,
      ym: props.ym,
      payName: props.payName,
      numbers: numbers.value,
    }),
  )
  async function save() {
    const run = plan.value.run
    if (!run) {
      error.value = plan.value.why ?? t('flow.send.pick')
      return
    }
    busy.value = true
    error.value = ''
    try {
      await run()
      emit('done')
      emit('close')
    } catch (e) {
      error.value = (e as Error).message
    } finally {
      busy.value = false
    }
  }
  return { to, error, busy, name, opts, plan, save }
}
