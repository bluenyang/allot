import {
  baseAmount,
  chipOf,
  chipValue,
  fromChoice,
  fromOf,
  type Chip,
  type ChipPick,
  type FromChoice,
} from '@allot/core/budget-page'
import { addYm, livingAt, phaseAt, phaseNumbers } from '@allot/core/calc'
import type { LivingItem } from '@allot/core/data/types'
import { computed, reactive, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { thisYm } from '../../lib/month'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'

// The state of the 생활비 항목 dialog (see LivingItemEditor.vue): the editor, both steps' fields, save and delete.
// Returned as a reactive object so a step component reads `form.name` with refs unwrapped.
export function useLivingForm(props: { initial: LivingItem | null }, emit: (e: 'close') => void) {
  const now = thisYm()
  const KIND_IDS = ['food', 'transit', 'allowance', 'goods', 'other'] as const
  const METHOD_IDS = ['debit', 'credit', 'cash', 'transfer'] as const
  // The chip labels are the words stored in the free-text field, in the screen language when the editor opens.
  const kinds: Chip[] = KIND_IDS.map((id) => ({
    id,
    label: t(`budget.kinds.living.${id}` as MessageKey),
  }))
  const otherLabel = kinds.find((k) => k.id === 'other')!.label
  const methods: Chip[] = METHOD_IDS.map((id) => ({
    id,
    label: t(`budget.methods.${id}` as MessageKey),
  }))

  const blank = (): LivingItem => ({
    id: '',
    name: '',
    kind: '',
    payMethod: '',
    amount: '' as unknown as number,
    from: addYm(now, 1),
    code: null,
    note: '',
    amounts: {},
  })
  const step = ref(1)
  function validate(x: LivingItem) {
    if (!x.name.trim()) {
      step.value = 1
      return t('budget.editor.needName')
    }
    if (typeof x.amount !== 'number') {
      step.value = 2
      return t('budget.editor.needAmount')
    }
    return null
  }
  const ed = useEditor('livingItems', blank, validate)
  const edit = ed.item
  ed.open(props.initial ?? undefined)
  if (edit.value) {
    edit.value.note ??= ''
    edit.value.amounts ??= {}
  }
  watch(edit, (v) => {
    if (!v) emit('close')
  })
  const isNew = !props.initial
  const title = props.initial
    ? t('budget.editor.editLiving', { name: props.initial.name })
    : t('budget.editor.addLiving')
  const steps = computed(() => [t('budget.editor.stepBasic'), t('budget.editor.stepAmount')])

  // ---------- step 1 ----------
  const kindPick = ref<ChipPick>(
    isNew ? { id: kinds[0]!.id, text: '' } : chipOf(props.initial!.kind, kinds, 'other'),
  )
  const kindModel = computed({
    get: () => kindPick.value.id ?? '',
    set: (id: string) => {
      kindPick.value = { id, text: kindPick.value.text }
    },
  })
  const kindText = computed({
    get: () => kindPick.value.text,
    set: (v: string) => {
      kindPick.value = { id: kindPick.value.id, text: v }
    },
  })
  const clearKind = () => {
    kindPick.value = { id: null, text: kindPick.value.text }
  }
  /** A stored pay method that is none of the chips: shown as one more chip so it is kept. */
  const extraMethod =
    props.initial?.payMethod && !methods.some((m) => m.label === props.initial!.payMethod)
      ? props.initial.payMethod
      : ''
  const methodChips = computed(() =>
    [...methods.map((m) => m.label), ...(extraMethod ? [extraMethod] : [])].map((x) => ({
      id: x,
      label: x,
    })),
  )
  const method = computed({
    get: () => edit.value?.payMethod ?? '',
    set: (v: string) => {
      edit.value!.payMethod = v
    },
  })
  const clearMethod = () => {
    edit.value!.payMethod = ''
  }
  function next() {
    if (!edit.value!.name.trim()) {
      ed.error.value = t('budget.editor.needName')
      return
    }
    ed.error.value = ''
    step.value = 2
  }

  // ---------- step 2 ----------
  const amount = computed({
    get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
    set: (v: number | null) => {
      edit.value!.amount = (v ?? '') as number
    },
  })
  const others = computed(
    () =>
      livingAt(
        store.livingItems.filter((x) => x.id !== edit.value?.id),
        store.phases,
        now,
      ).sum,
  )
  const keptFrom = props.initial ? props.initial.from : null
  const fromSel = ref<FromChoice>(props.initial ? fromChoice(props.initial.from, now) : 'next')
  const fromOpts = computed(() => [
    ...(props.initial && fromChoice(keptFrom, now) === 'kept'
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
  const phaseValue = (id: string) => edit.value!.amounts[id] ?? null
  function setPhase(id: string, v: number | null) {
    if (v === null) delete edit.value!.amounts[id]
    else edit.value!.amounts[id] = v
  }
  const note = computed({
    get: () => edit.value?.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })

  function save() {
    const x = edit.value
    if (!x) return
    x.kind = chipValue(kindPick.value, kinds, 'other', otherLabel)
    x.from = fromOf(fromSel.value, keptFrom, now)
    void ed.save()
  }

  // ---------- delete ----------
  const askDel = ref(false)
  const delAmount = computed(() =>
    props.initial ? baseAmount(props.initial, phaseAt(store.phases, now)).amount : 0,
  )
  async function confirmDelete() {
    askDel.value = false
    await ed.remove()
  }

  return reactive({
    ed,
    edit,
    step,
    isNew,
    title,
    steps,
    kinds,
    kindPick,
    kindModel,
    kindText,
    clearKind,
    methodChips,
    method,
    clearMethod,
    next,
    amount,
    others,
    fromSel,
    fromOpts,
    numbers,
    phaseList,
    phaseValue,
    setPhase,
    note,
    save,
    askDel,
    delAmount,
    confirmDelete,
  })
}

export type LivingForm = ReturnType<typeof useLivingForm>
