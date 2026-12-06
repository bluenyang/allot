<script setup lang="ts">
// 실수령 시뮬레이션 (spec 019 S-12; 0.1.10 rebuild in the kit's large dialog, a port of the old 돈의 흐름 take-home try):
// the saved net pay and this month's income, read only; a take-home to try on this screen only (never saved); a button
// back to the month's income. `apply` gives the value tried, or null when it is the month's income (= no try). An
// emptied field means 0, as the number field did.
import { ref } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import ReadValue from '../ui/ReadValue.vue'

const props = defineProps<{
  /** the take-home the screen shows now */ pay: number
  /** what comes in this month */ income: number
}>()
const emit = defineEmits<{ close: []; apply: [value: number | null] }>()

const draft = ref<number | null>(props.pay)
function apply() {
  const v = Number(draft.value) || 0
  emit('apply', v === props.income ? null : v)
}
</script>

<template>
  <Dialog
    :title="t('payroll.payTitle')"
    :hint="t('payroll.payDesc')"
    :width="520"
    @close="emit('close')"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        :label="t('payroll.netPay')"
        as-button
        ><ReadValue
          ><b
            class="tabular-nums"
            data-testid="pay-saved"
            >{{ fmtMoney(store.settings.netPay) }}</b
          ></ReadValue
        ></Field
      >
      <Field
        class="gap-2!"
        :label="t('payroll.payIncome')"
        as-button
        ><ReadValue
          ><b
            class="tabular-nums"
            data-testid="pay-income"
            >{{ fmtMoney(income) }}</b
          ></ReadValue
        ></Field
      >
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.payTry')"
      ><MoneyInput
        :id="id"
        v-model="draft"
        data-testid="pay-try"
    /></Field>
    <Button
      sm
      icon="undo"
      class="self-start!"
      data-testid="pay-reset"
      @click="draft = income"
      >{{ t('fd.pay.reset') }}</Button
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        @click="apply"
        >{{ t('payroll.apply') }}</Button
      >
    </template>
  </Dialog>
</template>
