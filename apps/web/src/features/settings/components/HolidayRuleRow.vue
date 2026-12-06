<script setup lang="ts">
import { computed } from 'vue'

import Button from '../../../components/ui/Button.vue'
import Dropdown from '../../../components/ui/Dropdown.vue'
import Field from '../../../components/ui/Field.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import type { RuleRow } from '../../../lib/holiday-rows'
import { g } from '../text'

// One rule of a holiday set: name, dates or a repeat rule, substitute day. The row object is the editor's draft.
const rule = defineModel<RuleRow>('rule', { required: true })
defineProps<{ n: number }>()
const emit = defineEmits<{ remove: [] }>()
const KINDS = computed(
  () =>
    [
      ['dates', g('kindDates')],
      ['rrule', g('kindRrule')],
    ] as const,
)
const SUBS = computed(
  () =>
    [
      ['', t('common.none')],
      ['SU', g('subSU')],
      ['SA', g('subSA')],
      ['SA,SU', g('subBoth')],
    ] as const,
)
</script>

<template>
  <fieldset
    data-setrule
    class="m-0 flex min-w-0 flex-col gap-3.5 rounded-[10px] border border-line p-3.5"
  >
    <legend class="px-1.5 py-0 text-12 font-semibold text-ink-3">
      {{ g('ruleNo', { n }) }}
    </legend>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="g('ruleName')"
      ><TextInput
        :id="id"
        v-model="rule.name"
        :placeholder="g('ruleNamePh')"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="g('ruleKind')"
      as-button
      ><Dropdown
        :id="id"
        v-model="rule.kind"
        :options="KINDS"
        :title="g('ruleKind')"
        full
        :labelledby="lid"
    /></Field>
    <Field
      class="gap-2!"
      v-if="rule.kind === 'dates'"
      v-slot="{ id }"
      :label="g('datesLabel')"
      ><TextInput
        :id="id"
        v-model="rule.dates"
        placeholder="2027-06-03"
    /></Field>
    <Field
      class="gap-2!"
      v-else
      v-slot="{ id }"
      label="RRULE"
      ><TextInput
        :id="id"
        v-model="rule.rrule"
        mono
        placeholder="FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=17"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="g('substitute')"
      as-button
      ><Dropdown
        :id="id"
        v-model="rule.sub"
        :options="SUBS"
        :title="g('substitute')"
        full
        :labelledby="lid"
    /></Field>
    <Button
      sm
      kind="bad"
      icon="minus"
      @click="emit('remove')"
      >{{ g('removeRule', { n }) }}</Button
    >
  </fieldset>
</template>
