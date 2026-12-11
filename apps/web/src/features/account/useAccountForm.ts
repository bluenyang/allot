import { targetsOf, transfersOf } from '@allot/core/accounts'
import {
  chipOf,
  chipValue,
  fromOf,
  ratioOfPercent,
  type Chip,
  type ChipPick,
} from '@allot/core/budget-page'
import { ACCOUNT_USES, addYm, groupOf, splitOf } from '@allot/core/calc'
import type { Account, AccountUse, BudgetGroup } from '@allot/core/data/types'
import { computed, reactive, ref, watch } from 'vue'

import type { IconName } from '../../components/ui/icons'
import { t, type MessageKey } from '../../i18n'
import { accountDefault, knownIcon } from '../../lib/icon-pick'
import { thisYm } from '../../lib/month'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import { LIMITS, kindsOf } from './accountKinds'
import { useAccountMoney } from './useAccountMoney'

export type AccountDialogProps = {
  initial: Account | null
  /** the kind a new account starts with (the Savings / Investment page's 상품 추가 passes its menu) */
  use?: AccountUse
  /** the step it opens on (1 = the first) */
  startStep?: number
  /** the menu's total of the month the page shows (ratio split); left out = this month's */
  total?: number
}

// The state of the account dialog (see AccountDialog.vue): the editor, both steps' fields, save and delete.
// Returned as a reactive object so a step component reads `form.name` with refs unwrapped.
export function useAccountForm(
  props: AccountDialogProps,
  emit: { (e: 'close'): void; (e: 'saved', row: Account): void },
) {
  const now = thisYm()
  const startUse: AccountUse = props.initial?.use ?? props.use ?? 'other'
  const startGroup = groupOf({ use: startUse })
  const blank = (): Account => ({
    id: '',
    name: '',
    role: '',
    inflow: '',
    outflow: '',
    bank: '',
    last4: '',
    kind: '',
    rate: '',
    term: '',
    buffer: 0,
    goal: null,
    annualLimit: null,
    use: startUse,
    amount: (startGroup && splitOf(startGroup, store.settings) === 'amount' ? '' : 0) as number,
    ratio: null,
    from: startGroup ? addYm(now, 1) : null,
    stopFrom: null,
    goalAck: null,
    note: '',
    amounts: {},
    afterMaturity: '',
    icon: null,
  })
  const step = ref(props.startStep ?? 1)
  const group = computed<BudgetGroup | null>(() => groupOf(edit.value))
  const mode = computed(() => (group.value ? splitOf(group.value, store.settings) : 'amount'))
  function validate(x: Account) {
    if (!x.name.trim()) {
      step.value = 1
      return t('payroll.needAccountName')
    }
    if (group.value && mode.value === 'amount' && typeof x.amount !== 'number') {
      step.value = 2
      return t('budget.editor.needAmount')
    }
    return null
  }
  const ed = useEditor('accounts', blank, validate)
  const edit = ed.item
  ed.open(props.initial ?? undefined)
  if (edit.value) {
    edit.value.note ??= ''
    edit.value.amounts ??= {}
    edit.value.afterMaturity ??= ''
    edit.value.use ??= startUse
  }
  watch(edit, (v) => {
    if (!v) emit('close')
  })
  const isNew = !props.initial
  const title = props.initial
    ? startGroup
      ? t(startGroup === 'saving' ? 'budget.editor.editSaving' : 'budget.editor.editInvest', {
          name: props.initial.name,
        })
      : t('accounts.editor.editTitle')
    : startGroup
      ? t(startGroup === 'saving' ? 'budget.editor.addSaving' : 'budget.editor.addInvest')
      : t('accounts.editor.addTitle')
  const steps = computed(() => [t('accounts.editor.stepBasic'), t('accounts.editor.stepMoney')])
  const isPay = computed(() => !!edit.value?.id && edit.value.id === store.settings.payAccountId)

  // ---------- 종류 (R-1) ----------
  const uses = computed<Chip[]>(() =>
    ACCOUNT_USES.map((id) => ({ id, label: t(`mf.kind.${id}` as MessageKey) })),
  )
  const useModel = computed({
    get: () => edit.value?.use ?? 'other',
    set: (v: string) => {
      edit.value!.use = v as AccountUse
    },
  })
  /** a saved item that leaves the menu loses its monthly amount, ratio and phase amounts (said before the save) */
  const leaves = computed(() => !!props.initial && !!groupOf(props.initial) && !group.value)

  // text fields the stored row may lack (an account saved before the field existed): shown empty, written only when typed
  const text = (k: 'bank' | 'last4' | 'rate' | 'note' | 'afterMaturity' | 'role') =>
    computed({
      get: () => edit.value?.[k] ?? '',
      set: (v: string) => {
        edit.value![k] = v
      },
    })
  const bank = text('bank')
  const last4 = text('last4')
  const rate = text('rate')
  const note = text('note')
  const after = text('afterMaturity')
  const memo = text('role')

  // S-19: null = the default of its kind; a stored name the picker does not know is kept until another is picked (S-22)
  const fallback = computed(() => accountDefault(edit.value ?? {}))
  const iconDef = computed(() => !knownIcon(edit.value?.icon))
  const icon = computed({
    get: (): IconName => knownIcon(edit.value?.icon) ?? fallback.value,
    set: (v: IconName) => {
      edit.value!.icon = v
    },
  })
  const receives = computed(() => (edit.value?.id ? targetsOf(store.targets, edit.value.id) : []))

  // ---------- the product kind of a Savings / Investment item (spec 013 S-5) ----------
  const kinds = computed(() => (group.value ? kindsOf(group.value) : []))
  const otherKind = computed(() => kinds.value.find((k) => k.id === 'other')?.label ?? '')
  const kindPick = ref<ChipPick>({ id: null, text: '' })
  const limitFilled = ref('')
  function pickKind(id: string) {
    kindPick.value = { id, text: kindPick.value.text }
    const x = edit.value!
    if (
      group.value === 'invest' &&
      LIMITS[id] !== undefined &&
      (x.annualLimit === null || x.annualLimit === undefined)
    ) {
      x.annualLimit = LIMITS[id]!
      limitFilled.value = kinds.value.find((k) => k.id === id)!.label
    }
  }
  /** the chips of the menu the account is in now: the stored kind read against them; a new item starts on the first chip */
  function readKind(g: BudgetGroup | null) {
    if (!g) return
    const stored = edit.value?.kind ?? ''
    if (stored) kindPick.value = chipOf(stored, kindsOf(g), 'other')
    else if (isNew) {
      kindPick.value = { id: null, text: kindPick.value.text }
      pickKind(kindsOf(g)[0]!.id)
    } else kindPick.value = { id: null, text: '' }
  }
  readKind(group.value)
  watch(group, (g) => readKind(g))
  /** the typed text is kept for a later 기타; pressing the chosen chip again chooses none (an empty kind, as the API takes) */
  const clearKind = () => {
    kindPick.value = { id: null, text: kindPick.value.text }
  }
  const kindModel = computed({
    get: () => kindPick.value.id ?? '',
    set: (id: string) => pickKind(id),
  })
  const kindText = computed({
    get: () => kindPick.value.text,
    set: (v: string) => {
      kindPick.value = { id: kindPick.value.id, text: v }
    },
  })
  const cat = computed(() => (group.value ? t(`budget.${group.value}.cat` as MessageKey) : ''))

  function next() {
    if (!edit.value!.name.trim()) {
      ed.error.value = t('payroll.needAccountName')
      return
    }
    ed.error.value = ''
    step.value = 2
  }

  // ---------- step 2 ----------
  const money = useAccountMoney({
    edit,
    group,
    initial: () => props.initial,
    total: () => props.total,
    now,
    limitFilled,
  })

  function save() {
    const x = edit.value
    if (!x) return
    if (x.buffer === null || x.buffer === undefined) x.buffer = 0
    const g = group.value
    if (g) {
      x.kind = chipValue(kindPick.value, kinds.value, 'other', otherKind.value)
      if (g === 'saving') x.term = chipValue(money.termPick.value, money.terms, 'other', '')
      x.from = fromOf(money.fromSel.value, money.keptFrom, now)
      // the split decides which of the two the menu reads; the other is sent back as stored
      if (mode.value === 'ratio') x.ratio = ratioOfPercent(money.pct.value)
      if (typeof x.amount !== 'number' && mode.value === 'ratio') x.amount = 0
    } else {
      // only a Savings / Investment item carries these (the API's rule since spec 013 S-9)
      x.amount = 0
      x.ratio = null
      x.amounts = {}
    }
    // spec 027 D-4: the saved row (a new account's id with it) goes to the page before the dialog closes
    void ed.save((row) => emit('saved', row))
  }
  /** 다시 보내기 (S-7): clear the stop month and save. */
  function resume() {
    if (!edit.value) return
    edit.value.stopFrom = null
    save()
  }

  // ---------- delete ----------
  const askDel = ref(false)
  const delTransfers = computed(() =>
    props.initial ? transfersOf(store.transfers, props.initial.id).length : 0,
  )
  const delAmount = computed(
    () => money.month.value?.rows.find((r) => r.account.id === props.initial?.id)?.amount ?? 0,
  )
  async function confirmDelete() {
    askDel.value = false
    await ed.remove()
  }

  return reactive({
    ed,
    edit,
    step,
    group,
    mode,
    isNew,
    startGroup,
    title,
    steps,
    isPay,
    uses,
    useModel,
    leaves,
    bank,
    last4,
    rate,
    note,
    after,
    memo,
    iconDef,
    icon,
    receives,
    kinds,
    kindPick,
    limitFilled,
    clearKind,
    kindModel,
    kindText,
    cat,
    next,
    ...money,
    save,
    resume,
    askDel,
    delTransfers,
    delAmount,
    confirmDelete,
  })
}

export type AccountForm = ReturnType<typeof useAccountForm>
