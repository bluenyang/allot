<script setup lang="ts">
import { toRefs } from 'vue'

import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import MoneyInput from '../../../components/ui/MoneyInput.vue'
import Seg from '../../../components/ui/Seg.vue'
import TextArea from '../../../components/ui/TextArea.vue'
import { t } from '../../../i18n'
import { wonText } from '../../../lib/format'
import type { LivingForm } from '../useLivingForm'

// Step 2 of the 생활비 항목 dialog: the monthly amount, 언제부터, the phase amounts and the memo.
const props = defineProps<{ form: LivingForm }>()
const { amount, others, fromSel, fromOpts, numbers, phaseList, phaseValue, setPhase, note } =
  toRefs(props.form)
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      ><label for="lv-amount">{{ t('budget.editor.amountLiving') }}</label
      ><span
        class="text-warn-ink"
        aria-hidden="true"
        >*</span
      > <HelpButton :text="t('budget.editor.amountTipLiving', { others: wonText(others) })"
    /></span>
    <MoneyInput
      id="lv-amount"
      v-model="amount"
      data-testid="lv-amount"
    />
  </div>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="lv-from-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('budget.editor.from') }}</span
    >
    <Seg
      class="flex! w-full!"
      v-model="fromSel"
      :items="fromOpts"
      labelledby="lv-from-l"
      data-testid="lv-from"
    />
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('budget.v.fromHint') }}</span>
  </div>
  <div
    data-testid="field"
    v-if="phaseList.length"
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
          :data-testid="`lv-ph-${p.id}`"
          @update:model-value="setPhase(p.id, $event)"
        />
      </Field>
    </div>
  </div>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('budget.editor.note')"
    opt
    ><TextArea
      :id="id"
      v-model="note"
      :placeholder="t('budget.editor.notePh')"
      data-testid="lv-note"
  /></Field>
</template>
