<script setup lang="ts">
import CurrencyPick from '../../../../components/spend/CurrencyPick.vue'
import Button from '../../../../components/ui/Button.vue'
import DangerBox from '../../../../components/ui/DangerBox.vue'
import Field from '../../../../components/ui/Field.vue'
import KvTiles from '../../../../components/ui/KvTiles.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import Seg from '../../../../components/ui/Seg.vue'
import TextArea from '../../../../components/ui/TextArea.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { delta, type ChangeForm } from '../useChangeForm'

const props = defineProps<{ form: ChangeForm }>()
const {
  isNew,
  askDel,
  planText,
  currency,
  currencyOpts,
  amount,
  vat,
  isForeign,
  cycle,
  cycleOpts,
  status,
  statusOpts,
  note,
  pv,
} = props.form
</script>

<template>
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('subscriptions.cancelHint') }}</span>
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
