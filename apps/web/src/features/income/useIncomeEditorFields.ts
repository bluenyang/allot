import type { IncomeItem } from '@allot/core/data/types'
import { computed, type Ref } from 'vue'

import { t } from '../../i18n'
import { store } from '../../lib/store'

type Cycle = IncomeItem['cycle']

/**
 * The regular-income editor's fields as the controls take them (the draft is `edit`): the cycle, the amount, the day
 * and the month as the drawn select's string keys, the account ('' is none) and the memo.
 */
export function useIncomeEditorFields(
  edit: Ref<IncomeItem | null | undefined>,
  initial: () => IncomeItem | null,
  shownMonth: () => number,
) {
  const CYCLES = computed(() => [
    { id: 'monthly' as Cycle, label: t('income.editor.monthly') },
    { id: 'yearly' as Cycle, label: t('income.editor.yearly') },
  ])
  /** A monthly income has no month; a yearly one keeps the month it had, else the month shown. */
  const cycle = computed<Cycle>({
    get: () => edit.value!.cycle,
    set: (c) => {
      const x = edit.value!
      x.cycle = c
      x.month = c === 'yearly' ? (x.month ?? initial()?.month ?? shownMonth()) : null
    },
  })
  const amount = computed({
    get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
    set: (v: number | null) => {
      edit.value!.amount = v as number
    },
  })
  // the drawn select takes string keys: the day and the month as their numbers' text (the stored value is always listed)
  const dayOpts = computed(() =>
    Array.from(
      { length: 31 },
      (_, i) => [String(i + 1), t('income.editor.dayOf', { n: i + 1 })] as const,
    ),
  )
  const monthOpts = computed(() =>
    Array.from(
      { length: 12 },
      (_, i) => [String(i + 1), t('income.editor.monthOf', { n: i + 1 })] as const,
    ),
  )
  const day = computed({
    get: () => String(edit.value!.day),
    set: (v: string) => {
      edit.value!.day = Number(v)
    },
  })
  const month = computed({
    get: () => String(edit.value!.month ?? shownMonth()),
    set: (v: string) => {
      edit.value!.month = Number(v)
    },
  })
  // '' is "none" (null)
  const account = computed({
    get: () => edit.value?.accountId ?? '',
    set: (v: string) => {
      edit.value!.accountId = v || null
    },
  })
  const accountOpts = computed(() => [
    ['', t('income.editor.accountNone')] as const,
    ...store.accounts.map((a) => [a.id, a.name] as const),
  ])
  const note = computed({
    get: () => edit.value!.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })
  return { CYCLES, cycle, amount, dayOpts, monthOpts, day, month, account, accountOpts, note }
}
