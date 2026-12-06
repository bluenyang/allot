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
  <div class="flex min-h-[100vh] max-w-full min-w-0 [flex:1_1_100%] flex-col">
    <main
      class="flex max-w-full min-w-0 flex-1 items-start justify-center px-4 pt-22 pb-10 max-[760px]:items-start max-[760px]:gap-4! max-[760px]:p-4!"
    >
      <LoginCard
        :title="t('login.title')"
        :tagline="t('login.tagline')"
        title-id="l-t"
      >
        <p
          v-if="appReturn"
          class="m-0 flex items-center gap-2 rounded-[8px] bg-tile px-3 py-2.5 text-13 text-label"
        >
          <Icon name="phone" />{{ t('login.returnNote') }}
        </p>
        <p
          v-if="methods === null"
          class="m-0 flex items-center gap-2 rounded-[8px] bg-tile px-3 py-2.5 text-13 text-label"
        >
          {{ t('common.loading') }}
        </p>
        <form
          v-if="hasPassword()"
          class="contents"
          @submit.prevent="submit"
        >
          <div
            data-testid="field"
            data-fld
            class="group/fld flex min-w-0 flex-col gap-1.5"
          >
            <label
              data-testid="field-label"
              class="m-0 block text-13 font-semibold text-label"
              for="l-email"
              >{{ t('login.email') }}</label
            ><input
              id="l-email"
              v-model="email"
              class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink"
              type="email"
              autocomplete="username"
              required
            />
          </div>
          <div
            data-testid="field"
            data-fld
            class="group/fld flex min-w-0 flex-col gap-1.5"
          >
            <label
              data-testid="field-label"
              class="m-0 block text-13 font-semibold text-label"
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
            class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-ctl border border-brand bg-brand px-4 py-0 text-15 font-semibold whitespace-nowrap text-on-brand no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [&[disabled]]:cursor-not-allowed [&[disabled]]:opacity-50"
            type="submit"
            :disabled="busy"
          >
            <Icon
              class="h-4 w-4"
              name="login"
            />{{ busy ? t('login.submitting') : t('login.submit') }}
          </button>
        </form>
        <p
          v-if="hasPassword() && externals().length"
          class="m-0 flex items-center gap-2.5 text-12 text-ink-3 before:h-0.25 before:flex-1 before:bg-line after:h-0.25 after:flex-1 after:bg-line"
          aria-hidden="true"
        >
          {{ t('login.or') }}
        </p>
        <div
          v-if="externals().length"
          class="flex flex-col gap-2.5"
        >
          <button
            v-for="m in externals()"
            :key="m.id"
            class="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-ctl border border-line bg-card px-4 py-0 text-15 font-medium whitespace-nowrap text-ink no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [&[disabled]]:cursor-not-allowed [&[disabled]]:opacity-50"
            type="button"
            :disabled="busy"
            @click="social(m.id)"
          >
            {{ t('login.with', { name: m.name }) }}
          </button>
        </div>
        <p
          v-if="methods !== null && !methods.length"
          class="m-0 flex items-start gap-2 rounded-[8px] border border-warn-line bg-warn-box px-3 py-2.5 text-13 text-warn-ink"
          role="alert"
        >
          <Icon name="alert" /><span>{{ t('login.noMethods') }}</span>
        </p>
        <p
          v-if="err"
          class="m-0 flex items-start gap-2 rounded-[8px] border border-warn-line bg-warn-box px-3 py-2.5 text-13 text-warn-ink"
          role="alert"
        >
          <Icon name="alert" /><span>{{ err }}</span>
        </p>
      </LoginCard>
    </main>
    <footer
      class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-none border-t border-t-line bg-card px-8 py-4 text-12 text-ink-3 max-[760px]:flex-col max-[760px]:px-4! max-[760px]:py-3.5! max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    >
      <span
        ><b>Allot</b> <span class="font-['IBM_Plex_Mono',_monospace]">v{{ version }}</span> ·
        {{ t('shell.footerTagline') }}</span
      >
      <span>{{ t('shell.dataNote') }}</span>
    </footer>
  </div>
</template>
