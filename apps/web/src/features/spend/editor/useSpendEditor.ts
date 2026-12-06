import type { Spending } from '@allot/core/data/types'
import { provide, reactive, type InjectionKey, inject } from 'vue'

import { useSpendActions } from './useSpendActions'
import { useSpendCard } from './useSpendCard'
import { useSpendDates } from './useSpendDates'
import { useSpendFields, type SpendEditorProps } from './useSpendFields'
import { useSpendMoney } from './useSpendMoney'
import { useSpendPlan } from './useSpendPlan'
import { useSpendReplan } from './useSpendReplan'
import { useSpendRows } from './useSpendRows'

/**
 * The whole state of the spending editor, built in layers (inputs, card, dates, replan switch, money, plan, rows,
 * actions); each layer reads the ones before it. The result is provided to the step components as one reactive object.
 */
export function useSpendEditor(props: SpendEditorProps, onClose: () => void) {
  const hook = { validate: (_x: Spending): string | null => null }
  const fields = useSpendFields(props, (x) => hook.validate(x), onClose)
  const card = useSpendCard(fields)
  const dates = useSpendDates({ ...fields, ...card })
  const replan = useSpendReplan({ ...fields, ...card, ...dates })
  const money = useSpendMoney({ ...fields, ...replan })
  const plan = useSpendPlan({ ...fields, ...card, ...dates, ...replan, ...money })
  const rows = useSpendRows({ ...fields, ...card, ...dates, ...replan, ...money, ...plan })
  const actions = useSpendActions({ ...fields, ...card, ...dates, ...replan, ...money, ...plan })
  hook.validate = actions.validate
  const ctx = reactive({
    ...fields,
    ...card,
    ...dates,
    ...replan,
    ...money,
    ...plan,
    ...rows,
    ...actions,
  })
  provide(SPEND_FORM, ctx)
  return ctx
}

export type SpendForm = ReturnType<typeof useSpendEditor>
export const SPEND_FORM: InjectionKey<SpendForm> = Symbol('spend-form')

/** The editor's state, in a step component. */
export function useSpendForm(): SpendForm {
  const f = inject(SPEND_FORM)
  if (!f) throw new Error('useSpendForm outside the spending editor')
  return f
}
