<script setup lang="ts">
import type { AllocationKind, AllocationTarget } from '@allot/core/data/types'

import Button from '../../../../components/ui/Button.vue'
import Field from '../../../../components/ui/Field.vue'
import Icon from '../../../../components/ui/Icon.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
// The amounts of PhaseEditor: the targets shown (two to a row), '+ 이 구간에 넣기' with the others as chips, and the
// Savings / Investment targets split by amount (their items' sum) with a link to their menu.
import { t } from '../../../../i18n'

defineProps<{
  shown: AllocationTarget[]
  hidden: AllocationTarget[]
  itemSumTargets: AllocationTarget[]
  amountOf: (id: string) => number | null
  menuOf: (k: AllocationKind) => { label: string; to: string } | null
}>()
const emit = defineEmits<{ setAmount: [id: string, v: number | null]; show: [id: string] }>()
const addOpen = defineModel<boolean>('addOpen', { default: false })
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
      >{{ t('fd.phase.amounts') }}</span
    >
    <!-- two to a row on a PC -->
    <div
      v-if="shown.length"
      class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]"
    >
      <Field
        class="gap-2!"
        v-for="tg in shown"
        :key="tg.id"
        v-slot="{ id }"
        :label="tg.kind === 'fixed' ? tg.name : t('payroll.phaseTotal', { name: tg.name })"
      >
        <MoneyInput
          :id="id"
          :model-value="amountOf(tg.id)"
          :data-testid="`ph-amt-${tg.id}`"
          @update:model-value="emit('setAmount', tg.id, $event)"
        />
      </Field>
    </div>
    <div
      v-if="hidden.length"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="phase-add"
    >
      <Button
        sm
        icon="plus"
        class="self-start! [justify-self:start]!"
        :aria-expanded="addOpen ? 'true' : 'false'"
        @click="addOpen = !addOpen"
        >{{ t('flow.phaseAdd') }} · {{ hidden.length }}</Button
      >
      <div
        v-if="addOpen"
        class="flex flex-wrap gap-1.5"
        role="group"
        :aria-label="t('flow.phaseAddLabel')"
      >
        <button
          v-for="tg in hidden"
          :key="tg.id"
          class="inline-flex h-9.5 items-center gap-1.5 rounded-[16px] border border-line-2 bg-card px-3.5 py-0 text-14 font-medium text-label hover:border-brand hover:text-brand"
          type="button"
          @click="emit('show', tg.id)"
        >
          <Icon name="plus" />{{ tg.name }}
        </button>
      </div>
    </div>
    <div
      data-testid="field"
      v-for="tg in itemSumTargets"
      :key="tg.id"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ tg.name }}</span
      >
      <span class="flex flex-wrap items-center gap-2! gap-2.5"
        ><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('payroll.phaseItemSum') }}</span
        ><OpenLink
          :to="menuOf(tg.kind)!.to"
          :name="menuOf(tg.kind)!.label"
      /></span>
    </div>
  </div>
</template>
