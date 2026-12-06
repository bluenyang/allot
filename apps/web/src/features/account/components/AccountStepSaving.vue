<script setup lang="ts">
import { toRefs } from 'vue'

import Chips from '../../../components/ui/Chips.vue'
import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import type { AccountForm } from '../useAccountForm'

// Step 2 (돈), saving part: 금리, 기간 and 만기 후 (a Savings item only).
const props = defineProps<{ form: AccountForm }>()
const { rate, termModel, termPick, termText, terms, after } = toRefs(props.form)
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
      ><label for="bi-rate">{{ t('budget.editor.rate') }}</label> <span
        class="font-medium text-ink-3"
        >{{ t('kit.optional') }}</span
      >
      <HelpButton :text="t('budget.editor.rateTip')" />
    </span>
    <TextInput
      id="bi-rate"
      v-model="rate"
      autocomplete="off"
      :placeholder="t('budget.editor.ratePh')"
      data-testid="bi-rate"
    />
  </div>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="bi-term-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('budget.editor.term') }}
      <span class="font-medium text-ink-3">{{ t('kit.optional') }}</span></span
    >
    <Chips
      v-model="termModel"
      :items="terms"
      labelledby="bi-term-l"
      data-testid="bi-term"
    />
    <TextInput
      v-if="termPick.id === 'other'"
      v-model="termText"
      autocomplete="off"
      :placeholder="t('budget.editor.termPh')"
      :aria-label="t('budget.editor.termOther')"
      data-testid="bi-term-other"
    />
  </div>
  <Field
    class="gap-2!"
    v-slot="{ id, hid }"
    :label="t('budget.editor.afterMaturity')"
    opt
    :hint="t('budget.editor.afterMaturityHint')"
  >
    <TextInput
      :id="id"
      v-model="after"
      autocomplete="off"
      :placeholder="t('budget.editor.afterMaturityPh')"
      :describedby="hid"
      data-testid="bi-after"
    />
  </Field>
</template>
