<script setup lang="ts">
// 설정 › 로그인·보안 (spec 006 S-1, S-11, spec 016 S-5; spec 022: the design's cards). 내 정보 (e-mail, name, role, the
// admin link), 로그인 방식 (the linked ones with 해제 — asked first, never the last one — and 연결 for the methods not
// linked yet), 비밀번호 추가 for an account that signs in externally only, 비밀번호 바꾸기 (with the generator and the
// server's minimum), 로그인한 기기 (SessionsCard) and 2단계 인증 (no feature yet: 준비 중). Every call is the one the screen
// before made; the server checks each again.
import { onActivated, onMounted, ref } from 'vue'

import { t } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import { authClient } from '../../lib/auth-client'
import {
  loadMethods,
  providerName,
  startSocial,
  takeErrorFromUrl,
  type Method,
} from '../../lib/auth-ui'
import { generatePassword } from '../../lib/password-gen'
import { showToast } from '../../lib/toast'
import Button from '../ui/Button.vue'
import CopyRow from '../ui/CopyRow.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconTile from '../ui/IconTile.vue'
import KvList from '../ui/KvList.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import PasswordInput from '../ui/PasswordInput.vue'
import Pill from '../ui/Pill.vue'
import SoonButton from '../ui/SoonButton.vue'
import SessionsCard from './SessionsCard.vue'

interface Me {
  id: string
  email: string
  name: string
  role: string
}
interface Linked {
  id: string
  providerId: string
  accountId: string
  createdAt: string
}

const me = ref<Me | null>(null)
const linked = ref<Linked[]>([])
const methods = ref<Method[]>([])
const error = ref('')
const busy = ref(false)
const pw = ref({ current: '', next: '', again: '' })
/** The server's minimum for a new password (spec 013 S-24); 8 until it answers. */
const minLength = ref(8)
/** A password made by 만들기, shown until the form is saved or cleared; it is sent only with the form. */
const made = ref('')
/** The linked sign-ins and the server's methods have answered: until then the screen cannot tell if a password exists. */
const listed = ref(false)
const fail = (e: unknown, fallback: string) => {
  error.value = e instanceof ApiError ? e.message : fallback
}
const say = (m: string) => {
  error.value = ''
  showToast(m)
}

async function load() {
  error.value ||= takeErrorFromUrl()
  try {
    me.value = (await api<{ user: Me }>('GET', '/api/me')).user
    linked.value = await api<Linked[]>('GET', '/api/auth/list-accounts')
    methods.value = await loadMethods()
    listed.value = true
    const policy = await api<{ minLength: number }>('GET', '/api/password-policy').catch(() => null)
    if (policy) minLength.value = policy.minLength
  } catch (e) {
    fail(e, t('account.loadFailed'))
  }
}
onMounted(load)
onActivated(load)

const hasPassword = () => linked.value.some((a) => a.providerId === 'credential')
const passwordOn = () => methods.value.some((m) => m.id === 'password')
const linkable = () =>
  methods.value.filter(
    (m) => m.id !== 'password' && !linked.value.some((a) => a.providerId === m.id),
  )
const nameOf = (id: string) => methods.value.find((m) => m.id === id)?.name ?? providerName(id)
const fmt = (at: string) => new Date(at).toLocaleDateString('ko-KR', { dateStyle: 'medium' })

async function link(provider: string) {
  error.value = ''
  busy.value = true
  try {
    // Back to this tab (spec 012 S-5).
    await startSocial(provider, `${window.location.origin}/settings/security`, true)
  } catch (e) {
    busy.value = false
    fail(e, t('account.linkFailed'))
  }
}
const unlinking = ref<Linked | null>(null)
function askUnlink(a: Linked) {
  if (linked.value.length <= 1) return (error.value = t('account.lastMethod'))
  unlinking.value = a
}
async function unlink() {
  const a = unlinking.value
  if (!a) return
  if (linked.value.length <= 1) {
    unlinking.value = null
    return (error.value = t('account.lastMethod'))
  }
  error.value = ''
  busy.value = true
  try {
    await api('POST', '/api/auth/unlink-account', { accountId: a.id })
    unlinking.value = null
    say(t('account.unlinked'))
    await load()
  } catch (e) {
    unlinking.value = null
    fail(e, t('account.unlinkFailed'))
  } finally {
    busy.value = false
  }
}

async function changePassword() {
  error.value = ''
  if (pw.value.next.length < minLength.value)
    return (error.value = t('security.pwShort', { min: minLength.value }))
  if (pw.value.next !== pw.value.again) return (error.value = t('account.pwMismatch'))
  busy.value = true
  try {
    await api('POST', '/api/auth/change-password', {
      currentPassword: pw.value.current,
      newPassword: pw.value.next,
      revokeOtherSessions: true,
    })
    pw.value = { current: '', next: '', again: '' }
    made.value = ''
    say(t('account.pwChanged'))
  } catch (e) {
    fail(e, t('account.pwFailed'))
  } finally {
    busy.value = false
  }
}

// ── adding a password to an account that signs in externally only (spec 016 S-5) ──
const np = ref({ next: '', again: '' })
/** The server said the session is more than a day old: sign in again first. */
const reauth = ref(false)
async function addPassword() {
  error.value = ''
  reauth.value = false
  if (np.value.next.length < minLength.value)
    return (error.value = t('security.pwShort', { min: minLength.value }))
  if (np.value.next !== np.value.again) return (error.value = t('account.pwMismatch'))
  busy.value = true
  try {
    await api('POST', '/api/account/password', { newPassword: np.value.next })
    np.value = { next: '', again: '' }
    made.value = ''
    say(t('account.pwAdded'))
    await load()
  } catch (e) {
    if (e instanceof ApiError && e.status === 403) reauth.value = true
    fail(e, t('account.addPwFailed'))
  } finally {
    busy.value = false
  }
}
function generateNew() {
  made.value = generatePassword()
  np.value = { next: made.value, again: made.value }
}
function generate() {
  made.value = generatePassword()
  pw.value = { ...pw.value, next: made.value, again: made.value }
}
const signInAgain = () => authClient.signOut()
</script>

<template>
  <div class="flex flex-col gap-4">
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >

    <section
      v-if="me"
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="my-info"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">{{ t('account.myInfo') }}</h2>
        <OpenLink
          v-if="me.role === 'admin'"
          to="/admin"
          :name="t('shell.pages.admin')"
        />
      </div>
      <KvList
        :items="[
          { k: t('login.email'), v: me.email },
          { k: t('account.name'), v: me.name },
          {
            k: t('account.role'),
            v: me.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser'),
          },
        ]"
      />
    </section>

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="my-methods"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ t('account.methods') }}<HelpButton :text="t('account.lede')" />
        </h2>
      </div>
      <ul class="setlist m-0 flex list-none flex-col p-0">
        <li
          class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
          v-for="a in linked"
          :key="a.id"
        >
          <IconTile
            icon="shield"
            tone="none"
          />
          <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ nameOf(a.providerId) }}</b
            ><small class="text-12 wrap-anywhere text-ink-3 tabular-nums">{{
              t('account.since', { date: fmt(a.createdAt) })
            }}</small></span
          >
          <Button
            sm
            :disabled="busy || linked.length <= 1"
            @click="askUnlink(a)"
            >{{ t('account.unlink') }}</Button
          >
        </li>
      </ul>
      <span
        v-if="linkable().length"
        class="flex flex-wrap items-center gap-1.5"
      >
        <Button
          v-for="m in linkable()"
          :key="m.id"
          sm
          icon="link"
          :disabled="busy"
          @click="link(m.id)"
          >{{ t('account.link', { name: m.name }) }}</Button
        >
      </span>
    </section>

    <form
      v-if="listed && !hasPassword() && me"
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      :aria-label="t('account.addPw')"
      data-testid="add-password"
      @submit.prevent="addPassword"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">{{ t('account.addPw') }}</h2>
      </div>
      <span class="text-12 text-ink-3">{{
        passwordOn() ? t('account.addPwNote', { email: me.email }) : t('account.addPwOff')
      }}</span>
      <Field
        v-slot="{ id }"
        :label="t('account.newPw')"
        :hint="t('security.minLine', { min: minLength })"
      >
        <div class="setline flex items-center gap-2">
          <PasswordInput
            :id="id"
            v-model="np.next"
            autocomplete="new-password"
            required
          /><Button
            :disabled="!passwordOn()"
            @click="generateNew"
            >{{ t('security.generate') }}</Button
          >
        </div>
      </Field>
      <div
        data-testid="field"
        v-if="made && np.next === made"
        class="fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-12 font-semibold text-label"
          >{{ t('security.generated') }}</span
        ><CopyRow
          :value="made"
          :label="t('security.copy')"
          :what="t('security.generated')"
        /><span class="text-12 text-ink-3">{{ t('security.generatedNote') }}</span>
      </div>
      <Field
        v-slot="{ id }"
        :label="t('account.newPwAgain')"
        ><PasswordInput
          :id="id"
          v-model="np.again"
          autocomplete="new-password"
          required
      /></Field>
      <span v-if="reauth"
        ><Button
          sm
          @click="signInAgain"
          >{{ t('account.signInAgain') }}</Button
        ></span
      >
      <div class="flex flex-wrap items-center gap-2 border-t border-t-line pt-3">
        <span class="min-w-0 grow" /><Button
          sm
          kind="pri"
          type="submit"
          :disabled="busy || !passwordOn()"
          >{{ t('account.addPwSubmit') }}</Button
        >
      </div>
    </form>

    <form
      v-if="hasPassword() && passwordOn()"
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      :aria-label="t('account.changePw')"
      data-testid="change-password"
      @submit.prevent="changePassword"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">{{ t('account.changePw') }}</h2>
      </div>
      <Field
        v-slot="{ id }"
        :label="t('account.currentPw')"
        ><PasswordInput
          :id="id"
          v-model="pw.current"
          autocomplete="current-password"
          required
      /></Field>
      <Field
        v-slot="{ id }"
        :label="t('account.newPw')"
        :hint="t('security.minLine', { min: minLength })"
      >
        <div class="setline flex items-center gap-2">
          <PasswordInput
            :id="id"
            v-model="pw.next"
            autocomplete="new-password"
            required
          /><Button @click="generate">{{ t('security.generate') }}</Button>
        </div>
      </Field>
      <div
        data-testid="field"
        v-if="made && pw.next === made"
        class="fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-12 font-semibold text-label"
          >{{ t('security.generated') }}</span
        ><CopyRow
          :value="made"
          :label="t('security.copy')"
          :what="t('security.generated')"
        /><span class="text-12 text-ink-3">{{ t('security.generatedNote') }}</span>
      </div>
      <Field
        v-slot="{ id }"
        :label="t('account.newPwAgain')"
        ><PasswordInput
          :id="id"
          v-model="pw.again"
          autocomplete="new-password"
          required
      /></Field>
      <div class="flex flex-wrap items-center gap-2 border-t border-t-line pt-3">
        <span class="min-w-0 grow" /><Button
          sm
          kind="pri"
          type="submit"
          :disabled="busy"
          >{{ t('account.change') }}</Button
        >
      </div>
    </form>

    <SessionsCard />

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="two-factor"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">{{ t('settings.d22.twoFactor') }}</h2>
        <Pill>{{ t('shell.soon') }}</Pill>
      </div>
      <div
        class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
      >
        <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ t('settings.d22.twoFactorApp') }}</b
          ><small class="text-12 wrap-anywhere text-ink-3">{{
            t('settings.d22.twoFactorDesc')
          }}</small></span
        ><SoonButton sm>{{ t('settings.d22.turnOn') }}</SoonButton>
      </div>
    </section>

    <Dialog
      v-if="unlinking"
      :title="t('account.confirmUnlink', { name: nameOf(unlinking.providerId) })"
      :width="480"
      @close="unlinking = null"
    >
      <Note>{{ t('settings.d22.unlinkNote') }}</Note>
      <template #foot>
        <span class="grow" />
        <Button
          sm
          kind="ghost"
          @click="unlinking = null"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          sm
          kind="bad"
          :disabled="busy"
          data-testid="unlink-ok"
          @click="unlink"
          >{{ t('account.unlink') }}</Button
        >
      </template>
    </Dialog>
  </div>
</template>
