import { replan as doReplan, ymd } from '@allot/core/calc'
import type { Currency, PayBy, Spending, SpendHow, SpendInterval } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import { t } from '../../../i18n'
import { currencyCodes } from '../../../lib/currency'
import { localToday } from '../../../lib/now'
import { store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'
import { CATS, COUNTS, catOf, catWord, feeOf } from './constants'

export interface SpendEditorProps {
  initial: Spending | null
  /** which tab asked for a new one: decides how it starts (일시불 or 카드 할부) */
  start?: 'general' | 'inst'
}

/** The raw inputs of the editor and what follows from them alone (no card, no dates, no plan). */
export function useSpendFields(
  props: SpendEditorProps,
  validate: (x: Spending) => string | null,
  onClose: () => void,
) {
  const today = ymd(localToday())
  const I = props.initial
  const storedFirst = I?.rounds.find((r) => r.no === 1)?.date ?? ''
  const storedCustom =
    I?.interval === 'custom'
      ? [...I.rounds]
          .filter((r) => r.no <= I.count)
          .sort((a, b) => a.no - b.no)
          .map((r) => r.date)
      : []
  const blank = (): Spending => ({
    id: '',
    name: '',
    note: '',
    category: '',
    bought: today,
    amount: 0,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: props.start === 'inst' ? 'installment' : 'lump',
    payBy: 'card',
    count: props.start === 'inst' ? 6 : 1,
    fee: 0,
    interval: null,
    cancelled: false,
    cardId: null,
    refillFrom: null,
    rounds: [],
  })
  const {
    item: edit,
    error,
    busy,
    open,
    close,
    save: saveDraft,
    remove,
  } = useEditor('spendings', blank, validate)
  open(I ?? undefined)
  watch(edit, (v) => {
    if (!v) onClose()
  })
  const isNew = !I
  const title = I
    ? t(I.how === 'lump' ? 'spending.ed.editGeneral' : 'spending.ed.editInst', { name: I.name })
    : t(props.start === 'inst' ? 'spending.addInst' : 'spending.addGeneral')

  // ---------- what the user types ----------
  const name = ref(I?.name ?? '')
  const note = ref(I?.note ?? '')
  const amount = ref<number | null>(I ? I.amount : null)
  const currency = ref<Currency>(I?.currency ?? 'KRW')
  const bought = ref(I?.bought ?? edit.value!.bought)
  const catId = ref(I ? catOf(I.category) || 'other' : 'living')
  const catOther = ref(I && !catOf(I.category) ? I.category : '')
  const catTouched = ref(false) // an untouched category is saved as it was stored, whatever language the chips are in
  const cat = computed({
    get: () => catId.value,
    set: (id: string) => {
      catId.value = id
      catTouched.value = true
    },
  })
  const catChips = computed(() => [
    ...CATS.map(([id]) => ({ id: id as string, label: catWord(id) })),
    { id: 'other', label: t('spending.ed.catOther') },
  ])
  const how = ref<SpendHow>(edit.value!.how)
  const payBy = ref<PayBy>(edit.value!.payBy)
  const countSel = ref(
    I
      ? how.value !== 'lump' && COUNTS[how.value as keyof typeof COUNTS]?.includes(I.count)
        ? String(I.count)
        : 'c'
      : how.value === 'split'
        ? '3'
        : '6',
  )
  const countCustom = ref<number | null>(
    I && countSel.value === 'c' && how.value !== 'lump' ? I.count : null,
  )
  const feeOn = ref((I?.fee ?? 0) > 0)
  const fee = ref<number | null>(I && I.fee > 0 ? I.fee : null)
  const interval = ref<SpendInterval>(I?.interval ?? 'monthly')
  const customDates = ref<string[]>([...storedCustom])
  // a lump sum is 남음, 냄 or 취소 (review 13); 취소 means refunded or never paid (A-38): cancelled, and its round is left, so it counts nowhere
  // the card (S-13): a stored one stays as it is until the user picks another; '' = none
  const cardId = ref(I?.cardId ?? '')
  const lumpState = ref<'left' | 'paid' | 'cancelled'>(
    I?.how === 'lump'
      ? I.cancelled
        ? 'cancelled'
        : I.rounds.find((r) => r.state !== 'merged')?.state === 'paid'
          ? 'paid'
          : 'left'
      : 'left',
  )

  /** the step shown, 1-based (the kit's Dialog) */
  const step = ref(1)
  const askDel = ref(false)
  const askRe = ref(false)
  const steps = computed(() => [
    t('spending.ed.stepBought'),
    t('spending.ed.stepHow'),
    t('spending.ed.stepRounds'),
  ])
  // KRW, USD and every listed code (spec 013 S-23); the stored code stays an option
  const currencyOpts = computed(() =>
    currencyCodes(store.currencies, I?.currency).map((id) => ({ id, label: id })),
  )
  const curModel = computed({
    get: () => currency.value as string,
    set: (v: string) => {
      currency.value = v as Currency
    },
  })
  const howOpts = computed(() => [
    { id: 'lump' as SpendHow, label: t('spending.ed.howLump') },
    { id: 'installment' as SpendHow, label: t('spending.ed.howInst') },
    { id: 'split' as SpendHow, label: t('spending.ed.howSplit') },
    { id: 'buffer' as SpendHow, label: t('spending.ed.howBuffer') },
  ])
  const stateOpts = computed(() => [
    { id: 'left' as const, label: t('spending.inst.round.left') },
    { id: 'paid' as const, label: t('spending.inst.round.paid') },
    { id: 'cancelled' as const, label: t('spending.ed.stateCancelled') },
  ])
  const feeOpts = computed(() => [
    { id: 'free' as const, label: t('spending.ed.interestFree') },
    { id: 'fee' as const, label: t('spending.ed.interestFee') },
  ])
  const feeSel = computed({
    get: () => (feeOn.value ? ('fee' as const) : ('free' as const)),
    set: (v: 'fee' | 'free') => {
      feeOn.value = v === 'fee'
    },
  })
  const intervalOpts = computed(() =>
    (['monthly', 'biweekly', 'custom'] as const).map(
      (v) => [v, t(`spending.ed.interval.${v}` as 'spending.ed.interval.monthly')] as const,
    ),
  )
  const multi = computed(() => how.value !== 'lump')
  const isBuf = computed(() => how.value === 'buffer')
  const countOpts = computed(() => [
    ...COUNTS[how.value === 'lump' ? 'installment' : how.value].map((n) => ({
      id: String(n),
      label: t(how.value === 'split' ? 'spending.ed.times' : 'spending.ed.months', { n }),
    })),
    { id: 'c', label: t('spending.ed.custom') },
  ])
  const countLabel = computed(() =>
    t(
      how.value === 'split'
        ? 'spending.ed.countSplit'
        : isBuf.value
          ? 'spending.ed.countBuffer'
          : 'spending.ed.countInst',
    ),
  )
  const countN = computed(() =>
    how.value === 'lump'
      ? 1
      : countSel.value === 'c'
        ? typeof countCustom.value === 'number'
          ? countCustom.value
          : NaN
        : Number(countSel.value),
  )
  // a buffer use refills over 1..60 months (spec 013 S-8, the server's rule); installments and splits have 2..60 rounds
  const countMin = computed(() => (isBuf.value ? 1 : multi.value ? 2 : 1))
  const countOk = computed(
    () => Number.isInteger(countN.value) && countN.value >= countMin.value && countN.value <= 60,
  )
  const feeN = computed(() => (feeOn.value && typeof fee.value === 'number' ? fee.value : 0))
  const feeEff = computed(() => feeOf(how.value, payBy.value, feeN.value))
  const customRound = computed(() => how.value === 'split' && interval.value === 'custom')

  watch(how, (h) => {
    countSel.value = h === 'split' ? '3' : '6'
    countCustom.value = null
    if (h === 'installment' || h === 'buffer') payBy.value = 'card'
    if (h !== 'installment') {
      feeOn.value = false
      fee.value = null
    }
    // an installment or split made a lump sum: it is paid when every round that still counted was paid, else left (A-39); the control can change it
    if (h === 'lump' && I && I.how !== 'lump') {
      lumpState.value = doReplan(I.rounds, [], 'lump').lumpDefault
    }
  })

  const amountN = computed(() => (typeof amount.value === 'number' ? amount.value : NaN))

  return {
    today,
    I,
    storedFirst,
    storedCustom,
    edit,
    error,
    busy,
    close,
    saveDraft,
    remove,
    isNew,
    title,
    name,
    note,
    amount,
    currency,
    bought,
    catId,
    catOther,
    catTouched,
    cat,
    catChips,
    how,
    payBy,
    countSel,
    countCustom,
    feeOn,
    fee,
    interval,
    customDates,
    cardId,
    lumpState,
    step,
    askDel,
    askRe,
    steps,
    currencyOpts,
    curModel,
    howOpts,
    stateOpts,
    feeOpts,
    feeSel,
    intervalOpts,
    multi,
    isBuf,
    countOpts,
    countLabel,
    countN,
    countMin,
    countOk,
    feeN,
    feeEff,
    customRound,
    amountN,
  }
}
export type SpendFields = ReturnType<typeof useSpendFields>
