// What the goal and maturity cards do: 계속 보내기 / 멈추기 (spec 013 S-7, S-15).
import type { Account } from '@allot/core/data/types'
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { t } from '../../i18n'
import { ApiError } from '../../lib/api'
import { keepMaturity } from '../../lib/goals'
import { saveItem } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { ymText, type GoalItem } from './goal-words'

export function useGoalActions() {
  const router = useRouter()
  const goalBusy = ref('')
  const goalError = reactive<Record<string, string>>({})
  async function decideGoal(a: Account, patch: Partial<Account>, done: () => void) {
    goalBusy.value = a.id
    goalError[a.id] = ''
    try {
      await saveItem('accounts', { ...(JSON.parse(JSON.stringify(a)) as Account), ...patch })
      done()
    } catch (e) {
      goalError[a.id] = e instanceof ApiError ? e.message : t('pending.failed')
    } finally {
      goalBusy.value = ''
    }
  }
  const stopGoal = (a: Account, stopFrom: string) =>
    decideGoal(a, { stopFrom }, () =>
      showToast(t('goals.stopped', { name: a.name, ym: ymText(stopFrom) }), {
        actionLabel: t('goals.toHistory'),
        onAction: () => {
          void router.push('/history')
        },
      }),
    )
  const keepGoal = (a: Account) =>
    decideGoal(a, { goalAck: a.goal ?? null }, () => showToast(t('goals.kept', { name: a.name })))
  /** 계속 보내기 on a maturity card: nothing goes to the server (spec 013 S-15). */
  function keepMat(a: Account, month: string) {
    keepMaturity(a.id, month)
    showToast(t('goals.maturityKept', { name: a.name }))
  }
  const keep = (g: GoalItem) =>
    g.kind === 'goal' ? keepGoal(g.alert.account) : keepMat(g.alert.account, g.alert.month)
  const stop = (g: GoalItem) => stopGoal(g.alert.account, g.alert.stopFrom)
  return { goalBusy, goalError, keep, stop }
}
