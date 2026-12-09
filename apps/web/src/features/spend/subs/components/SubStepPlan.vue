<script setup lang="ts">
import { ymd } from '@allot/core/calc'
import type { PlanChange } from '@allot/core/data/types'

import CurrencyPick from '../../../../components/spend/CurrencyPick.vue'
import Button from '../../../../components/ui/Button.vue'
import DangerBox from '../../../../components/ui/DangerBox.vue'
import DateField from '../../../../components/ui/DateField.vue'
import Dropdown from '../../../../components/ui/Dropdown.vue'
import Field from '../../../../components/ui/Field.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import ResultBox from '../../../../components/ui/ResultBox.vue'
import Seg from '../../../../components/ui/Seg.vue'
import Switch from '../../../../components/ui/Switch.vue'
import TextArea from '../../../../components/ui/TextArea.vue'
import { t } from '../../../../i18n'
import { statusLabel } from '../../../../lib/labels'
import { foreignDateHint, localToday } from '../../../../lib/now'
import type { SubForm } from '../useSubForm'
import SubOverrideNote from './SubOverrideNote.vue'

const props = defineProps<{ form: SubForm; ym: string }>()
const emit = defineEmits<{ editChange: [c: PlanChange] }>()
const today = ymd(localToday())
const {
  sub: edit,
  isNew,
  askDel,
  currency,
  currencyOpts,
  amount,
  vat,
  fx,
  cycleOpts,
  pathOpts,
  note,
  overridden,
  monthly,
  toCancelled,
} = props.form
</script>

<template>
  <div
    :class="
      edit.currency !== 'KRW'
        ? 'grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]'
        : undefined
    "
  >
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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

  <SubOverrideNote
    v-if="overridden"
    :overridden="overridden"
    :ym="ym"
    @edit-change="emit('editChange', $event)"
  />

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
