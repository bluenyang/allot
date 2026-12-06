<script setup lang="ts">
import Chips from '../../../../components/ui/Chips.vue'
import Dropdown from '../../../../components/ui/Dropdown.vue'
import Field from '../../../../components/ui/Field.vue'
import Seg from '../../../../components/ui/Seg.vue'
import TextArea from '../../../../components/ui/TextArea.vue'
import TextInput from '../../../../components/ui/TextInput.vue'
import { t } from '../../../../i18n'
import type { SubForm } from '../useSubForm'

const props = defineProps<{ form: SubForm }>()
const {
  sub: edit,
  catChips,
  statusOpts,
  payKind,
  payKindOpts,
  payCard,
  payCardOpts,
  payAcc,
  payAccOpts,
  payHint,
} = props.form
</script>

<template>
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
