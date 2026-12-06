<script setup lang="ts">
import { chargeKrw, monthlyKrw, num, planAt, ymd, ymLabel } from '@allot/core/calc'
import type {
  Category,
  Currency,
  Cycle,
  PayPath,
  PlanChange,
  SubStatus,
  Subscription,
} from '@allot/core/data/types'
// 구독 추가·수정 (spec 010 S-7; spec 022 R-5: the kit's large dialog, the same two steps and fields), 기본 정보 and 결제.
// Edit mode ends step 2 with 해지로 바꾸기 and 구독 삭제 (asks first). Every change goes through the API (useEditor). The
// amount takes everything a number field took (S-10). Step 1 also asks how it is paid (spec 018 S-8): 없음, a card or an
// account — apart from the payment path of step 2. A plan change in force at the page's month is named, with a button
// to edit it (`editChange`).
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { currencyCodes, fxAmount, rateFor, rateNum } from '../../lib/currency'
import { wonText } from '../../lib/format'
import { CATEGORY_IDS, catLabel, cycleLabel, pathLabel, statusLabel } from '../../lib/labels'
import { monthBasis, ymOfDay } from '../../lib/month'
import { foreignDateHint, localToday } from '../../lib/now'
import { pricedSettings, store } from '../../lib/store'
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
import ResultBox from '../ui/ResultBox.vue'
import Seg from '../ui/Seg.vue'
import Switch from '../ui/Switch.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'
import CurrencyPick from './CurrencyPick.vue'

const props = defineProps<{
  initial: Subscription | null
  /** the page's month, for the "전환 적용 중" note */ ym: string
}>()
const emit = defineEmits<{ close: []; editChange: [c: PlanChange] }>()

const today = ymd(localToday())
const PATH_IDS = ['direct', 'google', 'apple', 'telecom'] as const
const STATUS_IDS = ['active', 'company', 'cancelled'] as const
/** The category chips: the six of the list and 기타 (`other`, spec 013 S-18), a category like the others. */
const CATS: Category[] = [...new Set<Category>([...CATEGORY_IDS, 'other'])]

/** the step shown, 1-based (the kit's Dialog) */
const step = ref(1)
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
open(props.initial ?? undefined)
if (edit.value) edit.value.note ??= ''
// The title keeps the name the editor was opened with, not what is being typed.
const title = props.initial
  ? t('subscriptions.editTitle', { name: props.initial.name })
  : t('subscriptions.addTitle')
watch(edit, (v) => {
  if (!v) emit('close')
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
  currencyCodes(store.currencies, props.initial?.currency).map((id) => ({ id, label: id })),
)
const isNew = !props.initial

// ---------- how it is paid (spec 018 S-8) ----------
// 없음 / 카드 / 계좌, then one of the user's cards or accounts. A saved card or account that is gone from the lists stays
// selected. Picking 카드 or 계좌 with nothing to pick, or without picking, saves 없음.
type PayKind = 'none' | 'card' | 'account'
const payKind = ref<PayKind>(
  edit.value?.cardId ? 'card' : edit.value?.accountId ? 'account' : 'none',
)
const payCard = ref(edit.value?.cardId ?? '')
const payAcc = ref(edit.value?.accountId ?? '')
const payKindOpts = computed(() =>
  (['none', 'card', 'account'] as const).map((id) => ({
    id: id as PayKind,
    label: t(`subscriptions.pay.${id}`),
  })),
)
const accName = (id: string | null | undefined) =>
  id ? (store.accounts.find((a) => a.id === id)?.name ?? null) : null
const keep = (opts: (readonly [string, string])[], cur: string) =>
  cur && !opts.some((o) => o[0] === cur) ? [...opts, [cur, cur] as const] : opts
const payCardOpts = computed(() =>
  keep(
    store.cards.map((c) => {
      const card = c.name + (c.last4 ? ` ${c.last4}` : '')
      const account = accName(c.accountId)
      return [
        c.id,
        account
          ? t('subscriptions.pay.cardOpt', { card, account })
          : t('subscriptions.pay.cardOptNone', { card }),
      ] as const
    }),
    payCard.value,
  ),
)
const payAccOpts = computed(() =>
  keep(
    store.accounts.map((a) => [a.id, a.name] as const),
    payAcc.value,
  ),
)
// moving to 카드 or 계좌 picks the first one, so the choice is never empty while there is something to choose
watch(payKind, (k) => {
  if (k === 'card' && !payCard.value) payCard.value = store.cards[0]?.id ?? ''
  if (k === 'account' && !payAcc.value) payAcc.value = store.accounts[0]?.id ?? ''
})
const payHint = computed(() => {
  if (payKind.value === 'account')
    return t(
      store.accounts.length ? 'subscriptions.pay.hintAccount' : 'subscriptions.pay.noAccounts',
    )
  if (payKind.value === 'none') return t('subscriptions.pay.hintNone')
  if (!store.cards.length && !payCard.value) return t('subscriptions.pay.noCards')
  const c = store.cards.find((x) => x.id === payCard.value)
  return t(
    c && !accName(c.accountId)
      ? 'subscriptions.pay.hintCardNoAccount'
      : 'subscriptions.pay.hintCard',
  )
})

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
  // one of the two, or neither: both keys are always sent, so the server never keeps an old one next to the new one
  s.cardId = payKind.value === 'card' && payCard.value ? payCard.value : null
  s.accountId = payKind.value === 'account' && payAcc.value ? payAcc.value : null
  void saveDraft()
}

// ---------- step 2 ----------
const PLAN_KEYS = ['plan', 'amount', 'currency', 'vat', 'cycle', 'status'] as const
const planLabel = (): Record<(typeof PLAN_KEYS)[number], string> => ({
  plan: t('subscriptions.plan'),
  amount: t('subscriptions.amount'),
  currency: t('subscriptions.currency'),
  vat: 'VAT',
  cycle: t('subscriptions.cycle'),
  status: t('subscriptions.status'),
})
function show(k: (typeof PLAN_KEYS)[number], p: Subscription) {
  if (k === 'amount')
    return p.currency !== 'KRW' ? fxAmount(p.currency, p.amount) : wonText(p.amount)
  if (k === 'cycle') return cycleLabel(p.cycle)
  if (k === 'status') return statusLabel(p.status)
  if (k === 'vat') return `${p.vat}%`
  return String(p[k] || '—')
}
/** Fields where a plan change already in effect at the page's month overrides the base value being edited. */
const overridden = computed(() => {
  const e = edit.value
  if (!e?.id) return null
  // a change is in effect from the month whose period holds its date (spec 018 S-3)
  const applied = store.planChanges.filter(
    (c) => c.subId === e.id && c.effective && ymOfDay(c.effective) <= props.ym,
  )
  if (!applied.length) return null
  const eff = planAt(e, store.planChanges, props.ym, monthBasis.value)
  const fields = PLAN_KEYS.filter((k) => eff[k] !== e[k]).map((k) => ({
    k,
    label: planLabel()[k],
    base: show(k, e),
    now: show(k, eff),
  }))
  return fields.length ? { fields, changes: applied } : null
})
const draft = computed(() => ({
  ...edit.value!,
  amount: Number(edit.value!.amount) || 0,
  vat: Number(edit.value!.vat) || 0,
}))
const monthly = computed(
  () =>
    wonText(monthlyKrw(draft.value, pricedSettings())) +
    (draft.value.cycle === 'yearly'
      ? ` ${t('subscriptions.yearOf', { amount: wonText(chargeKrw(draft.value, pricedSettings())) })}`
      : ''),
)
// the rate of the item's currency (USD: the settings' one, shown as before)
const fx = computed(() => {
  const r = rateFor(edit.value!.currency, store.settings, store.currencies)
  return r ? `₩${edit.value!.currency === 'USD' ? num(r.rate) : rateNum(r.rate)}` : '—'
})

function toCancelled() {
  edit.value!.status = 'cancelled'
}
async function confirmDelete() {
  askDel.value = false
  await remove()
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
    <template v-if="step === 1">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('subscriptions.serviceName')"
        req
        ><TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          :placeholder="t('subscriptions.namePh')"
          data-testid="sub-name"
      /></Field>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="e-cat-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('subscriptions.category') }}</span
        >
        <Chips
          v-model="edit.category"
          :items="catChips"
          labelledby="e-cat-l"
        />
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('subscriptions.colPlan')"
        :hint="t('subscriptions.planHint')"
        ><TextArea
          :id="id"
          v-model="edit.plan"
          :placeholder="t('subscriptions.planPh')"
      /></Field>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="e-st-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('subscriptions.status') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="edit.status"
          :items="statusOpts"
          labelledby="e-st-l"
        />
      </div>
      <div
        class="fld flex min-w-0 flex-col gap-2"
        data-testid="sub-pay"
      >
        <span
          data-testid="field-label"
          id="e-pay-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('subscriptions.pay.label') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="payKind"
          :items="payKindOpts"
          labelledby="e-pay-l"
        />
        <Dropdown
          v-if="payKind === 'card' && payCardOpts.length"
          id="e-pay-card"
          v-model="payCard"
          :options="payCardOpts"
          :title="t('subscriptions.pay.pickCard')"
          full
        />
        <Dropdown
          v-else-if="payKind === 'account' && payAccOpts.length"
          id="e-pay-acc"
          v-model="payAcc"
          :options="payAccOpts"
          :title="t('subscriptions.pay.pickAccount')"
          full
        />
        <span
          class="m-0 text-13 leading-[1.45] text-ink-3"
          data-testid="sub-pay-hint"
          >{{ payHint }}</span
        >
      </div>
    </template>

    <template v-else>
      <div
        :class="
          edit.currency !== 'KRW'
            ? 'grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]'
            : undefined
        "
      >
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <label
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            for="e-amount"
            >{{ t('subscriptions.amount') }} <span class="text-warn-ink">*</span></label
          >
          <div class="flex flex-nowrap! flex-wrap items-center gap-2.5">
            <CurrencyPick
              class="flex! w-full!"
              v-model="currency"
              :options="currencyOpts"
              :label="t('subscriptions.currency')"
            />
            <div class="min-w-0 flex-1">
              <MoneyInput
                id="e-amount"
                v-model="amount"
                decimal
                prefix=""
                data-testid="sub-amount"
              />
            </div>
          </div>
        </div>
        <div
          data-testid="field"
          v-if="edit.currency !== 'KRW'"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <label
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            for="e-vat"
            >VAT (%) <HelpButton :text="t('subscriptions.vatTip', { rate: fx })"
          /></label>
          <MoneyInput
            id="e-vat"
            v-model="vat"
            decimal
            prefix=""
          />
        </div>
      </div>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            id="e-cy-l"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('subscriptions.billingCycle') }}</span
          >
          <Seg
            class="flex! w-full!"
            v-model="edit.cycle"
            :items="cycleOpts"
            labelledby="e-cy-l"
          />
        </div>
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            id="e-next-l"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('subscriptions.nextDate') }} <span class="text-warn-ink">*</span
            ><HelpButton
              v-if="edit.currency !== 'KRW'"
              data-testid="foreign-date"
              :text="foreignDateHint()"
          /></span>
          <DateField
            id="e-next"
            v-model="edit.nextDate"
            labelledby="e-next-l"
            :today="today"
          />
        </div>
      </div>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            id="e-path-l"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('subscriptions.path') }} <HelpButton :text="t('subscriptions.pathTip')"
          /></span>
          <Dropdown
            id="e-path"
            v-model="edit.path"
            :options="pathOpts"
            :title="t('subscriptions.path')"
            full
            labelledby="e-path-l"
          />
        </div>
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('subscriptions.colReceipt') }} <HelpButton :text="t('subscriptions.receiptTip')"
          /></span>
          <span class="flex min-h-11 flex-wrap items-center gap-2.5"
            ><Switch
              v-model="edit.verified"
              :label="t('subscriptions.verifiedLabel')"
            /><span>{{ t('subscriptions.verifiedLabel') }}</span></span
          >
        </div>
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('subscriptions.note')"
        opt
        ><TextArea
          :id="id"
          v-model="note"
          :placeholder="t('subscriptions.notePh')"
      /></Field>

      <Note
        v-if="overridden"
        warn
        data-testid="override-note"
      >
        <b>{{ t('subscriptions.overrideLabel') }}</b> ·
        <i18n-t
          keypath="subscriptions.overrideIntro"
          tag="span"
          ><template #base><b>{{ t('subscriptions.base') }}</b></template
          ><template #ym>{{ ymLabel(props.ym) }}</template></i18n-t
        >
        <template
          v-for="(f, i) in overridden.fields"
          :key="f.k"
          >{{ i ? ', ' : ' '
          }}{{ t('subscriptions.overrideField', { label: f.label, base: f.base }) }}
          <b>{{ f.now }}</b></template
        >.
        {{ t('subscriptions.overrideOutro') }}
        <span class="mt-1.5 flex flex-wrap items-center gap-2.5"
          ><Button
            v-for="c in overridden.changes"
            :key="c.id"
            sm
            @click="emit('editChange', c)"
            >{{ t('subscriptions.editChangeOf', { date: c.effective ?? '' }) }}</Button
          ></span
        >
      </Note>

      <ResultBox
        :label="t('subscriptions.monthlyPreview')"
        :value="monthly"
      />

      <template v-if="!isNew">
        <DangerBox
          :title="t('subscriptions.toCancelTitle')"
          :text="t('subscriptions.toCancelText')"
        >
          <Button
            sm
            :disabled="edit.status === 'cancelled'"
            @click="toCancelled"
            >{{ statusLabel('cancelled') }}</Button
          >
        </DangerBox>
        <DangerBox
          :title="t('subscriptions.deleteSub')"
          :text="t('subscriptions.deleteSubText')"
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
        @click="step = 1"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{
        step === 2 ? t('subscriptions.saveHint') : t('common.stepOf', { n: step, total: 2 })
      }}</span>
      <Button
        sm
        kind="ghost"
        @click="close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 2"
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
        data-testid="sub-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit"
    :title="t('subscriptions.deleteTitle', { name: props.initial?.name ?? '' })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('subscriptions.deleteBody') }}</Note>
    <span class="text-13 text-ink-3">{{ t('subscriptions.deleteHint') }}</span>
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
</template>
