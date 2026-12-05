<script setup lang="ts">
// Sign-in (the board's login card, NextSystem 틀 · 화면 부품 > 로그인 카드): email and password, the sign-in methods
// the server offers, and the error. The logic is the one the old screen had (spec 006, spec 013 A-37).
import { onMounted, ref } from 'vue'

import Icon from '../components/ui/Icon.vue'
import LoginCard from '../components/ui/LoginCard.vue'
import PasswordInput from '../components/ui/PasswordInput.vue'
import { lang, t } from '../i18n'
import { authClient } from '../lib/auth-client'
import { loadMethods, startSocial, takeErrorFromUrl, type Method } from '../lib/auth-ui'

/** Opened by a mobile app (#app-login): after signing in, the browser goes back to the app. */
defineProps<{ appReturn?: boolean }>()

const version = __APP_VERSION__
const email = ref('')
const password = ref('')
const err = ref('')
const busy = ref(false)
const methods = ref<Method[] | null>(null)
const hasPassword = () => methods.value?.some((m) => m.id === 'password') ?? false
const externals = () => (methods.value ?? []).filter((m) => m.id !== 'password')

onMounted(async () => {
  err.value = takeErrorFromUrl()
  methods.value = await loadMethods()
})

async function submit() {
  err.value = ''
  busy.value = true
  // The language goes along so a lockout answer (spec 013 A-37) comes in the screen's language.
  const { error } = await authClient.signIn.email(
    { email: email.value.trim(), password: password.value },
    { headers: { 'accept-language': lang.value } },
  )
  busy.value = false
  if (!error) return
  err.value =
    // spec 013 A-37: the server's lockout answer names the minutes left, the same for any email.
    error.code === 'LOGIN_LOCKED' && error.message
      ? error.message
      : error.status === 429
        ? t('login.tooMany')
        : error.status === 401
          ? t('login.wrong')
          : error.code === 'BANNED_USER'
            ? t('login.banned')
            : error.code === 'PENDING_APPROVAL'
              ? t('login.pending')
              : t('login.failed')
}

async function social(id: string) {
  err.value = ''
  busy.value = true
  try {
    // Back to this very address (keeps #app-login for a mobile app).
    await startSocial(id, window.location.href)
  } catch (e) {
    busy.value = false
    err.value = (e as Error).message
  }
}
</script>

<template>
  <div class="lg">
    <main class="lgm">
      <LoginCard
        :title="t('login.title')"
        :tagline="t('login.tagline')"
        title-id="l-t"
      >
        <p
          v-if="appReturn"
          class="lnote"
        >
          <Icon name="phone" />{{ t('login.returnNote') }}
        </p>
        <p
          v-if="methods === null"
          class="lnote"
        >
          {{ t('common.loading') }}
        </p>
        <form
          v-if="hasPassword()"
          style="display: contents"
          @submit.prevent="submit"
        >
          <div class="fld">
            <label
              class="lbl"
              for="l-email"
              >{{ t('login.email') }}</label
            ><input
              id="l-email"
              v-model="email"
              class="in"
              type="email"
              autocomplete="username"
              required
            />
          </div>
          <div class="fld">
            <label
              class="lbl"
              for="l-pw"
              >{{ t('login.password') }}</label
            ><PasswordInput
              id="l-pw"
              v-model="password"
              autocomplete="current-password"
              required
            />
          </div>
          <button
            class="btn pri"
            type="submit"
            :disabled="busy"
          >
            <Icon name="login" />{{ busy ? t('login.submitting') : t('login.submit') }}
          </button>
        </form>
        <p
          v-if="hasPassword() && externals().length"
          class="lor"
          aria-hidden="true"
        >
          {{ t('login.or') }}
        </p>
        <div
          v-if="externals().length"
          class="lext"
        >
          <button
            v-for="m in externals()"
            :key="m.id"
            class="btn"
            type="button"
            :disabled="busy"
            @click="social(m.id)"
          >
            {{ t('login.with', { name: m.name }) }}
          </button>
        </div>
        <p
          v-if="methods !== null && !methods.length"
          class="lerr"
          role="alert"
        >
          <Icon name="alert" /><span>{{ t('login.noMethods') }}</span>
        </p>
        <p
          v-if="err"
          class="lerr"
          role="alert"
        >
          <Icon name="alert" /><span>{{ err }}</span>
        </p>
      </LoginCard>
    </main>
    <footer class="lfoot">
      <span
        ><b>Allot</b> <span class="mono">v{{ version }}</span> ·
        {{ t('shell.footerTagline') }}</span
      >
      <span>{{ t('shell.dataNote') }}</span>
    </footer>
  </div>
</template>
