<script setup lang="ts">
import { computed } from 'vue'

import ChoiceCards from '../../../components/ui/ChoiceCards.vue'
import Field from '../../../components/ui/Field.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import type { Field as PField, Provider } from '../admin'
import { isLocked, RULE_HINT, RULE_LABEL, RULE_PH, type ProviderDraft } from '../providerDraft'

const props = defineProps<{ pv: Provider }>()
const e = defineModel<ProviderDraft>({ required: true })
const locked = (f: PField) => isLocked(props.pv, f)
const SIGNUPS = computed(() =>
  (['closed', 'approval', 'rules'] as const).map((k) => ({
    id: k,
    label: t(`admin.signup.${k}`),
    desc: t(`admin.signupDesc.${k}`),
    off: locked('signup'),
  })),
)
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="pv-pol"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('admin.firstLogin') }}</span
    ><ChoiceCards
      v-model="e.signup"
      :items="SIGNUPS"
      labelledby="pv-pol"
      :cols="1"
    />
  </div>
  <Field
    class="gap-2!"
    v-if="pv.id === 'oidc'"
    v-slot="{ id }"
    :label="t('admin.groupClaim')"
    :hint="t('admin.groupClaimHint')"
    ><TextInput
      :id="id"
      v-model="e.groupsClaim"
      mono
      :disabled="locked('groupsClaim')"
  /></Field>
  <Field
    class="gap-2!"
    v-for="k in pv.ruleKinds"
    :key="k"
    v-slot="{ id }"
    :label="RULE_LABEL(k)"
    :hint="RULE_HINT(k)"
    ><TextInput
      :id="id"
      :model-value="e.rules[k] ?? ''"
      @update:model-value="e.rules[k] = $event"
      :placeholder="RULE_PH(k)"
      :disabled="locked(`rules.${k}`)"
  /></Field>
</template>
