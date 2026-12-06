<script setup lang="ts">
import {
  addYm,
  billingDayOf,
  bufferGauge,
  cardBillDate,
  monthDay,
  needsHolidays,
  num,
  payDayFrom,
  planRounds,
  replan as doReplan,
  shiftOf,
  spendingKrw,
  ymd,
} from '@allot/core/calc'
import type {
  Card,
  Currency,
  PayBy,
  Spending,
  SpendingRound,
  SpendHow,
  SpendInterval,
} from '@allot/core/data/types'
// 지출 추가·수정 (spec 011 S-2, S-3, S-4, S-6, S-8; spec 022 R-4, R-5: the kit's large dialog, the same three steps and
// fields as before) — 무엇을 샀나요, 내는 방식, 회차 확인 — for a one-off spending of the 일반 tab (a lump sum) and of the
// 할부 tab (card installment, split, buffer use). The rounds are worked out by `planRounds` (calc.ts) and shown on the
// last step before they are saved; the saved spending carries them in its body. Edit mode opens with the stored values.
// While the inputs that decide the rounds (amount, currency, how, count, fee, interval, dates, card) are as they were,
// the stored rounds are saved untouched (edited flags and all); once one is changed the rounds are worked out again and
// the editor says so first (A-22). Delete asks first. Spec 013: a card payment may name its card (S-13), and 버퍼 사용
// (S-8) pays the card bill from the buffer of the card's paying account and refills it on pay days over the chosen months.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { currencyCodes, rateFor, rateNum } from '../../lib/currency'
import { fmtMoney } from '../../lib/display'
import { offDays } from '../../lib/holidays-lazy'
import { roundYmOf } from '../../lib/month'
import { foreignDateHint, localToday } from '../../lib/now'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import Chips from '../ui/Chips.vue'
import DangerBox from '../ui/DangerBox.vue'
import DateField from '../ui/DateField.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import RatioBar from '../ui/RatioBar.vue'
import ReadValue from '../ui/ReadValue.vue'
import ResultBox from '../ui/ResultBox.vue'
import Seg from '../ui/Seg.vue'
import SumLine from '../ui/SumLine.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'
import { mark } from '../ui/tone'
import CurrencyPick from './CurrencyPick.vue'

const props = defineProps<{
  initial: Spending | null
  /** which tab asked for a new one: decides how it starts (일시불 or 카드 할부) */ start?:
    | 'general'
    | 'inst'
}>()
const emit = defineEmits<{ close: [] }>()

const DATE = /^\d{4}-\d{2}-\d{2}$/
const today = ymd(localToday())
const I = props.initial
// the stored words of the default categories (the data keeps what was typed; a chip matches the word of either language)
const CATS = [
  ['living', '생활'],
  ['appliance', '가전'],
  ['travel', '여행'],
  ['event', '경조사'],
  ['medical', '의료'],
  ['insurance', '보험'],
] as const
const catWord = (id: string) => t(`spending.ed.cat.${id}` as 'spending.ed.cat.living')
const catOf = (c: string) =>
  CATS.find(([id, ko]) => c === ko || c === catWord(id))?.[0] ??
  (c === '기타' || c === catWord('other') ? 'other' : '')
const COUNTS: Record<'installment' | 'split' | 'buffer', number[]> = {
  installment: [3, 6, 12],
  split: [2, 3, 4],
  buffer: [3, 6, 12],
}
const storedFirst = I?.rounds.find((r) => r.no === 1)?.date ?? ''
const storedCustom =
  I?.interval === 'custom'
    ? [...I.rounds]
        .filter((r) => r.no <= I.count)
        .sort((a, b) => a.no - b.no)
        .map((r) => r.date)
    : []
const feeOf = (how: SpendHow, payBy: PayBy, fee: number) =>
  how === 'installment' && payBy === 'card' ? fee : 0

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
  if (!v) emit('close')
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
const payOpts = computed(() =>
  (how.value === 'installment' ? (['card'] as const) : (['card', 'salary', 'subs'] as const)).map(
    (v) =>
      [
        v as PayBy,
        v === 'card'
          ? t('spending.ed.payCard', { day: billingDay.value })
          : t(`spending.ed.pay.${v}` as 'spending.ed.pay.salary'),
      ] as const,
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

// ---------- the card (S-13) and the buffer (S-8) ----------
/** The optional card select is shown for a lump sum or an installment by card; a buffer use has its own, required one. */
const cardShown = computed(
  () => payBy.value === 'card' && (how.value === 'lump' || how.value === 'installment'),
)
const card = computed(() =>
  payBy.value === 'card' && cardId.value
    ? (store.cards.find((c) => c.id === cardId.value) ?? null)
    : null,
)
const billingDay = computed(() => billingDayOf(card.value, store.settings))
const cardName = (c: Card) => c.name + (c.last4 ? ` ${c.last4}` : '')
const cardOpts = computed(() => {
  const opts: (readonly [string, string])[] = [
    ['', t('spending.ed.cardNone')],
    ...store.cards.map(
      (c) =>
        [
          c.id,
          t('spending.ed.cardOpt', { name: cardName(c), day: billingDayOf(c, store.settings) }),
        ] as const,
    ),
  ]
  // a stored card that is gone from the list stays the value (shown by its id) until another is picked
  if (cardId.value && !opts.some((o) => o[0] === cardId.value))
    opts.push([cardId.value, cardId.value])
  return opts
})
/** A buffer use needs a card with a paying account; each option names the account and its buffer. */
const bufCards = computed(() =>
  store.cards.flatMap((c) => {
    const acc = c.accountId ? store.accounts.find((a) => a.id === c.accountId) : undefined
    return acc ? [{ card: c, acc }] : []
  }),
)
const bufOpts = computed(() => {
  const opts: (readonly [string, string])[] = [
    ['', t('spending.ed.bufPick')],
    ...bufCards.value.map(
      ({ card: c, acc }) =>
        [
          c.id,
          t('spending.ed.bufOpt', {
            card: cardName(c),
            account: acc.name,
            buffer: fmtMoney(acc.buffer ?? 0),
          }),
        ] as const,
    ),
  ]
  // a chosen card that has no paying account (any more) is shown by its name, not offered
  const cur = store.cards.find((c) => c.id === cardId.value)
  if (cur && !opts.some((o) => o[0] === cur.id))
    opts.push([cur.id, t('spending.ed.bufOptNone', { card: cardName(cur) })])
  return opts
})
const bufOff = computed(() => {
  const ok = new Set(bufCards.value.map((x) => x.card.id))
  return bufOpts.value.map((o) => o[0]).filter((k) => k === '' || !ok.has(k))
})
const bufAcc = computed(() =>
  isBuf.value ? (bufCards.value.find((x) => x.card.id === cardId.value)?.acc ?? null) : null,
)
// a payment that is not by card has no card (the server's rule): it goes when the user moves off the card
watch(payBy, (p) => {
  if (p !== 'card') cardId.value = ''
})

// ---------- the principal, the dates, the plan ----------
/** Today's rate and buffer of the picked foreign currency: the settings' for USD (as before), the list's for another code. */
const fxDefault = computed(
  () =>
    rateFor(currency.value, store.settings, store.currencies) ?? {
      rate: store.settings.fxRate,
      buffer: store.settings.fxBuffer,
    },
)
const foreign = computed(() => currency.value !== 'KRW')
const rate = computed(() =>
  foreign.value
    ? I?.currency === currency.value && I.fxRate
      ? I.fxRate
      : fxDefault.value.rate
    : null,
)
const amountN = computed(() => (typeof amount.value === 'number' ? amount.value : NaN))
// the buffer is fixed with the rate when the spending is saved: an edit that keeps the rounds keeps the stored one, a new plan takes today's
const buffer = computed(() =>
  foreign.value
    ? I?.currency === currency.value && I.fxBuffer !== null && !replan.value
      ? I.fxBuffer
      : fxDefault.value.buffer
    : null,
)
const principal = computed(() =>
  Number.isFinite(amountN.value)
    ? spendingKrw(amountN.value, currency.value, {
        fxRate: rate.value ?? fxDefault.value.rate,
        fxBuffer: buffer.value ?? fxDefault.value.buffer,
      })
    : 0,
)
// Holidays for every month a billing date is worked out in (review 8).
const off = computed<ReadonlySet<string>>(() => {
  if (!needsHolidays(store.settings, store.schedules) || !DATE.test(bought.value)) return new Set()
  const n = countOk.value ? countN.value : 1
  const yms = [
    bought.value.slice(0, 7),
    ...(firstManual.value && DATE.test(firstVal.value) ? [firstVal.value.slice(0, 7)] : []),
    ...(refillManual.value && DATE.test(refillVal.value) ? [refillVal.value.slice(0, 7)] : []),
  ].sort()
  // a card with a usage period bills up to two months after the purchase (spec 018 S-2): one month more than before
  return (
    offDays(
      store.holidaySets,
      `${addYm(yms[0]!, -1)}-01`,
      `${addYm(yms[yms.length - 1]!, n + 4)}-01`,
    ) ?? new Set()
  )
})
// a card's billing dates are a run of dates, one in each calendar month: they do not follow the month basis (spec 018 S-3)
const cardDay = (ym: string) =>
  monthDay(ym, billingDay.value, shiftOf(store.settings, 'billing'), off.value).date
/** The card bill of the purchase: the first billing date after the card's usage period ends (spec 018 S-2). */
const billDate = computed(() =>
  DATE.test(bought.value) ? cardBillDate(bought.value, card.value, store.settings, off.value) : '',
)
/** The date the first round gets when the user does not set one: a card is billed on its bill date, the others pay on the day. */
const defaultFirst = computed(() =>
  !DATE.test(bought.value)
    ? ''
    : how.value !== 'split' && payBy.value === 'card'
      ? billDate.value
      : bought.value,
)
const firstVal = ref(storedFirst)
const firstManual = ref(!!I) // an edit starts from the stored first date; changing what it follows from takes the default again
const first = computed({
  get: () => (firstManual.value ? firstVal.value : defaultFirst.value),
  set: (v: string) => {
    firstVal.value = v
    firstManual.value = true
  },
})
watch([bought, how, () => payBy.value === 'card', cardId], () => {
  firstManual.value = false
})
/** A buffer use: the card bill's date, and the refill start (default: the first pay day on or after the bill, S-8). */
const defaultRefill = computed(() =>
  billDate.value ? payDayFrom(billDate.value, store.settings, off.value) : '',
)
const refillVal = ref(I?.refillFrom ?? '')
const refillManual = ref(!!I?.refillFrom)
const refill = computed({
  get: () => (refillManual.value ? refillVal.value : defaultRefill.value),
  set: (v: string) => {
    refillVal.value = v
    refillManual.value = true
  },
})
watch([bought, how, cardId], () => {
  refillManual.value = false
})
const firstLabel = computed(() =>
  t(
    how.value === 'installment'
      ? 'spending.ed.firstInst'
      : how.value === 'split'
        ? 'spending.ed.firstSplit'
        : payBy.value === 'card'
          ? 'spending.ed.firstLump'
          : 'spending.ed.firstPay',
  ),
)

function planOf(over: { interval?: SpendInterval } = {}): SpendingRound[] {
  if (!countOk.value || !DATE.test(bought.value)) return []
  const f = first.value
  const sp = how.value === 'split'
  try {
    if (isBuf.value) {
      if (!DATE.test(refill.value)) return []
      return planRounds(
        {
          bought: bought.value,
          how: 'buffer',
          payBy: 'card',
          count: countN.value,
          principal: principal.value,
          refillFrom: refill.value,
        },
        store.settings,
        off.value,
      )
    }
    let r = planRounds(
      {
        bought: bought.value,
        how: how.value,
        payBy: payBy.value,
        count: countN.value,
        principal: principal.value,
        fee: feeEff.value,
        interval: sp ? (over.interval ?? interval.value) : null,
        first: DATE.test(f) ? f : bought.value,
        dates: sp && (over.interval ?? interval.value) === 'custom' ? customDates.value : undefined,
        billingDay: card.value?.billingDay ?? null,
        usageFrom: card.value?.usageFrom ?? null,
      },
      store.settings,
      off.value,
    )
    // a first date the user set: the card goes on from it, month after month, on the billing day
    if (!sp && DATE.test(f) && r[0] && r[0].date !== f) {
      r = r.map((x, i) => ({ ...x, date: i === 0 ? f : cardDay(addYm(f.slice(0, 7), i)) }))
    }
    return r
  } catch {
    return []
  }
}
const planned = computed(() => planOf())

// ---------- did what decides the rounds change? ----------
const keyOf = (k: {
  amount: number
  currency: string
  how: string
  n: number
  fee: number
  interval: string | null
  first: string
  dates: string[] | null
  card: boolean | 'x'
  cardId: string
}) => JSON.stringify(k)
const initialKey = I
  ? keyOf({
      amount: I.amount,
      currency: I.currency,
      how: I.how,
      n: I.how === 'lump' ? 1 : I.count,
      fee: feeOf(I.how, I.payBy, I.fee),
      interval: I.interval,
      first: I.how === 'buffer' ? (I.refillFrom ?? storedFirst) : storedFirst,
      dates: I.interval === 'custom' ? storedCustom : null,
      card: I.how === 'split' ? 'x' : I.payBy === 'card',
      cardId: I.payBy === 'card' ? (I.cardId ?? '') : '',
    })
  : ''
const currentKey = computed(() =>
  keyOf({
    amount: amountN.value,
    currency: currency.value,
    how: how.value,
    n: countN.value,
    fee: feeEff.value,
    interval: how.value === 'split' ? interval.value : null,
    first: isBuf.value ? refill.value : first.value,
    dates: customRound.value ? customDates.value : null,
    card: how.value === 'split' ? 'x' : payBy.value === 'card',
    cardId: payBy.value === 'card' ? cardId.value : '',
  }),
)
const replan = computed(() => !I || currentKey.value !== initialKey)

// one date per round for "날짜 직접 정하기": kept while the count or the first date moves, new ones follow the month rhythm
watch(
  [customRound, countN, countOk, first],
  () => {
    if (!customRound.value || !countOk.value) return
    const n = countN.value
    if (customDates.value.length === n) return
    const base = planOf({ interval: 'monthly' }).map((r) => r.date)
    customDates.value = Array.from({ length: n }, (_, i) => customDates.value[i] || base[i] || '')
  },
  { immediate: true },
)
/** The rounds that will be saved when the inputs changed: `replan` (calc.ts) is the one rule, and step 3 lists exactly these. */
const outcome = computed(() => {
  if (!I || !replan.value) return null
  return doReplan(I.rounds, planned.value, how.value, lumpState.value)
})
/** The warning: the inputs changed and the stored rounds carry marks (paid, edited, merged). */
const losing = computed(() => {
  if (!I || !replan.value) return null
  const paid = I.rounds.filter((r) => r.state === 'paid').length
  const edited = I.rounds.filter((r) => r.edited && r.state !== 'merged').length
  const merged = I.rounds.filter((r) => r.state === 'merged').length
  return paid || edited || merged ? { paid, edited, merged } : null
})
const marks = computed(() => {
  const l = losing.value
  if (!l) return ''
  return [
    l.paid && t('spending.ed.markPaid', { n: l.paid }),
    l.edited && t('spending.ed.markEdited', { n: l.edited }),
    l.merged && t('spending.ed.markMerged', { n: l.merged }),
  ]
    .filter(Boolean)
    .join(' · ')
})

// ---------- step 3: what will be saved ----------
interface Row {
  no: number
  date: string
  amount: number
  state: 'left' | 'paid' | 'merged'
  edited: boolean
}
const rows = computed<Row[]>(() => {
  if (!replan.value && I) {
    // the stored rounds as they are; a lump sum's one round follows the state control
    return [...I.rounds]
      .sort((a, b) => a.no - b.no)
      .map((r) => ({
        no: r.no,
        date: r.date,
        amount: r.amount,
        edited: r.edited,
        state:
          r.state === 'merged'
            ? 'merged'
            : how.value === 'lump'
              ? lumpState.value === 'paid'
                ? 'paid'
                : 'left'
              : r.state,
      }))
  }
  const out = I
    ? outcome.value!.rounds
    : doReplan([], planned.value, how.value, lumpState.value).rounds
  return out.map((r) => ({
    no: r.no,
    date: r.date,
    amount: r.amount,
    edited: false,
    state: r.state,
  }))
})
const live = computed(() => rows.value.filter((r) => r.state !== 'merged'))
const total = computed(() => live.value.reduce((a, r) => a + r.amount, 0))
const md = (d: string) =>
  DATE.test(d) ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '—'
const planLine = computed(() => {
  const f = live.value[0]?.date ?? ''
  const n = replan.value ? countN.value : I?.how === 'lump' ? 1 : (I?.count ?? 1)
  if (how.value === 'lump')
    return t('spending.ed.planLump', { date: md(f), total: fmtMoney(total.value) })
  if (isBuf.value) return t('spending.ed.planBuffer', { date: md(f), n })
  if (how.value === 'split') return t('spending.ed.planSplit', { date: md(f), n })
  return (
    t('spending.ed.planInst', { date: md(f), n }) +
    (feeEff.value > 0
      ? t('spending.ed.planFee', { fee: fmtMoney(feeEff.value), total: fmtMoney(total.value) })
      : t('spending.ed.planFree'))
  )
})
const eachLine = computed(() =>
  isBuf.value
    ? t('spending.ed.eachBuffer', { amount: fmtMoney(live.value[0]?.amount ?? 0) })
    : multi.value
      ? t('spending.ed.each', { amount: fmtMoney(live.value[0]?.amount ?? 0) })
      : fmtMoney(total.value),
)
const remainder = computed(() => {
  const l = live.value
  return multi.value && l.length > 1 && !l.some((r) => r.edited)
    ? l[l.length - 1]!.amount - l[0]!.amount
    : 0
})
const planHint = computed(() => {
  if (!multi.value)
    return t(payBy.value === 'card' ? 'spending.ed.hintLumpCard' : 'spending.ed.hintLumpPay')
  return (
    (remainder.value > 0
      ? t('spending.ed.hintRemainder', { amount: fmtMoney(remainder.value) })
      : '') + t('spending.ed.hintMulti')
  )
})
const whereLine = computed(() => {
  if (how.value === 'lump' && lumpState.value === 'cancelled') return t('spending.inst.reflectNone')
  if (isBuf.value) return t('spending.ed.whereBuffer', { date: md(billDate.value) })
  // the month that counts the first round (spec 018 S-5): a card bill with the pay before it, any other round by its date
  const f = live.value[0]?.date
  const m =
    f && DATE.test(f)
      ? Number(roundYmOf({ how: how.value, payBy: payBy.value }, { date: f }).slice(5, 7))
      : 0
  if (how.value === 'installment' && payBy.value === 'card') return t('spending.ed.whereMultiCard')
  const k =
    `spending.ed.${multi.value ? 'whereMulti' : 'whereLump'}${payBy.value === 'subs' ? 'Subs' : 'Rem'}` as 'spending.ed.whereLumpRem'
  return t(k, { month: m })
})
const summary = computed(() => ({
  name: name.value.trim() || '—',
  date: md(bought.value),
  amt:
    (foreign.value
      ? `${currency.value} ${typeof amount.value === 'number' ? amount.value.toFixed(2) : '—'} · `
      : '') + fmtMoney(principal.value),
}))
/** The buffer gauge (S-8): the account's buffer, what other buffer uses have not refilled yet, and this spending on top. */
const gauge = computed(() => {
  const acc = bufAcc.value
  if (!acc) return null
  const g = bufferGauge(acc, store, today, I?.id)
  const use = g.used + principal.value
  const left = g.left - principal.value
  const l = live.value
  const lastD = l[l.length - 1]?.date ?? ''
  return {
    buffer: g.buffer,
    use,
    left,
    short: left < 0 ? -left : 0,
    until: DATE.test(lastD) ? `${lastD.slice(0, 4)}. ${lastD.slice(5, 7)}` : '—',
    each: l[0]?.amount ?? 0,
  }
})
const gaugeParts = computed(() => {
  const g = gauge.value
  if (!g) return []
  return [
    {
      label: t('spending.d22.gaugeUsed'),
      value: Math.min(Math.max(g.use, 0), Math.max(g.buffer, g.use)),
      color: g.short ? mark('warn') : mark('spend'),
    },
    { label: t('spending.ed.gaugeLeft'), value: Math.max(g.left, 0), color: 'bg-neutral' },
  ]
})
const usdLine = computed(() => {
  const r = rate.value ?? fxDefault.value.rate
  return t('spending.ed.fxValue', {
    rate: currency.value === 'USD' ? num(r) : rateNum(r),
    buffer: buffer.value ?? fxDefault.value.buffer,
  })
})

// ---------- checks, one per step ----------
function problem(s: number): string | null {
  if (s === 1) {
    if (!name.value.trim()) return t('spending.ed.needName')
    if (typeof amount.value !== 'number' || !(amount.value >= 0)) return t('spending.ed.needAmount')
    if (currency.value === 'KRW' && !Number.isInteger(amount.value))
      return t('spending.ed.needWhole')
    if (!DATE.test(bought.value)) return t('spending.ed.needBought')
    return null
  }
  if (isBuf.value && !bufCards.value.some((x) => x.card.id === cardId.value))
    return t('spending.ed.needCard')
  if (multi.value && !countOk.value)
    return t(isBuf.value ? 'spending.ed.needCountBuffer' : 'spending.ed.needCount')
  if (
    feeOn.value &&
    how.value === 'installment' &&
    (typeof fee.value !== 'number' || !Number.isInteger(fee.value) || fee.value < 0)
  )
    return t('spending.ed.needFee')
  if (customRound.value) {
    const i = customDates.value.findIndex((d) => !DATE.test(d))
    if (i >= 0 || customDates.value.length !== countN.value)
      return t('spending.ed.needRoundDate', { no: (i < 0 ? 0 : i) + 1 })
  } else if (isBuf.value) {
    if (!DATE.test(refill.value)) return t('spending.ed.needRefill')
  } else if (!DATE.test(first.value)) return t('spending.ed.needFirst')
  return null
}
function next() {
  const p = problem(step.value)
  error.value = p ?? ''
  if (!p) step.value++
}
/** Fill the draft from the form just before it is saved (useEditor's validate), or say what is wrong and show that step. */
function validate(x: Spending): string | null {
  for (const s of [1, 2]) {
    const p = problem(s)
    if (p) {
      step.value = s
      return p
    }
  }
  if (!planned.value.length)
    return t(isBuf.value ? 'spending.ed.needCountBuffer' : 'spending.ed.needCount')
  x.name = name.value.trim()
  x.note = note.value
  x.category =
    I && !catTouched.value
      ? I.category
      : catId.value === 'other'
        ? catOther.value.trim() || catWord('other')
        : catWord(catId.value)
  x.bought = bought.value
  x.amount = amount.value as number
  x.currency = currency.value
  x.fxRate = rate.value
  x.fxBuffer = buffer.value
  x.how = how.value
  x.payBy = payBy.value
  x.count = how.value === 'lump' ? 1 : countN.value
  x.fee = feeEff.value
  x.cancelled =
    how.value === 'lump' ? lumpState.value === 'cancelled' : !!I && I.how !== 'lump' && I.cancelled
  x.interval = how.value === 'split' ? interval.value : null
  // the card and the refill start are sent back as they are unless changed (spec 013 S-8, S-13)
  x.cardId = payBy.value === 'card' && cardId.value ? cardId.value : null
  x.refillFrom = isBuf.value ? refill.value : null
  if (!replan.value && I) {
    x.rounds = I.rounds.map((r) => ({ ...r }))
    if (how.value === 'lump') {
      const r = x.rounds.find((q) => q.state !== 'merged')
      if (r) r.state = lumpState.value === 'paid' ? 'paid' : 'left'
    }
  } else {
    x.rounds = I
      ? outcome.value!.rounds
      : doReplan([], planned.value, how.value, lumpState.value).rounds
  }
  return null
}
function onSave() {
  if (!askRe.value && losing.value) {
    askRe.value = true
    return
  }
  void saveDraft()
}
function confirmReplan() {
  askRe.value = false
  void saveDraft()
}
async function confirmDelete() {
  askDel.value = false
  await remove()
}
const setDate = (i: number, v: string) => {
  customDates.value[i] = v
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :width="680"
    :steps="steps"
    :step="step"
    @close="close"
  >
    <!-- 1/3 무엇을 샀나요 -->
    <template v-if="step === 1">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('spending.ed.name')"
        req
        ><TextInput
          :id="id"
          v-model="name"
          autocomplete="off"
          :placeholder="t('spending.ed.namePh')"
          data-testid="sp-name"
      /></Field>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <label
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          for="sp-amount"
          >{{ t('spending.ed.amount') }} <span class="text-warn-ink">*</span></label
        >
        <div class="flex flex-nowrap! flex-wrap items-center gap-2.5">
          <CurrencyPick
            class="flex! w-full!"
            v-model="curModel"
            :options="currencyOpts"
            :label="t('spending.ed.currency')"
          />
          <div class="min-w-0 flex-1">
            <MoneyInput
              id="sp-amount"
              v-model="amount"
              :decimal="foreign"
              prefix=""
              data-testid="sp-amount"
            />
          </div>
        </div>
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-bought-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.bought') }}
          <HelpButton
            :data-testid="foreign ? 'foreign-date' : undefined"
            :text="
              foreign
                ? `${t('spending.ed.boughtTip')} ${foreignDateHint()}`
                : t('spending.ed.boughtTip')
            "
        /></span>
        <DateField
          id="sp-bought"
          v-model="bought"
          labelledby="sp-bought-l"
          :today="today"
        />
      </div>
      <div
        v-if="foreign"
        class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]"
      >
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('spending.ed.fx') }}
            <HelpButton :text="t('spending.ed.fxTip', { buffer: fxDefault.buffer })"
          /></span>
          <ReadValue data-testid="sp-fx">{{ usdLine }}</ReadValue>
        </div>
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('spending.ed.krw') }}</span
          >
          <ReadValue
            class="tabular-nums"
            data-testid="sp-krw"
            >{{ fmtMoney(principal) }}</ReadValue
          >
        </div>
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-cat-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.category') }}</span
        >
        <Chips
          v-model="cat"
          :items="catChips"
          labelledby="sp-cat-l"
        />
        <TextInput
          v-if="catId === 'other'"
          v-model="catOther"
          :maxlength="40"
          :placeholder="t('spending.ed.catOtherPh')"
          :aria-label="t('spending.ed.catOtherLabel')"
          @input="catTouched = true"
        />
      </div>
    </template>

    <!-- 2/3 내는 방식 -->
    <template v-else-if="step === 2">
      <SumLine
        :name="summary.name"
        :sub="summary.date"
        :value="summary.amt"
      />
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-how-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.how') }} <HelpButton :text="t('spending.ed.howTip')"
        /></span>
        <Seg
          class="flex! w-full!"
          v-model="how"
          :items="howOpts"
          labelledby="sp-how-l"
        />
      </div>
      <div
        data-testid="field"
        v-if="isBuf"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-bcard-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.bufCard') }} <span class="text-warn-ink">*</span> <HelpButton
            :text="t('spending.ed.bufCardTip')"
        /></span>
        <Dropdown
          v-if="bufCards.length"
          id="sp-bcard"
          v-model="cardId"
          :options="bufOpts"
          :off="bufOff"
          :title="t('spending.ed.bufCard')"
          full
          labelledby="sp-bcard-l"
        />
        <Note
          v-else
          data-testid="sp-nocard"
          >{{ t('spending.ed.bufNoCard') }}
          <OpenLink
            to="/flow?tab=accounts"
            :name="t('spending.ed.bufToCards')"
        /></Note>
      </div>
      <div
        data-testid="field"
        v-if="multi"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-n-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ countLabel }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="countSel"
          :items="countOpts"
          labelledby="sp-n-l"
        />
      </div>
      <Field
        class="gap-2!"
        v-if="multi && countSel === 'c'"
        v-slot="{ id }"
        :label="t('spending.ed.countCustom', { label: countLabel })"
        :hint="t(isBuf ? 'spending.ed.countRangeBuffer' : 'spending.ed.countRange')"
      >
        <MoneyInput
          :id="id"
          v-model="countCustom"
          prefix=""
        />
      </Field>
      <div
        data-testid="field"
        v-if="how === 'installment'"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-fee-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.interest') }} <HelpButton :text="t('spending.ed.interestTip')"
        /></span>
        <Seg
          class="flex! w-full!"
          v-model="feeSel"
          :items="feeOpts"
          labelledby="sp-fee-l"
        />
      </div>
      <Field
        class="gap-2!"
        v-if="how === 'installment' && feeOn"
        v-slot="{ id }"
        :label="t('spending.ed.fee')"
        ><MoneyInput
          :id="id"
          v-model="fee"
          prefix=""
      /></Field>
      <Field
        class="gap-2!"
        v-if="how === 'split'"
        v-slot="{ id, lid }"
        :label="t('spending.ed.intervalLabel')"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="interval"
          :options="intervalOpts"
          :title="t('spending.ed.intervalLabel')"
          full
          :labelledby="lid"
        />
      </Field>
      <div
        data-testid="field"
        v-if="!isBuf"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-pay-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.payBy') }} <HelpButton :text="t('spending.ed.payByTip')"
        /></span>
        <Dropdown
          id="sp-pay"
          v-model="payBy"
          :options="payOpts"
          :title="t('spending.ed.payBy')"
          full
          labelledby="sp-pay-l"
        />
      </div>
      <div
        data-testid="field"
        v-if="cardShown"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-card-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.card') }}
          <span class="font-medium text-ink-3">{{ t('common.optional') }}</span> <HelpButton
            :text="t('spending.ed.cardTip')"
        /></span>
        <Dropdown
          id="sp-card"
          v-model="cardId"
          :options="cardOpts"
          :title="t('spending.ed.card')"
          full
          labelledby="sp-card-l"
        />
      </div>
      <template v-if="isBuf">
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            id="sp-refill-l"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('spending.ed.refillFrom') }}
            <HelpButton :text="t('spending.ed.refillTip', { date: md(billDate) })"
          /></span>
          <DateField
            id="sp-refill"
            v-model="refill"
            labelledby="sp-refill-l"
            :today="today"
          />
        </div>
        <div
          v-if="gauge"
          class="fld flex min-w-0 flex-col gap-2"
          data-testid="sp-gauge"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{
              t('spending.ed.gaugeUse', {
                buffer: fmtMoney(gauge.buffer),
                use: fmtMoney(gauge.use),
              })
            }}</span
          >
          <RatioBar
            :parts="gaugeParts"
            :label="
              t('spending.ed.gaugeUse', {
                buffer: fmtMoney(gauge.buffer),
                use: fmtMoney(gauge.use),
              })
            "
          />
          <Note
            v-if="gauge.short"
            warn
            role="status"
            data-testid="sp-short"
            >{{ t('spending.ed.gaugeShort', { amount: fmtMoney(gauge.short) }) }}</Note
          >
          <span
            v-else
            class="m-0 text-13 leading-[1.45] text-ink-3"
            >{{ t('spending.ed.gaugeLeft') }}
            <b class="tabular-nums">{{ fmtMoney(gauge.left) }}</b> ·
            {{
              t('spending.ed.gaugeBack', {
                until: gauge.until,
                each: fmtMoney(gauge.each),
                buffer: fmtMoney(gauge.buffer),
              })
            }}</span
          >
        </div>
      </template>
      <template v-else-if="customRound">
        <div
          data-testid="field"
          v-for="(d, i) in customDates"
          :key="i"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            :id="`sp-d${i}-l`"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('spending.ed.roundDate', { no: i + 1 }) }}</span
          >
          <DateField
            :id="`sp-d${i}`"
            :model-value="d"
            :labelledby="`sp-d${i}-l`"
            :today="today"
            @update:model-value="(v: string) => setDate(i, v)"
          />
        </div>
      </template>
      <div
        data-testid="field"
        v-else
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-first-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ firstLabel }}</span
        >
        <DateField
          id="sp-first"
          v-model="first"
          labelledby="sp-first-l"
          :today="today"
        />
      </div>
    </template>

    <!-- 3/3 회차 확인 -->
    <template v-else>
      <SumLine
        :name="summary.name"
        :sub="summary.date"
        :value="summary.amt"
      />
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.ed.rounds') }} <HelpButton :text="planHint"
        /></span>
        <div
          class="card overflow-hidden rounded-card border border-line bg-card"
          data-testid="sp-plan"
        >
          <div
            class="flex flex-wrap items-center justify-between gap-2.5 border-b border-b-line bg-soft px-3.5 py-2.5 text-13"
          >
            <span>{{ planLine }}</span><b class="tabular-nums">{{ eachLine }}</b>
          </div>
          <div class="relative max-h-60 overflow-auto! overflow-x-auto">
            <table
              class="tbl w-full border-collapse text-14"
              :aria-label="t('spending.ed.rounds')"
            >
              <tbody>
                <tr
                  :class="r.state === 'merged' ? 'text-ink-3' : undefined"
                  v-for="r in rows"
                  :key="r.no"
                >
                  <td
                    class="w-10 border-b border-b-pale px-4 py-3 align-middle tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    {{ r.no }}
                  </td>
                  <td
                    class="border-b border-b-pale px-4 py-3 align-middle tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    {{ r.date }}
                  </td>
                  <td
                    class="r border-b border-b-pale px-4 py-3 text-right align-middle font-semibold tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    {{ fmtMoney(r.amount) }}
                  </td>
                  <td
                    class="r border-b border-b-pale px-4 py-3 text-right align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
                      t(`spending.ed.tag.${r.state}` as 'spending.ed.tag.paid')
                    }}</span
                    ><span
                      v-if="r.edited"
                      class="m-0 ml-1.5! text-13 leading-[1.45] text-ink-3 text-warn-ink!"
                      >{{ t('spending.ed.tag.edited') }}</span
                    >
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <span
          v-if="remainder > 0"
          class="m-0 text-13 leading-[1.45] text-ink-3"
          >{{ t('spending.ed.hintRemainder', { amount: fmtMoney(remainder) }) }}</span
        >
      </div>
      <ResultBox
        :label="t('spending.ed.where')"
        :value="whereLine"
      />
      <div
        data-testid="field"
        v-if="how === 'lump'"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sp-st-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('spending.inst.round.state') }} <HelpButton :text="t('spending.ed.stateTip')"
        /></span>
        <Seg
          class="flex! w-full!"
          v-model="lumpState"
          :items="stateOpts"
          labelledby="sp-st-l"
        />
      </div>
      <Note
        v-if="losing"
        warn
        data-testid="sp-replan"
        ><b>{{ t('spending.ed.replanLabel') }}</b> ·
        {{ t('spending.ed.replanText', { marks }) }}</Note
      >
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('spending.ed.note')"
        opt
        ><TextArea
          :id="id"
          v-model="note"
          :placeholder="t('spending.ed.notePh')"
          data-testid="sp-note"
      /></Field>
      <DangerBox
        v-if="!isNew"
        :title="t('spending.ed.deleteSpend')"
        :text="t('spending.ed.deleteSpendText')"
      >
        <Button
          sm
          kind="bad"
          icon="trash"
          @click="askDel = true"
          >{{ t('common.delete') }}</Button
        >
      </DangerBox>
    </template>

    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step--"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{
        step === 3 ? t('spending.ed.foot') : t('common.stepOf', { n: step, total: 3 })
      }}</span>
      <Button
        sm
        kind="ghost"
        @click="close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 3"
        sm
        kind="pri"
        icon-end="chev-r"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="busy"
        data-testid="sp-save"
        @click="onSave"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit"
    :title="t('spending.ed.deleteTitle', { name: I?.name ?? '' })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('spending.ed.deleteBody') }}</Note>
    <span class="text-13 text-ink-3">{{ t('spending.ed.deleteHint') }}</span>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askRe && edit"
    :title="t('spending.ed.replanTitle')"
    :width="480"
    @close="askRe = false"
  >
    <Note warn>{{ t('spending.ed.replanText', { marks }) }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askRe = false"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="confirmReplan"
        >{{ t('spending.ed.replanConfirm') }}</Button
      >
    </template>
  </Dialog>
</template>
