<script setup lang="ts">
import { toRefs } from 'vue'

import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import MoneyInput from '../../../components/ui/MoneyInput.vue'
import { t } from '../../../i18n'
import { wonText } from '../../../lib/format'
import type { AccountForm } from '../useAccountForm'

// Step 2 (돈), first part: the monthly amount or the share, and the phase amounts (a saved / invested item only).
const props = defineProps<{ form: AccountForm }>()
const {
  mode,
  cat,
  others,
  total,
  amount,
  pct,
  monthlyOfPct,
  phaseList,
  numbers,
  phaseValue,
  setPhase,
} = toRefs(props.form)
</script>

<template>
  <div
    data-testid="field"
    v-if="mode === 'amount'"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      ><label for="bi-amount">{{ t('budget.editor.amountGroup') }}</label
      ><span
        class="text-warn-ink"
        aria-hidden="true"
        >*</span
      >
      <HelpButton :text="t('budget.editor.amountTipGroup', { others: wonText(others), cat })" />
    </span>
    <MoneyInput
      id="bi-amount"
      v-model="amount"
      data-testid="bi-amount"
    />
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
      t('budget.v.splitIsAmount', { cat })
    }}</span>
  </div>
  <div
    data-testid="field"
    v-else
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      ><label for="bi-pct">{{ t('budget.editor.ratio', { cat }) }}</label
      ><span
        class="text-warn-ink"
        aria-hidden="true"
        >*</span
      >
      <HelpButton :text="t('budget.editor.ratioTip', { cat, total: wonText(total) })" />
    </span>
    <MoneyInput
      id="bi-pct"
      v-model="pct"
      decimal
      prefix=""
      suffix="%"
      describedby="bi-pct-h"
      data-testid="bi-pct"
    />
    <span
      id="bi-pct-h"
      class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
      >{{ t('budget.editor.ratioMonthly', { amount: wonText(monthlyOfPct) }) }} ·
      {{ t('budget.v.splitIsRatio', { cat }) }}</span
    >
  </div>
  <div
    data-testid="field"
    v-if="mode === 'amount' && phaseList.length"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('budget.editor.phases') }}
      <span class="font-medium text-ink-3">{{ t('kit.optional') }}</span></span
    >
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('budget.editor.phasesHint') }}</span>
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-for="p in phaseList"
        :key="p.id"
        v-slot="{ id }"
        :label="t('budget.editor.phaseLabel', { n: numbers[p.id] ?? 0, name: p.name })"
        :hint="
          p.to
            ? t('budget.editor.phaseRange', { from: p.from, to: p.to })
            : t('budget.editor.phaseOpen', { from: p.from })
        "
      >
        <MoneyInput
          :id="id"
          :model-value="phaseValue(p.id)"
          :data-testid="`bi-ph-${p.id}`"
          @update:model-value="setPhase(p.id, $event)"
        />
      </Field>
    </div>
  </div>
</template>
