import type { Debt } from '@allot/core/data/types'
import { computed, ref, watch, type Ref } from 'vue'

import { t } from '../../i18n'
import { DEBT_METHODS, debtMethodLabel, isDebtMethod } from '../../lib/labels'

/**
 * 상환 방식 of a debt: a stored value that is none of the three is the text of 기타; an empty one selects nothing.
 * `edit` is the debt being edited, `initial` the one the editor opened with.
 */
export function useDebtMethod(edit: Ref<Debt | null | undefined>, initial: Debt | null) {
  const OTHER = 'other'
  const otherOpen = ref(!!initial?.method && !isDebtMethod(initial.method))
  const other = ref(otherOpen.value ? initial!.method : '')
  const methodOpts = computed(() => [
    ...DEBT_METHODS.map((m) => ({ id: m as string, label: debtMethodLabel(m) })),
    { id: OTHER, label: t('timeline.methodOther') },
  ])
  const method = computed({
    get: () =>
      otherOpen.value
        ? OTHER
        : edit.value && isDebtMethod(edit.value.method)
          ? edit.value.method
          : '',
    set: (id: string) => {
      if (id === OTHER) {
        otherOpen.value = true
        edit.value!.method = other.value
      } else {
        otherOpen.value = false
        edit.value!.method = id
      }
    },
  })
  function clearMethod() {
    if (otherOpen.value) return // 기타 pressed again stays 기타 with its text, as before
    otherOpen.value = false
    edit.value!.method = ''
  }
  watch(other, (v) => {
    if (otherOpen.value && edit.value) edit.value.method = v
  })
  return { otherOpen, other, methodOpts, method, clearMethod }
}
