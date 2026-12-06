<script setup lang="ts">
import { addYm, monthlyKrw, monthMoney, num, planAt, ymd } from '@allot/core/calc'
import type { Plan, PlanChange, Subscription } from '@allot/core/data/types'
// 플랜 전환 예약·수정 (spec 010 S-7; spec 022 R-5: the kit's large dialog, the same two steps and fields), 대상 · 적용일
// and 새 플랜 · 금액. Every field of the change stays optional as it is (S-10): VAT, 상태 and "그대로" choices, and a
// cancelled subscription is still a target (re-subscribing is a plan change). 예약 취소 (edit mode) asks first.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { chargeLabel, currencyCodes } from '../../lib/currency'
import { fmtMoney } from '../../lib/display'
import { cycleLabel, statusLabel } from '../../lib/labels'
import { monthBasis, periodOfYm, thisYm, ymOfDay } from '../../lib/month'
import { localToday } from '../../lib/now'
import { pricedSettings, store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import DateField from '../ui/DateField.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import KvTiles from '../ui/KvTiles.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import Switch from '../ui/Switch.vue'
import TextArea from '../ui/TextArea.vue'
import CurrencyPick from './CurrencyPick.vue'

const props = defineProps<{ initial: PlanChange | null }>()
const emit = defineEmits<{ close: [] }>()

const DATE = /^\d{4}-\d{2}-\d{2}$/
const today = ymd(localToday())
// the default date: the first day of next month (of its period, spec 018 S-3)
const nextStart = () => periodOfYm(addYm(thisYm(), 1)).start
/** the step shown, 1-based (the kit's Dialog) */
const step = ref(1)
const blank = (): PlanChange => ({
  id: '',
  subId: store.subscriptions[0]?.id ?? '',
  effective: nextStart(),
  to: {},
  note: '',
})
function validate(c: PlanChange) {
  if (!c.subId) {
    step.value = 1
    return t('subscriptions.needSub')
  }
  if (!Object.keys(c.to).length) return t('subscriptions.needField')
  return null
}
const {
  item: edit,
  error,
  busy,
  open,
  close,
  save,
  remove,
} = useEditor('planChanges', blank, validate)
open(props.initial ?? undefined)
const title = props.initial
  ? t('subscriptions.editChangeTitle', {
      name: store.subscriptions.find((s) => s.id === props.initial!.subId)?.name ?? '',
    })
  : t('subscriptions.addChange')
watch(edit, (v) => {
  if (!v) emit('close')
})

const askDel = ref(false)
const isNew = !props.initial
const steps = computed(() => [t('subscriptions.stepTarget'), t('subscriptions.stepNewPlan')])
const KEEP = ''
const keepLabel = () => t('subscriptions.unchanged')
// 그대로, KRW, USD and every listed code (spec 013 S-23); the stored code stays an option
const currencyOpts = computed(() => [
  { id: KEEP, label: keepLabel() },
  ...currencyCodes(store.currencies, props.initial?.to.currency).map((id) => ({
    id: id as string,
    label: id,
  })),
])
const cycleOpts = computed(() => [
  { id: KEEP, label: keepLabel() },
  ...(['monthly', 'yearly'] as const).map((id) => ({ id: id as string, label: cycleLabel(id) })),
])
const statusOpts = computed(() => [
  { id: KEEP, label: keepLabel() },
  ...(['active', 'company', 'cancelled'] as const).map((id) => ({
    id: id as string,
    label: statusLabel(id),
  })),
])

// ---------- step 1 ----------
const subs = computed(() => store.subscriptions)
const subOpts = computed(() => {
  const opts: (readonly [string, string])[] = subs.value.map((x) => [x.id, x.name] as const)
  const cur = edit.value?.subId ?? ''
  return cur && !opts.some((o) => o[0] === cur) ? [...opts, [cur, cur] as const] : opts
})
const subId = computed({
  get: () => edit.value!.subId,
  set: (v: string) => {
    edit.value!.subId = v
  },
})
const sub = computed(() => subs.value.find((s) => s.id === edit.value?.subId))
const others = computed(() => store.planChanges.filter((c) => c.id !== edit.value?.id))
// No date is "날짜 미정" (`effective: null`).
const undated = computed({
  get: () => !DATE.test(edit.value?.effective ?? ''),
  set: (on: boolean) => {
    edit.value!.effective = on ? null : nextStart()
  },
})
const effective = computed({
  get: () => edit.value!.effective ?? '',
  set: (v: string) => {
    edit.value!.effective = v === '' ? null : v
  },
})
const chargeText = (p: Plan) => chargeLabel(p, num)
const current = computed(() => {
  const s = sub.value
  if (!s) return ''
  const p = planAt(s, others.value, thisYm(), monthBasis.value)
  return `${(p.plan || '—').split('\n')[0]} · ${chargeText(p)} / ${p.cycle === 'yearly' ? t('subscriptions.perYear') : t('subscriptions.perMonth')}${p.status === 'active' ? '' : ` · ${statusLabel(p.status)}`}`
})

// ---------- step 2 ----------
type To = Partial<Plan>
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
// the month the change comes in: the one whose period holds its date (an undated one: this month)
const month = computed(() => (undated.value ? thisYm() : ymOfDay(edit.value!.effective!)))
// VAT is always there; it only counts for a foreign currency, which the hint says.
const isForeign = computed(() => {
  const c =
    edit.value?.to.currency ??
    (sub.value
      ? planAt(sub.value, others.value, month.value, monthBasis.value).currency
      : undefined)
  return !!c && c !== 'KRW'
})

const mo = (p: Subscription) => (p.status === 'active' ? monthlyKrw(p, pricedSettings()) : 0)
/** Monthly amount of this subscription and the subscription transfer, without and with the change, in the month it applies. */
const pv = computed(() => {
  const e = edit.value
  const s = sub.value
  if (!e || !s) return null
  // the draft dated on the month's first day, so an undated change shows in this month too
  const draft: PlanChange = { ...e, effective: periodOfYm(month.value).start, to: { ...e.to } }
  const withDraft = [...others.value, draft]
  return {
    before: mo(planAt(s, others.value, month.value, monthBasis.value)),
    after: mo(planAt(s, withDraft, month.value, monthBasis.value)),
    // Both sides carry the month's one-off spendings, so the difference stays the plan change's own.
    xa: monthMoney({ ...store, planChanges: others.value }, month.value).transfer.transfer,
    xb: monthMoney({ ...store, planChanges: withDraft }, month.value).transfer.transfer,
  }
})
const delta = (n: number) =>
  Math.abs(n) < 1 ? '' : ` (${n > 0 ? '+' : '−'}${fmtMoney(Math.abs(n))})`

function next() {
  if (!edit.value!.subId) {
    error.value = t('subscriptions.needSub')
    return
  }
  error.value = ''
  step.value = 2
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
        v-slot="{ id, lid }"
        :label="t('subscriptions.targetSub')"
        req
        as-button
        :hint="current ? t('subscriptions.currentPlan', { plan: current }) : undefined"
      >
        <Dropdown
          v-if="subOpts.length"
          :id="id"
          v-model="subId"
          :options="subOpts"
          :title="t('subscriptions.targetSub')"
          full
          :labelledby="lid"
          data-testid="pc-sub"
        />
      </Field>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="c-eff-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('subscriptions.effective')
          }}<HelpButton
            :text="undated ? t('subscriptions.dateHintUndated') : t('subscriptions.dateHintDated')"
        /></span>
        <span class="flex flex-wrap items-center gap-2.5"
          ><Switch
            v-model="undated"
            :label="t('subscriptions.noDate')"
          /><span>{{ t('subscriptions.noDate') }}</span></span
        >
        <DateField
          v-if="!undated"
          id="c-eff"
          v-model="effective"
          labelledby="c-eff-l"
          :today="today"
        />
      </div>
    </template>

    <template v-else>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('subscriptions.newPlan')"
        :hint="t('subscriptions.keepHint')"
        ><TextArea
          :id="id"
          v-model="planText"
          :placeholder="t('subscriptions.newPlanPh')"
      /></Field>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <label
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          for="c-amt"
          >{{ t('subscriptions.newAmount') }}</label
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
              id="c-amt"
              v-model="amount"
              decimal
              prefix=""
            />
          </div>
        </div>
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        label="VAT (%)"
        :hint="!isForeign ? t('currency.vatForeignOnly') : undefined"
        ><MoneyInput
          :id="id"
          v-model="vat"
          decimal
          prefix=""
      /></Field>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="c-cy-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('subscriptions.billingCycle') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="cycle"
          :items="cycleOpts"
          labelledby="c-cy-l"
        />
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="c-st-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('subscriptions.status') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="status"
          :items="statusOpts"
          labelledby="c-st-l"
        />
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
          t('subscriptions.cancelHint')
        }}</span>
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('subscriptions.note')"
        opt
        ><TextArea
          :id="id"
          v-model="note"
          :placeholder="t('subscriptions.changeNotePh')"
      /></Field>

      <div
        v-if="pv"
        role="group"
        :aria-label="t('subscriptions.changePreview')"
      >
        <KvTiles
          :items="[
            {
              k: t('subscriptions.monthlyShort'),
              v: `${fmtMoney(pv.before)} → ${fmtMoney(pv.after)}${delta(pv.after - pv.before)}`,
            },
            { k: t('subscriptions.transferTo'), v: `${fmtMoney(pv.xa)} → ${fmtMoney(pv.xb)}` },
          ]"
        />
      </div>

      <DangerBox
        v-if="!isNew"
        :title="t('subscriptions.cancelChange')"
        :text="t('subscriptions.cancelChangeText')"
      >
        <Button
          sm
          kind="bad"
          @click="askDel = true"
          >{{ t('subscriptions.cancelChange') }}</Button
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
        data-testid="pc-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit"
    :title="t('subscriptions.cancelChangeTitle')"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('subscriptions.cancelChangeBody') }}</Note>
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
        >{{ t('subscriptions.keepChange') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        @click="confirmDelete"
        >{{ t('subscriptions.cancelChange') }}</Button
      >
    </template>
  </Dialog>
</template>
