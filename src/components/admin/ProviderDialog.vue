<script setup lang="ts">
// 관리 › 로그인 방식 › 설정 (spec 006 S-8, spec 013 S-24/S-26/A-37; spec 022: the kit's large dialog). The switch that
// turns the method on. Password: the password policy (minimum length, lock after failures: attempts and minutes) and the
// e-mails locked now with 잠금 풀기. OIDC · GitHub · Google, in two steps: 1 연결 (discovery URL, button name and scopes
// for OIDC; client id; client secret — kept, replaced or dropped; the callback address to copy), 2 가입 정책 (who may sign
// up on a first login; the group claim for OIDC; the admission rules). A field env sets is greyed. 저장 sends only what
// changed and what env does not set (PUT /api/admin/providers/:id; PUT /api/admin/password-policy).
import { computed, ref } from 'vue'

import { lang, t, type MessageKey } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import Button from '../ui/Button.vue'
import ChoiceCards from '../ui/ChoiceCards.vue'
import CopyRow from '../ui/CopyRow.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import Note from '../ui/Note.vue'
import SettingsRow from '../ui/SettingsRow.vue'
import Switch from '../ui/Switch.vue'
import TextInput from '../ui/TextInput.vue'
import { TITLE, type Field as PField, type Lock, type Provider, type PwPolicy } from './admin'

const props = defineProps<{
  provider: Provider
  pwPolicy: { policy: PwPolicy; stored: boolean } | null
}>()
const emit = defineEmits<{ close: []; done: [msg: string] }>()

const pv = props.provider
const origin = window.location.origin
const DISC_PH = 'https://…/.well-known/openid-configuration'
const callback = `${origin}/api/auth/callback/${pv.id}`
const locked = (f: PField) => pv.source[f] === 'env'
const isPw = pv.id === 'password'
const e = ref({
  enabled: pv.values.enabled,
  signup: pv.values.signup,
  name: pv.values.name,
  clientId: pv.values.clientId,
  discoveryUrl: pv.values.discoveryUrl,
  scopes: pv.values.scopes.join(' '),
  groupsClaim: pv.values.groupsClaim,
  rules: Object.fromEntries(
    pv.ruleKinds.map((k) => [k, (pv.values.rules[k] ?? []).join(', ')]),
  ) as Record<string, string>,
  secret: '',
  dropSecret: false,
})
const cur = props.pwPolicy?.policy
const pwDraft = ref<PwPolicy | null>(
  cur ? { minLength: cur.minLength, lockout: { ...cur.lockout } } : null,
)
const step = ref(1)
const error = ref('')
const busy = ref(false)
const locks = ref<Lock[]>([])
async function loadLocks() {
  locks.value = (await api<{ locks: Lock[] }>('GET', '/api/admin/login-locks')).locks
}
if (isPw)
  loadLocks().catch((err) => {
    error.value = err instanceof ApiError ? err.message : t('admin.loadFailed')
  })
const fmtAt = (at: string) =>
  new Date(at).toLocaleString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
async function unlockEmail(l: Lock) {
  busy.value = true
  error.value = ''
  try {
    await api('DELETE', `/api/admin/login-locks/${encodeURIComponent(l.email)}`)
    await loadLocks()
    emit('done', t('security.unlocked', { email: l.email }))
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : t('admin.saveFailed')
  } finally {
    busy.value = false
  }
}
const SIGNUPS = computed(() =>
  (['closed', 'approval', 'rules'] as const).map((k) => ({
    id: k,
    label: t(`admin.signup.${k}`),
    desc: t(`admin.signupDesc.${k}`),
    off: locked('signup'),
  })),
)
const RULE_LABEL = (k: string) => t(`admin.ruleKind.${k}` as MessageKey)
const RULE_PH = (k: string) =>
  k === 'emails'
    ? `${t('admin.eg')} family@example.com, me@example.com`
    : t(`admin.rulePh.${k}` as MessageKey)
const RULE_HINT = (k: string) => t(`admin.ruleHint.${k}` as MessageKey)
const lines = (s: string) =>
  s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean)
const lockout = computed({
  get: () => pwDraft.value?.lockout.enabled ?? false,
  set: (v: boolean) => {
    if (pwDraft.value) pwDraft.value.lockout.enabled = v
  },
})
const anyEnv = Object.values(pv.source).includes('env')

async function save() {
  const x = e.value
  const body: Record<string, unknown> = {}
  const can = (f: PField) => !locked(f)
  if (can('enabled') && x.enabled !== pv.values.enabled) body.enabled = x.enabled
  if (!isPw) {
    if (can('signup') && x.signup !== pv.values.signup) body.signup = x.signup
    const rules: Record<string, string[]> = {}
    for (const k of pv.ruleKinds) {
      const next = lines(x.rules[k] ?? '')
      if (can(`rules.${k}`) && JSON.stringify(next) !== JSON.stringify(pv.values.rules[k] ?? []))
        rules[k] = next
    }
    if (Object.keys(rules).length) body.rules = rules
    const options: Record<string, unknown> = {}
    if (can('clientId') && x.clientId.trim() && x.clientId.trim() !== pv.values.clientId)
      options.clientId = x.clientId.trim()
    if (pv.id === 'oidc') {
      if (can('name') && x.name.trim() && x.name.trim() !== pv.values.name)
        options.name = x.name.trim()
      if (
        can('discoveryUrl') &&
        x.discoveryUrl.trim() &&
        x.discoveryUrl.trim() !== pv.values.discoveryUrl
      )
        options.discoveryUrl = x.discoveryUrl.trim()
      const scopes = x.scopes.split(/\s+/).filter(Boolean)
      if (can('scopes') && scopes.length && scopes.join(' ') !== pv.values.scopes.join(' '))
        options.scopes = scopes
      if (
        can('groupsClaim') &&
        x.groupsClaim.trim() &&
        x.groupsClaim.trim() !== pv.values.groupsClaim
      )
        options.groupsClaim = x.groupsClaim.trim()
    }
    if (Object.keys(options).length) body.options = options
    if (can('clientSecret') && x.secret) body.clientSecret = x.secret
    else if (can('clientSecret') && x.dropSecret) body.clientSecret = null
  }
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
      class="py-3! px-0!"
      :title="t('admin.turnOnLabel', { name: TITLE(pv.id) })"
      ><Switch
        v-model="e.enabled"
        :label="t('admin.turnOnLabel', { name: TITLE(pv.id) })"
        :disabled="locked('enabled')"
    /></SettingsRow>
    <template v-if="isPw">
      <span class="text-13 text-ink-3">{{ t('admin.pwOffNote') }}</span>
      <template v-if="pwDraft">
        <b>{{ t('admin.pwPolicyTitle') }}</b>
        <Note v-if="pwPolicy && !pwPolicy.stored">{{ t('security.defaultNote') }}</Note>
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="t('security.minLength')"
          :hint="t('security.minLengthHint')"
          ><input
            :id="id"
            v-model.number="pwDraft.minLength"
            class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
            type="number"
            inputmode="numeric"
            min="8"
            max="128"
            step="1"
            data-testid="pp-min"
        /></Field>
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('security.signupRule') }}<HelpButton :text="t('security.signupRuleHint')"
          /></span>
        </div>
        <SettingsRow
          class="py-3! px-0!"
          :title="t('security.lockout')"
          :desc="t('security.lockoutHint')"
          ><Switch
            v-model="lockout"
            :label="t('security.lockout')"
        /></SettingsRow>
        <div
          v-if="pwDraft.lockout.enabled"
          class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-3.5 max-[760px]:grid-cols-[1fr]"
        >
          <Field
            class="gap-2!"
            v-slot="{ id }"
            :label="t('security.attempts')"
            :hint="t('security.attemptsHint')"
            ><input
              :id="id"
              v-model.number="pwDraft.lockout.attempts"
              class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
              type="number"
              inputmode="numeric"
              min="3"
              max="20"
              step="1"
          /></Field>
          <Field
            class="gap-2!"
            v-slot="{ id }"
            :label="t('security.minutes')"
            :hint="t('security.minutesHint')"
            ><input
              :id="id"
              v-model.number="pwDraft.lockout.minutes"
              class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
              type="number"
              inputmode="numeric"
              min="1"
              max="1440"
              step="1"
          /></Field>
        </div>
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('security.locks') }}</span
          >
          <ul
            v-if="locks.length"
            class="m-0 flex list-none flex-col p-0"
          >
            <li
              class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
              v-for="l in locks"
              :key="l.email"
            >
              <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
                ><b
                  class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
                  >{{ l.email }}</b
                ><small class="text-12 wrap-anywhere text-ink-3">{{
                  t('security.lockedUntil', { date: fmtAt(l.until) })
                }}</small></span
              >
              <Button
                sm
                icon="unlock"
                :disabled="busy"
                :aria-label="t('security.unlockLabel', { email: l.email })"
                @click="unlockEmail(l)"
                >{{ t('security.unlock') }}</Button
              >
            </li>
          </ul>
          <span
            v-else
            class="m-0 text-13 leading-[1.45] text-ink-3"
            >{{ t('security.locksNone') }}</span
          >
        </div>
      </template>
    </template>
    <template v-else-if="step === 1">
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
        class="py-3! px-0!"
        v-if="pv.secretSet && !locked('clientSecret')"
        :title="t('admin.dropSecret')"
        ><Switch
          v-model="e.dropSecret"
          :label="t('admin.dropSecret')"
      /></SettingsRow>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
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
    <template v-else>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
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
