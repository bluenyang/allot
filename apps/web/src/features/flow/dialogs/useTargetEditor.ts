import { modeOf, outgoCarriers } from '@allot/core/calc'
import type { AllocationKind, AllocationTarget, TargetAmountMode } from '@allot/core/data/types'
import { moneyFlow } from '@allot/core/money-flow'
import { computed, ref, watch } from 'vue'

import type { IconName } from '../../../components/ui/icons'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { knownIcon, targetDefault } from '../../../lib/icon-pick'
import { startsInPast, thisYm } from '../../../lib/month'
import { store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'

// State of TargetEditor (spec 019 S-19, S-25, S-26, S-30, S-34): the editor, the label / account / mode models, the step.
export function useTargetEditor(
  props: { initial: AllocationTarget | null; accountId?: string | null; ym: string },
  emit: (e: 'close') => void,
) {
  // spec 019 S-34 (the user's rule): a target is saved with an account (the server refuses one without)
  const blank = (): AllocationTarget => ({
    id: '',
    name: '',
    kind: 'fixed',
    note: '',
    accountId: null,
    amountMode: 'amount',
    icon: null,
  })
  const ed = useEditor('targets', blank, (x) =>
    !x.name.trim() ? t('payroll.needName') : !x.accountId ? t('payroll.needAccount') : null,
  )
  const edit = ed.item
  ed.open(props.initial ?? undefined)
  if (edit.value && !props.initial && props.accountId) edit.value.accountId = props.accountId
  watch(edit, (v) => {
    if (!v) emit('close')
  })
  const isNew = !props.initial
  const title = props.initial ? t('payroll.editTarget') : t('payroll.addTarget')
  const now = thisYm()

  const isGroup = (k: AllocationKind) => k === 'saving' || k === 'invest'

  // ---------- name and icon ----------
  const fallback = computed(() => {
    const x = edit.value!
    return targetDefault(x, store.accounts.find((a) => a.id === x.accountId)?.use)
  })
  /** The icon shown: the stored one the picker knows, else the default (a stored name it does not know is kept until a pick, S-22). */
  const iconDef = computed(() => !knownIcon(edit.value!.icon))
  const icon = computed<IconName>({
    get: () => (knownIcon(edit.value!.icon) ?? fallback.value) as IconName,
    set: (v) => {
      edit.value!.icon = v
    },
  })

  // ---------- the label and the account ----------
  // S-25, S-26 (W-18): the label (생활·구독·저축·투자·기타; 기타 = a fixed target, the remainder target shows as 기타) and, for
  // 생활·구독·기타, how the amount is found. Every old kind is one of them.
  type Label = 'living' | 'subscriptions' | 'saving' | 'invest' | 'other'
  const LABELS: Label[] = ['living', 'subscriptions', 'saving', 'invest', 'other']
  const labelOfKind = (k: AllocationKind): Label =>
    k === 'fixed' || k === 'remainder' ? 'other' : k
  // 저축·투자 may be on several accounts (spec 019 rc2-15b): only 생활·구독 are marked when another target has them
  const labelOption = (l: Label) => {
    const name = t(`flow.label.${l}`)
    return (l === 'living' || l === 'subscriptions') &&
      store.targets.some((x) => x.kind === l && x.id !== edit.value?.id)
      ? t('payroll.kindExists', { kind: name })
      : name
  }
  const labelOpts = computed(() => LABELS.map((l) => [l, labelOption(l)] as const))
  const label = computed<Label>({
    get: () => labelOfKind(edit.value!.kind),
    set: (l) => {
      const x = edit.value!
      if (l === 'other') {
        x.kind = x.kind === 'remainder' ? 'remainder' : 'fixed'
        return
      }
      // 여유 전부 is the remainder target, labelled 기타: another label takes that label's own way
      if (x.kind === 'remainder')
        x.amountMode = l === 'living' || l === 'subscriptions' ? 'outgo' : 'amount'
      x.kind = l
    },
  })
  // '' is "not linked" (null); a target opened without the key keeps it absent until a pick
  const account = computed({
    get: () => edit.value!.accountId ?? '',
    set: (v: string) => {
      edit.value!.accountId = v || null
    },
  })
  // S-30: the account the salary comes into is shown, not chosen (the server refuses it too); S-34: '연결 안 함' is shown,
  // not chosen — a target needs an account. Each says why.
  const payAcc = computed(() => store.settings.payAccountId ?? '')
  const accountOpts = computed(() => [
    ['', t('payroll.accountNone')] as const,
    ...store.accounts.map(
      (a) =>
        [
          a.id,
          a.id === payAcc.value ? t('payroll.accountIsPay', { name: a.name }) : a.name,
        ] as const,
    ),
  ])
  const accountOff = computed(() => ['', ...(payAcc.value ? [payAcc.value] : [])])

  // ---------- how the amount is found ----------
  const MODES = computed(() =>
    (['amount', 'outgo', 'remainder'] as const).map((id) => ({ id, label: t(`flow.mode.${id}`) })),
  )
  const hasMode = computed(() => !isGroup(edit.value!.kind))
  const mode = computed<TargetAmountMode>({
    get: () => modeOf(edit.value!),
    set: (v) => {
      const x = edit.value!
      x.amountMode = v
      // 여유 전부 is the remainder target (기타); leaving it makes the target a fixed one again
      if (v === 'remainder') x.kind = 'remainder'
      else if (x.kind === 'remainder') x.kind = 'fixed'
    },
  })
  /** What 나가는 만큼 would send this month (S-26): the parts of what leaves the chosen account, read from the month's plan. */
  const outgoNow = computed(() => {
    const x = edit.value!
    if (!hasMode.value || mode.value !== 'outgo') return null
    const p = x.id ? moneyFlow(store, props.ym).plan.byTarget[x.id] : undefined
    return p ? p.own + p.card : 0
  })
  /** another 나가는 만큼 target already sends what leaves this account (S-26: one per account) */
  const takenBy = computed(() => {
    const x = edit.value!
    if (!x.accountId || mode.value !== 'outgo') return ''
    const by = outgoCarriers(store.targets, store.accounts, props.ym).get(x.accountId)
    return by && by !== x.id ? (store.targets.find((y) => y.id === by)?.name ?? '') : ''
  })
  /** two steps (user, 2026-12-06: a long dialog is split into steps and scrolls inside): the target, then its months and memo */
  const step = ref(1)
  const steps = computed(() => [t('flow.targetSteps.basic'), t('flow.targetSteps.more')])
  function next() {
    const x = edit.value!
    const err = !x.name.trim()
      ? t('payroll.needName')
      : !x.accountId
        ? t('payroll.needAccount')
        : ''
    ed.error.value = err
    if (!err) step.value = 2
  }
  /** the mode's explanation, in the ? help after its name (not a paragraph under the buttons) */
  const modeHelp = computed(
    () =>
      `${!hasMode.value ? t(`payroll.kindHint.${edit.value!.kind}`) : t(`flow.modeHint.${mode.value}`)} ${t('payroll.onePerKind')}`,
  )
  /** the one short line under the mode: who already sends it, or this month's amount */
  const modeLine = computed(() =>
    !hasMode.value
      ? ''
      : takenBy.value
        ? t('flow.modeTakenShort', { name: takenBy.value })
        : mode.value === 'outgo' && outgoNow.value !== null
          ? t('flow.modeNowShort', { amount: fmtMoney(outgoNow.value) })
          : '',
  )
  const modeHint = computed(() => {
    const x = edit.value!
    const head = !hasMode.value
      ? t(`payroll.kindHint.${x.kind}`)
      : takenBy.value
        ? t('flow.modeTaken', { name: takenBy.value })
        : mode.value === 'outgo' && outgoNow.value !== null
          ? t('flow.modeNow', { hint: t('flow.modeHint.outgo'), amount: fmtMoney(outgoNow.value) })
          : t(`flow.modeHint.${mode.value}`)
    return `${head} ${t('payroll.onePerKind')}`
  })
  const groupSum = computed(() =>
    t(edit.value!.kind === 'invest' ? 'payroll.detailInvest' : 'payroll.detailSaving'),
  )

  // ---------- memo and months ----------
  const note = computed({
    get: () => edit.value!.note ?? '',
    set: (v: string) => {
      edit.value!.note = v
    },
  })
  // rc2-7b (S-16): '' in the month field is no bound (null)
  const from = computed({
    get: () => edit.value!.fromYm ?? '',
    set: (v: string) => {
      edit.value!.fromYm = v || null
    },
  })
  const stop = computed({
    get: () => edit.value!.stopYm ?? '',
    set: (v: string) => {
      edit.value!.stopYm = v || null
    },
  })
  const showMonths = computed(() => hasMode.value && mode.value !== 'remainder')

  /**
   * rc2-10 item 11: a target saved with a start month before this month changes the past months' numbers — said in the
   * foot before saving (never refused). For an edit, only when its label, mode, account or months changed.
   */
  const pastWarn = computed(() => {
    const x = edit.value
    if (!x || !startsInPast(x.fromYm)) return ''
    const o = x.id ? store.targets.find((y) => y.id === x.id) : undefined
    const same =
      !!o &&
      o.kind === x.kind &&
      modeOf(o) === modeOf(x) &&
      (o.accountId ?? null) === (x.accountId ?? null) &&
      (o.fromYm ?? null) === (x.fromYm ?? null) &&
      (o.stopYm ?? null) === (x.stopYm ?? null)
    return same ? '' : t('flow.pastWarn')
  })

  // ---------- delete ----------
  const askDel = ref(false)
  async function confirmDelete() {
    askDel.value = false
    await ed.remove()
  }
  return {
    ed,
    edit,
    isNew,
    title,
    now,
    iconDef,
    icon,
    labelOpts,
    label,
    account,
    accountOpts,
    accountOff,
    MODES,
    hasMode,
    mode,
    takenBy,
    step,
    steps,
    next,
    modeHelp,
    modeLine,
    modeHint,
    groupSum,
    note,
    from,
    stop,
    showMonths,
    pastWarn,
    askDel,
    confirmDelete,
  }
}
