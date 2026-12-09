<script setup lang="ts">
import { toRefs } from 'vue'

import Dropdown from '../../../../components/ui/Dropdown.vue'
import Field from '../../../../components/ui/Field.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import Note from '../../../../components/ui/Note.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
import Seg from '../../../../components/ui/Seg.vue'
import SumLine from '../../../../components/ui/SumLine.vue'
import { t } from '../../../../i18n'
import { useSpendForm } from '../useSpendEditor'

const f = useSpendForm()
const {
  how,
  payBy,
  countSel,
  countCustom,
  feeOn,
  fee,
  interval,
  cardId,
  howOpts,
  feeOpts,
  feeSel,
  intervalOpts,
  multi,
  isBuf,
  countOpts,
  countLabel,
  cardShown,
  cardOpts,
  bufCards,
  bufOpts,
  bufOff,
  payOpts,
  summary,
} = toRefs(f)
</script>

<template>
  <SumLine
    :name="summary.name"
    :sub="summary.date"
    :value="summary.amt"
  />
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-how-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('spending.ed.how') }} <HelpButton :text="t('spending.ed.howTip')"
    /></span>
    <Seg
      class="flex! w-full!"
      v-model="how"
      :items="howOpts"
      labelledby="sp-how-l"
    />
  </div>
  <div
    data-testid="field"
    v-if="isBuf"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-bcard-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('spending.ed.bufCard') }} <span class="text-warn-ink">*</span> <HelpButton
        :text="t('spending.ed.bufCardTip')"
    /></span>
    <Dropdown
      v-if="bufCards.length"
      id="sp-bcard"
      v-model="cardId"
      :options="bufOpts"
      :off="bufOff"
      :title="t('spending.ed.bufCard')"
      full
      labelledby="sp-bcard-l"
    />
    <Note
      v-else
      data-testid="sp-nocard"
      >{{ t('spending.ed.bufNoCard') }}
      <OpenLink
        to="/flow?tab=accounts"
        :name="t('spending.ed.bufToCards')"
    /></Note>
  </div>
  <div
    data-testid="field"
    v-if="multi"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-n-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ countLabel }}</span
    >
    <Seg
      class="flex! w-full!"
      v-model="countSel"
      :items="countOpts"
      labelledby="sp-n-l"
    />
  </div>
  <Field
    class="gap-2!"
    v-if="multi && countSel === 'c'"
    v-slot="{ id }"
    :label="t('spending.ed.countCustom', { label: countLabel })"
    :hint="t(isBuf ? 'spending.ed.countRangeBuffer' : 'spending.ed.countRange')"
  >
    <MoneyInput
      :id="id"
      v-model="countCustom"
      prefix=""
    />
  </Field>
  <div
    data-testid="field"
    v-if="how === 'installment'"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-fee-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('spending.ed.interest') }} <HelpButton :text="t('spending.ed.interestTip')"
    /></span>
    <Seg
      class="flex! w-full!"
      v-model="feeSel"
      :items="feeOpts"
      labelledby="sp-fee-l"
    />
  </div>
  <Field
    class="gap-2!"
    v-if="how === 'installment' && feeOn"
    v-slot="{ id }"
    :label="t('spending.ed.fee')"
    ><MoneyInput
      :id="id"
      v-model="fee"
      prefix=""
  /></Field>
  <Field
    class="gap-2!"
    v-if="how === 'split'"
    v-slot="{ id, lid }"
    :label="t('spending.ed.intervalLabel')"
    as-button
  >
    <Dropdown
      :id="id"
      v-model="interval"
      :options="intervalOpts"
      :title="t('spending.ed.intervalLabel')"
      full
      :labelledby="lid"
    />
  </Field>
  <div
    data-testid="field"
    v-if="!isBuf"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-pay-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('spending.ed.payBy') }} <HelpButton :text="t('spending.ed.payByTip')"
    /></span>
    <Dropdown
      id="sp-pay"
      v-model="payBy"
      :options="payOpts"
      :title="t('spending.ed.payBy')"
      full
      labelledby="sp-pay-l"
    />
  </div>
  <div
    data-testid="field"
    v-if="cardShown"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-card-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('spending.ed.card') }}
      <span class="font-medium text-ink-3">{{ t('common.optional') }}</span> <HelpButton
        :text="t('spending.ed.cardTip')"
    /></span>
    <Dropdown
      id="sp-card"
      v-model="cardId"
      :options="cardOpts"
      :title="t('spending.ed.card')"
      full
      labelledby="sp-card-l"
    />
  </div>
</template>
