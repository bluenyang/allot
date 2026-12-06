import type { Settings } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { saveSettings, store } from '../../../lib/store'

// FlowSetup's 분배 설정: the settings edited as a copy and saved with a button.
export function useFlowSettings() {
  const set = ref<Settings>({ ...store.settings })
  const setMsg = ref('')
  watch(
    () => store.settings,
    (s) => {
      set.value = { ...s }
    },
  )
  function resetSettings() {
    set.value = { ...store.settings }
    setMsg.value = ''
  }
  async function submitSettings() {
    try {
      await saveSettings(set.value)
      set.value = { ...store.settings }
      setMsg.value = t('settings.general.saved')
    } catch (e) {
      setMsg.value = (e as Error).message
    }
  }
  const netPay = computed({
    get: () => (typeof set.value.netPay === 'number' ? set.value.netPay : null),
    set: (v: number | null) => {
      set.value.netPay = v as number
    },
  })
  // 월급 받는 통장 (spec 019 S-10): '' is none (null), the unnamed pay account as before
  const payAccount = computed({
    get: () => set.value.payAccountId ?? '',
    set: (v: string) => {
      set.value.payAccountId = v || null
    },
  })
  const payAccountOpts = computed(() => [
    ['', t('payroll.payAccountNone')] as const,
    ...store.accounts.map((a) => [a.id, a.name] as const),
  ])
  /** S-30: the targets the chosen pay account would unlink when saved (the server does it in the same change set) — said before saving */
  const payUnlinks = computed(() =>
    set.value.payAccountId
      ? store.targets.filter((x) => x.accountId === set.value.payAccountId).map((x) => x.name)
      : [],
  )
  const ROUND_STD = [10_000, 50_000, 100_000]
  // The stored unit is always an option, also when it is not one of the usual ones (20,000 or 1,000, say).
  const roundOpts = computed(() => {
    const cur = store.settings.subRound
    const vals = [...ROUND_STD]
    if (cur !== 1 && !vals.includes(cur)) vals.push(cur)
    vals.sort((a, b) => a - b)
    return [
      ...vals.map((v) => [String(v), fmtMoney(v)] as const),
      ['1', t('payroll.roundOff')] as const,
    ]
  })
  const round = computed({
    get: () => String(set.value.subRound),
    set: (v: string) => {
      set.value.subRound = Number(v)
    },
  })
  return {
    setMsg,
    resetSettings,
    submitSettings,
    netPay,
    payAccount,
    payAccountOpts,
    payUnlinks,
    roundOpts,
    round,
  }
}
