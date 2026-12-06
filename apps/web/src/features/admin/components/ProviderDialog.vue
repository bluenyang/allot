<script setup lang="ts">
// 관리 › 로그인 방식 › 설정 (spec 006 S-8, spec 013 S-24/S-26/A-37; spec 022: the kit's large dialog). The switch that
// turns the method on. Password: the password policy (minimum length, lock after failures: attempts and minutes) and the
// e-mails locked now with 잠금 풀기. OIDC · GitHub · Google, in two steps: 1 연결 (discovery URL, button name and scopes
// for OIDC; client id; client secret — kept, replaced or dropped; the callback address to copy), 2 가입 정책 (who may sign
// up on a first login; the group claim for OIDC; the admission rules). A field env sets is greyed. 저장 sends only what
// changed and what env does not set (PUT /api/admin/providers/:id; PUT /api/admin/password-policy).
import { ref } from 'vue'

import Button from '../../../components/ui/Button.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import Note from '../../../components/ui/Note.vue'
import SettingsRow from '../../../components/ui/SettingsRow.vue'
import Switch from '../../../components/ui/Switch.vue'
import { t } from '../../../i18n'
import { ApiError, api } from '../../../lib/api'
import { TITLE, type Provider, type PwPolicy } from '../admin'
import { draftOf, isLocked, providerBody } from '../providerDraft'
import { useLoginLocks } from '../useLoginLocks'
import ProviderConnectPane from './ProviderConnectPane.vue'
import ProviderPasswordPane from './ProviderPasswordPane.vue'
import ProviderSignupPane from './ProviderSignupPane.vue'

const props = defineProps<{
  provider: Provider
  pwPolicy: { policy: PwPolicy; stored: boolean } | null
}>()
const emit = defineEmits<{ close: []; done: [msg: string] }>()

const pv = props.provider
const isPw = pv.id === 'password'
const e = ref(draftOf(pv))
const cur = props.pwPolicy?.policy
const pwDraft = ref<PwPolicy | null>(
  cur ? { minLength: cur.minLength, lockout: { ...cur.lockout } } : null,
)
const step = ref(1)
const error = ref('')
const busy = ref(false)
const { locks, unlockEmail } = useLoginLocks(isPw, error, busy, (msg) => emit('done', msg))
const anyEnv = Object.values(pv.source).includes('env')

async function save() {
  const body = providerBody(pv, e.value)
  // The password dialog also holds the policy: it is saved when it changed (also when it is still the unsaved default).
  const policy =
    isPw &&
    pwDraft.value &&
    props.pwPolicy &&
    JSON.stringify(pwDraft.value) !== JSON.stringify(props.pwPolicy.policy)
      ? pwDraft.value
      : null
  if (!Object.keys(body).length && !policy) return emit('close')
  busy.value = true
  error.value = ''
  try {
    if (Object.keys(body).length) await api('PUT', `/api/admin/providers/${pv.id}`, body)
    if (policy)
      await api<{ policy: PwPolicy; stored: boolean }>('PUT', '/api/admin/password-policy', policy)
    emit(
      'done',
      Object.keys(body).length
        ? t('admin.providerSaved', { name: TITLE(pv.id) })
        : t('security.policySaved'),
    )
    emit('close')
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : t('admin.saveFailed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog
    :title="t('admin.providerTitle', { name: TITLE(pv.id) })"
    :hint="isPw ? t('admin.pwSub') : t('admin.extSub')"
    :steps="isPw ? undefined : [t('admin.stepConnect'), t('admin.stepSignup')]"
    :step="step"
    :width="640"
    data-testid="provider-dialog"
    @close="emit('close')"
  >
    <SettingsRow
      class="px-0! py-3!"
      :title="t('admin.turnOnLabel', { name: TITLE(pv.id) })"
      ><Switch
        v-model="e.enabled"
        :label="t('admin.turnOnLabel', { name: TITLE(pv.id) })"
        :disabled="isLocked(pv, 'enabled')"
    /></SettingsRow>
    <template v-if="isPw">
      <ProviderPasswordPane
        v-model="pwDraft"
        :pw-policy="pwPolicy"
        :locks="locks"
        :busy="busy"
        @unlock="unlockEmail"
      />
    </template>
    <ProviderConnectPane
      v-else-if="step === 1"
      v-model="e"
      :pv="pv"
    />
    <ProviderSignupPane
      v-else
      v-model="e"
      :pv="pv"
    />
    <span
      v-if="anyEnv"
      class="text-13 text-ink-3"
      >{{ t('admin.greyEnv') }}</span
    >
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{
        isPw ? t('admin.pwFoot') : step === 1 ? t('admin.foot1') : t('admin.foot2')
      }}</span>
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="!isPw && step === 2"
        sm
        kind="ghost"
        icon="chev-l"
        @click="step = 1"
        >{{ t('settings.d22.back') }}</Button
      >
      <Button
        v-if="!isPw && step === 1"
        sm
        icon-end="chev-r"
        data-testid="prov-next"
        @click="step = 2"
        >{{ t('settings.d22.next') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        data-testid="prov-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
</template>
