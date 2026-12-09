<script setup lang="ts">
import CopyRow from '../../../components/ui/CopyRow.vue'
import Field from '../../../components/ui/Field.vue'
import SettingsRow from '../../../components/ui/SettingsRow.vue'
import Switch from '../../../components/ui/Switch.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import type { Field as PField, Provider } from '../admin'
import { isLocked, type ProviderDraft } from '../providerDraft'

const props = defineProps<{ pv: Provider }>()
const e = defineModel<ProviderDraft>({ required: true })
const DISC_PH = 'https://…/.well-known/openid-configuration'
const callback = `${window.location.origin}/api/auth/callback/${props.pv.id}`
const locked = (f: PField) => isLocked(props.pv, f)
</script>

<template>
  <Field
    class="gap-2!"
    v-if="pv.id === 'oidc'"
    v-slot="{ id }"
    label="discovery URL"
    :hint="t('admin.discoveryHint')"
    ><TextInput
      :id="id"
      v-model="e.discoveryUrl"
      mono
      type="url"
      :placeholder="DISC_PH"
      :disabled="locked('discoveryUrl')"
  /></Field>
  <Field
    class="gap-2!"
    v-if="pv.id === 'oidc'"
    v-slot="{ id }"
    :label="t('admin.buttonName')"
    :hint="t('admin.buttonHint')"
    ><TextInput
      :id="id"
      v-model="e.name"
      :disabled="locked('name')"
  /></Field>
  <Field
    class="gap-2!"
    v-if="pv.id === 'oidc'"
    v-slot="{ id }"
    label="Scope"
    :hint="t('admin.scopeHint')"
    ><TextInput
      :id="id"
      v-model="e.scopes"
      mono
      :disabled="locked('scopes')"
  /></Field>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    label="client id"
    ><TextInput
      :id="id"
      v-model="e.clientId"
      mono
      autocomplete="off"
      :disabled="locked('clientId')"
  /></Field>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="`client secret ${pv.secretSet ? t('admin.secretSaved') : t('admin.secretNone')}`"
    :hint="t('admin.secretHint')"
    ><TextInput
      :id="id"
      v-model="e.secret"
      type="password"
      autocomplete="new-password"
      :disabled="locked('clientSecret')"
  /></Field>
  <SettingsRow
    class="px-0! py-3!"
    v-if="pv.secretSet && !locked('clientSecret')"
    :title="t('admin.dropSecret')"
    ><Switch
      v-model="e.dropSecret"
      :label="t('admin.dropSecret')"
  /></SettingsRow>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('admin.callbackLabel') }}</span
    ><CopyRow
      :value="callback"
      :label="t('settingsAi.copy')"
      :what="t('admin.callbackWhat')"
    /><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('admin.callbackHint') }}</span>
  </div>
</template>
