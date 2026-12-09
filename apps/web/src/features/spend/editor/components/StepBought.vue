<script setup lang="ts">
import { toRefs } from 'vue'

import CurrencyPick from '../../../../components/spend/CurrencyPick.vue'
import Chips from '../../../../components/ui/Chips.vue'
import DateField from '../../../../components/ui/DateField.vue'
import Field from '../../../../components/ui/Field.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import ReadValue from '../../../../components/ui/ReadValue.vue'
import TextInput from '../../../../components/ui/TextInput.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { foreignDateHint } from '../../../../lib/now'
import { useSpendForm } from '../useSpendEditor'

const f = useSpendForm()
const {
  name,
  amount,
  bought,
  catId,
  catOther,
  catTouched,
  cat,
  catChips,
  currencyOpts,
  curModel,
  fxDefault,
  foreign,
  principal,
  usdLine,
} = toRefs(f)
const { today } = f
</script>

<template>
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
