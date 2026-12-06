import {
  chipOf,
  fromChoice,
  percentOfRatio,
  ratioAmount,
  ratioOfPercent,
  type Chip,
  type ChipPick,
  type FromChoice,
} from '@allot/core/budget-page'
import { groupAt, phaseNumbers } from '@allot/core/calc'
import type { Account, BudgetGroup } from '@allot/core/data/types'
import { computed, ref, type Ref } from 'vue'

import { t } from '../../i18n'
import { store } from '../../lib/store'
import { termChips } from './accountKinds'

// Step 2 of the account dialog: the money fields (amount / ratio, phases, buffer, goal, limit, term, 언제부터).
export function useAccountMoney(opts: {
  edit: Ref<Account | null>
  group: Ref<BudgetGroup | null>
  initial: () => Account | null
  total: () => number | undefined
  now: string
  limitFilled: Ref<string>
}) {
  const { edit, group, now, limitFilled } = opts
  const initial = opts.initial()
  const isNew = !initial
  const amount = computed({
    get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
    set: (v: number | null) => {
      edit.value!.amount = (v ?? '') as number
    },
  })
  const buffer = computed({
    get: () => edit.value?.buffer ?? null,
    set: (v: number | null) => {
      edit.value!.buffer = v as number
    },
  })
  const goal = computed({
    get: () => edit.value?.goal ?? null,
    set: (v: number | null) => {
      edit.value!.goal = v
    },
  })
  const limit = computed({
    get: () => edit.value?.annualLimit ?? null,
    set: (v: number | null) => {
      edit.value!.annualLimit = v
      limitFilled.value = ''
    },
  })
  const pct = ref<number | null>(((p) => (p === '' ? null : p))(percentOfRatio(initial?.ratio)))
  const month = computed(() =>
    group.value
      ? groupAt(group.value, store.accounts, store.phases, store.targets, store.settings, now)
      : null,
  )
  const total = computed(() => opts.total() ?? month.value?.total ?? 0)
  const monthlyOfPct = computed(() => ratioAmount(total.value, ratioOfPercent(pct.value)))
  const others = computed(() =>
    (month.value?.rows ?? [])
      .filter((r) => r.account.id !== edit.value?.id)
      .reduce((a, r) => a + r.amount, 0),
  )

  const terms: Chip[] = termChips()
  const termPick = ref<ChipPick>(
    isNew ? { id: 'm12', text: '' } : chipOf(initial!.term, terms, 'other'),
  )
  const termModel = computed({
    get: () => termPick.value.id ?? '',
    set: (id: string) => {
      termPick.value = { id, text: termPick.value.text }
    },
  })
  const termText = computed({
    get: () => termPick.value.text,
    set: (v: string) => {
      termPick.value = { id: termPick.value.id, text: v }
    },
  })

  const keptFrom = initial ? (initial.from ?? null) : null
  const fromSel = ref<FromChoice>(initial ? fromChoice(initial.from, now) : 'next')
  const fromOpts = computed(() => [
    ...(initial && fromChoice(keptFrom, now) === 'kept'
      ? [
          {
            id: 'kept' as FromChoice,
            label: keptFrom
              ? t('budget.editor.fromKept', { ym: keptFrom })
              : t('budget.editor.fromStart'),
          },
        ]
      : []),
    { id: 'now' as FromChoice, label: t('budget.editor.fromNow') },
    { id: 'next' as FromChoice, label: t('budget.editor.fromNext') },
  ])

  const numbers = computed(() => phaseNumbers(store.phases))
  const phaseList = computed(() =>
    [...store.phases].sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0)),
  )
  const phaseValue = (id: string) => edit.value!.amounts?.[id] ?? null
  function setPhase(id: string, v: number | null) {
    const a = (edit.value!.amounts ??= {})
    if (v === null) delete a[id]
    else a[id] = v
  }

  return {
    amount,
    buffer,
    goal,
    limit,
    pct,
    month,
    total,
    monthlyOfPct,
    others,
    terms,
    termPick,
    termModel,
    termText,
    keptFrom,
    fromSel,
    fromOpts,
    numbers,
    phaseList,
    phaseValue,
    setPhase,
  }
}
