import type { Plan, PlanChange } from '@allot/core/data/types'
import { computed, type Ref } from 'vue'

/** The "그대로" choice of a segment or dropdown: the field is left out of the change. */
export const KEEP = ''

type To = Partial<Plan>

/** Step 2's fields: every one optional, an empty one is left out of `to` (S-10). */
export function useChangeFields(edit: Ref<PlanChange | null>) {
  function field<K extends keyof Plan>(key: K, parse: (v: unknown) => Plan[K]) {
    return computed({
      get: () => edit.value!.to[key] ?? null,
      set: (v: unknown) => {
        const to = edit.value!.to as To
        if (v === '' || v == null) delete to[key]
        else to[key] = parse(v)
      },
    })
  }
  const planF = field('plan', (v) => String(v))
  const planText = computed({
    get: () => (planF.value as string | null) ?? '',
    set: (v: string) => {
      planF.value = v
    },
  })
  const amountF = field('amount', (v) => Number(v))
  const amount = computed({
    get: () => amountF.value as number | null,
    set: (v: number | null) => {
      amountF.value = v
    },
  })
  const vatF = field('vat', (v) => Number(v))
  const vat = computed({
    get: () => vatF.value as number | null,
    set: (v: number | null) => {
      vatF.value = v
    },
  })
  const currencyF = field('currency', (v) => v as Plan['currency'])
  const currency = computed({
    get: () => (currencyF.value as string | null) ?? KEEP,
    set: (v: string) => {
      currencyF.value = v
    },
  })
  const cycleF = field('cycle', (v) => v as Plan['cycle'])
  const cycle = computed({
    get: () => (cycleF.value as string | null) ?? KEEP,
    set: (v: string) => {
      cycleF.value = v
    },
  })
  const statusF = field('status', (v) => v as Plan['status'])
  const status = computed({
    get: () => (statusF.value as string | null) ?? KEEP,
    set: (v: string) => {
      statusF.value = v
    },
  })
  const note = computed({
    get: () => edit.value!.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })
  return { planText, amount, vat, currency, cycle, status, note }
}
