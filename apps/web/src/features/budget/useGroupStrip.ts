import { accountLine } from '@allot/core/budget-page'
import { type SplitMode } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { fmtDate, fmtMoney } from '../../lib/display'
import { saveItem, saveSettings, store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import type { GroupData } from './useGroupData'
import { type ViewCell } from './viewTypes'

// The strip "월급에서 받는 돈": the cells, the split and the menu's total target (GroupPage.vue).
export function useGroupStrip(d: GroupData) {
  const {
    group,
    saving,
    m,
    cat,
    g,
    items,
    phase,
    numbers,
    target,
    ratio,
    adjust,
    adjustBase,
    targetValue,
    nextDate,
  } = d
  // ---------- the strip ----------
  const linked = computed(() =>
    target.value?.accountId
      ? (store.accounts.find((a) => a.id === target.value!.accountId) ?? null)
      : null,
  )
  const cells = computed<ViewCell[]>(() => {
    const p = phase.value
    const a = linked.value
    return [
      {
        label: t('budget.fromPay', { name: target.value?.name ?? m('targetName') }),
        value: fmtMoney(targetValue.value),
        big: true,
        sub: adjust.value
          ? t('budget.adjustedSub', { amount: fmtMoney(adjustBase.value) })
          : ratio.value
            ? p
              ? t('budget.total.nowLine', { n: numbers.value[p.id] ?? 0, phase: p.name })
              : t('budget.total.noPhase')
            : t('budget.itemsTotal'),
        action: target.value
          ? { label: t('budget.editTotal'), aria: t('budget.editTotalOf', { cat: cat.value }) }
          : undefined,
      },
      {
        label: t('budget.account'),
        value: a ? a.name : t('budget.notLinked'),
        sub: a ? accountLine(a) || undefined : t('budget.itemAccounts', { n: items.value.length }),
      },
      {
        label: t('budget.day'),
        value: t('budget.dayValue', { day: store.settings.transferDay }),
        sub: t('budget.nextTransfer', { date: fmtDate(nextDate.value) }),
      },
    ]
  })
  const splitOpts = computed(() => [
    { id: 'amount' as SplitMode, label: t('budget.splitAmount') },
    { id: 'ratio' as SplitMode, label: t('budget.splitRatio') },
  ])
  async function setSplit(mode: SplitMode) {
    if (mode === g.value.mode) return
    try {
      await saveSettings(saving ? { savingSplit: mode } : { investSplit: mode })
      showToast(t('budget.splitSaved'))
    } catch {
      /* the store shows why and puts the saved value back */
    }
  }
  const creating = ref(false)
  async function createTarget() {
    creating.value = true
    try {
      // spec 019 S-34: a target is saved with an account — the menu's total names its first item's account
      const first = items.value[0]
      if (!first) return
      const saved = await saveItem('targets', {
        id: '',
        name: m('targetName'),
        kind: group,
        accountId: first.id,
      })
      showToast(t('budget.targetCreated', { name: saved.name }))
    } catch {
      /* shown by the store */
    } finally {
      creating.value = false
    }
  }

  return { linked, cells, splitOpts, setSplit, creating, createTarget }
}
