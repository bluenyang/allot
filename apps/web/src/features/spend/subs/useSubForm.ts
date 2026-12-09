import type {
  Category,
  Currency,
  Cycle,
  PayPath,
  SubStatus,
  Subscription,
} from '@allot/core/data/types'
import { computed, ref, watch, type Ref } from 'vue'

import { t } from '../../../i18n'
import { currencyCodes } from '../../../lib/currency'
import { CATEGORY_IDS, catLabel, cycleLabel, pathLabel, statusLabel } from '../../../lib/labels'
import { store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'
import { useSubPay } from './useSubPay'
import { useSubPlan } from './useSubPlan'

const PATH_IDS = ['direct', 'google', 'apple', 'telecom'] as const
const STATUS_IDS = ['active', 'company', 'cancelled'] as const
/** The category chips: the six of the list and 기타 (`other`, spec 013 S-18), a category like the others. */
const CATS: Category[] = [...new Set<Category>([...CATEGORY_IDS, 'other'])]

const blank = (): Subscription => ({
  id: '',
  name: '',
  category: 'tool',
  plan: '',
  amount: 0,
  currency: 'KRW',
  vat: 0,
  cycle: 'monthly',
  status: 'active',
  nextDate: '',
  path: 'direct',
  verified: false,
  note: '',
  cardId: null,
  accountId: null,
})

/** The 구독 add/edit dialog's state: the draft, its two steps, the options and what saving does. */
export function useSubForm(initial: Subscription | null, ym: () => string, onClosed: () => void) {
  /** the step shown, 1-based (the kit's Dialog) */
  const step = ref(1)
  function validate(s: Subscription) {
    if (!s.name.trim()) {
      step.value = 1
      return t('subscriptions.needName')
    }
    if (typeof s.amount !== 'number' || !(s.amount >= 0)) return t('subscriptions.needAmount')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.nextDate)) return t('subscriptions.needNext')
    return null
  }
  const {
    item: edit,
    error,
    busy,
    open,
    close,
    save: saveDraft,
    remove,
  } = useEditor('subscriptions', blank, validate)
  open(initial ?? undefined)
  if (edit.value) edit.value.note ??= ''
  // The title keeps the name the editor was opened with, not what is being typed.
  const title = initial
    ? t('subscriptions.editTitle', { name: initial.name })
    : t('subscriptions.addTitle')
  watch(edit, (v) => {
    if (!v) onClosed()
  })

  const askDel = ref(false)
  const steps = computed(() => [t('subscriptions.stepBasic'), t('subscriptions.stepPay')])
  const statusOpts = computed(() =>
    STATUS_IDS.map((id) => ({ id: id as SubStatus, label: statusLabel(id) })),
  )
  const cycleOpts = computed(() =>
    (['monthly', 'yearly'] as const).map((id) => ({ id: id as Cycle, label: cycleLabel(id) })),
  )
  const catChips = computed(() => CATS.map((k) => ({ id: k, label: catLabel(k) })))
  const pathOpts = computed(() => PATH_IDS.map((k) => [k as PayPath, pathLabel(k)] as const))
  // KRW, USD and every listed code (spec 013 S-23); the stored code stays an option
  const currencyOpts = computed(() =>
    currencyCodes(store.currencies, initial?.currency).map((id) => ({ id, label: id })),
  )
  const pay = useSubPay(edit)
  const plan = useSubPlan(edit, ym)

  // The model of an amount field is a number, or null while it is empty (refused on save, as before).
  const amount = computed({
    get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
    set: (v: number | null) => {
      edit.value!.amount = v as number
    },
  })
  const vat = computed({
    get: () => (typeof edit.value!.vat === 'number' ? edit.value!.vat : null),
    set: (v: number | null) => {
      edit.value!.vat = v as number
    },
  })
  const currency = computed({
    get: () => edit.value!.currency as string,
    set: (v: string) => {
      edit.value!.currency = v as Currency
    },
  })
  const note = computed({
    get: () => edit.value!.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })

  function next() {
    if (!edit.value!.name.trim()) {
      error.value = t('subscriptions.needName')
      return
    }
    error.value = ''
    step.value = 2
  }
  function save() {
    const s = edit.value
    if (!s) return
    if (s.currency === 'KRW') s.vat = 0
    else if (typeof s.vat !== 'number') s.vat = 0
    pay.applyTo(s)
    void saveDraft()
  }
  function toCancelled() {
    edit.value!.status = 'cancelled'
  }
  async function confirmDelete() {
    askDel.value = false
    await remove()
  }
  return {
    ...pay,
    ...plan,
    /** the draft, non-null while the dialog is shown (it only renders then) */
    sub: edit as Ref<Subscription>,
    edit,
    step,
    steps,
    title,
    error,
    busy,
    close,
    askDel,
    isNew: !initial,
    statusOpts,
    cycleOpts,
    catChips,
    pathOpts,
    currencyOpts,
    amount,
    vat,
    currency,
    note,
    next,
    save,
    toCancelled,
    confirmDelete,
  }
}
export type SubForm = ReturnType<typeof useSubForm>
