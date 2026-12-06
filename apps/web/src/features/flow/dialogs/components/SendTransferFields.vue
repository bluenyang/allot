<script setup lang="ts">
import type { DayShift } from '@allot/core/data/types'

import Dropdown from '../../../../components/ui/Dropdown.vue'
import Field from '../../../../components/ui/Field.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import MonthPicker from '../../../../components/ui/MonthPicker.vue'
import Seg from '../../../../components/ui/Seg.vue'
// The regular-transfer fields of SendDialog (from an account other than the pay account): amount, day and weekend rule,
// start and stop month.
import { t } from '../../../../i18n'

defineProps<{
  now: string
  dayOpts: readonly (readonly [string, string])[]
  shifts: { id: DayShift; label: string }[]
}>()
const amount = defineModel<number | null>('amount', { required: true })
const day = defineModel<string>('day', { required: true })
const shift = defineModel<DayShift>('shift', { required: true })
const fromYm = defineModel<string>('fromYm', { required: true })
const stop = defineModel<string>('stop', { required: true })
</script>

<template>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('transfers.amount')"
    req
    ><MoneyInput
      :id="id"
      v-model="amount"
      data-testid="tr-amount"
  /></Field>
  <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('transfers.day')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="day"
        :options="dayOpts"
        :title="t('transfers.day')"
        full
        :labelledby="lid"
        data-testid="tr-day"
      />
    </Field>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="sd-shift-l"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settings.general.shiftLabel') }}</span
      >
      <Seg
        class="flex! w-full!"
        v-model="shift"
        :items="shifts"
        labelledby="sd-shift-l"
        data-testid="tr-shift"
      />
    </div>
  </div>
  <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
    <Field
      class="gap-2!"
      :label="t('transfers.fromYm')"
      req
      as-button
    >
      <MonthPicker
        v-model="fromYm"
        :now="now"
        field
        :group="t('transfers.fromYm')"
        data-testid="tr-fromym"
      />
    </Field>
    <Field
      class="gap-2!"
      :label="t('transfers.stopYm')"
      opt
      as-button
    >
      <MonthPicker
        v-model="stop"
        :now="now"
        field
        clearable
        :placeholder="t('fa.xfer.noStop')"
        :group="t('transfers.stopYm')"
        data-testid="tr-stopym"
      />
    </Field>
  </div>
  <span class="text-13 text-ink-3">{{ t('transfers.dayHint') }} {{ t('transfers.stopHint') }}</span>
</template>
