<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'

import Note from '../components/ui/Note.vue'
import PageHead from '../components/ui/PageHead.vue'
import Tabs from '../components/ui/Tabs.vue'
// 관리 (spec 006 S-3, S-8; spec 022 R-4: the design's look). Admins only (the menu shows it to them; the server checks
// every action again). Accounts and login methods only: nobody's financial data is shown or reachable here. Tabs:
// 사용자 (the accounts: e-mail, name, role, status, how they came in, when; 계정 만들기; each one's manage dialog),
// 로그인 방식 (password with its policy and login locks, OIDC, GitHub, Google; the OAuth switch), API 키 (may a key have
// no expiry) and 서버 (the design's server, backup, devices and log cards: no feature yet, 준비 중). Every call is the
// one the screen before made.
import type { OAuthSwitch, Provider, PwPolicy, User } from '../features/admin/admin'
import ConfirmOffDialog from '../features/admin/components/ConfirmOffDialog.vue'
import KeysTab from '../features/admin/components/KeysTab.vue'
import MethodsTab from '../features/admin/components/MethodsTab.vue'
import ProviderDialog from '../features/admin/components/ProviderDialog.vue'
import ServerTab from '../features/admin/components/ServerTab.vue'
import UserDialog from '../features/admin/components/UserDialog.vue'
import UsersTab from '../features/admin/components/UsersTab.vue'
import { t } from '../i18n'
import { ApiError, api } from '../lib/api'
import { getKeyPolicy, setKeyPolicy, type KeyPolicy } from '../lib/keys'
import type { Scope } from '../lib/session-guard'
import { sessionScope } from '../lib/store'
import { showToast } from '../lib/toast'

type Tab = 'users' | 'methods' | 'keys' | 'server'
const tab = ref<Tab>('users')
const tabs = computed(() => [
  { id: 'users' as Tab, label: t('admin.tabUsers'), count: users.value.length },
  { id: 'methods' as Tab, label: t('admin.tabMethods') },
  { id: 'keys' as Tab, label: t('settingsAi.apiKey') },
  { id: 'server' as Tab, label: t('admin.d22.tabServer') },
])
const error = ref('')
const busy = ref(false)
const fail = (e: unknown, fallback: string) => {
  error.value = e instanceof ApiError ? e.message : fallback
}
const say = (m: string) => {
  error.value = ''
  showToast(m)
}

// ── users ──
const users = ref<User[]>([])
const meId = ref('')
async function loadUsers(scope?: Scope) {
  const r = await api<{ users: User[] }>(
    'GET',
    '/api/auth/admin/list-users?limit=500&sortBy=createdAt&sortDirection=asc',
  )
  if (!scope || scope.alive()) users.value = r.users
}
const userEdit = ref<{ user: User | null } | null>(null)

// ── password policy (spec 013 S-24, S-26, A-37) ──
const pwPolicy = ref<{ policy: PwPolicy; stored: boolean } | null>(null)
const pwMin = computed(() => pwPolicy.value?.policy.minLength ?? 8)
async function loadPwPolicy() {
  pwPolicy.value = await api<{ policy: PwPolicy; stored: boolean }>(
    'GET',
    '/api/admin/password-policy',
  )
}

// ── login methods ──
const providers = ref<Provider[]>([])
async function loadProviders() {
  providers.value = (await api<{ providers: Provider[] }>('GET', '/api/admin/providers')).providers
}
const provEdit = ref<Provider | null>(null)

// ── API keys (spec 008 S-3): may a key have no expiry date ──
const keyPolicy = ref<KeyPolicy | null>(null)
const askKeysOff = ref(false)
const noExpiry = computed({
  get: () => keyPolicy.value?.noExpiry ?? false,
  set: (next: boolean) => {
    if (!next) askKeysOff.value = true
    else void setNoExpiry(true)
  },
})
async function setNoExpiry(next: boolean) {
  askKeysOff.value = false
  busy.value = true
  error.value = ''
  try {
    keyPolicy.value = await setKeyPolicy(next)
    say(
      next
        ? t('admin.noExpiryOn')
        : t('admin.noExpiryOff') +
            (keyPolicy.value.capped ? ` ${t('admin.capped', { n: keyPolicy.value.capped })}` : ''),
    )
  } catch (err) {
    fail(err, t('admin.saveFailed'))
  } finally {
    busy.value = false
  }
}

// ── external app connections (spec 015 S-10): off by default; env ALLOT_OAUTH_ENABLED locks it ──
const oauth = ref<OAuthSwitch | null>(null)
const askOAuthOff = ref(false)
const oauthOn = computed({
  get: () => oauth.value?.enabled ?? false,
  set: (next: boolean) => {
    if (!next) askOAuthOff.value = true
    else void setOAuth(true)
  },
})
async function setOAuth(next: boolean) {
  askOAuthOff.value = false
  busy.value = true
  error.value = ''
  try {
    oauth.value = await api<OAuthSwitch>('PUT', '/api/admin/oauth', { enabled: next })
    say(next ? t('oauth.admin.on') : t('oauth.admin.offDone'))
  } catch (err) {
    fail(err, t('admin.saveFailed'))
  } finally {
    busy.value = false
  }
}

async function load() {
  try {
    meId.value = (await api<{ user: { id: string } }>('GET', '/api/me')).user.id
    await Promise.all([
      loadUsers(),
      loadProviders(),
      getKeyPolicy().then((p) => {
        keyPolicy.value = p
        return undefined
      }),
      loadPwPolicy(),
      api<OAuthSwitch>('GET', '/api/admin/oauth').then((o) => {
        oauth.value = o
        return undefined
      }),
    ])
  } catch (e) {
    fail(e, t('admin.loadFailed'))
  }
}
onMounted(load)
onActivated(load)
async function userDone(msg: string) {
  const scope = sessionScope()
  await loadUsers(scope).catch(() => undefined)
  if (scope.alive()) say(msg)
}
async function providerDone(msg: string) {
  await Promise.all([loadProviders(), loadPwPolicy()]).catch(() => undefined)
  say(msg)
}
</script>

<template>
  <main
    class="admin mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="admin"
  >
    <PageHead
      :title="t('admin.title')"
      :desc="t('admin.desc')"
      :add="
        tab === 'users'
          ? { label: t('admin.newAccountBtn'), icon: 'user-plus', testid: 'admin-new-user' }
          : tab === 'server'
            ? { label: t('admin.d22.backupNow'), icon: 'download', soon: true }
            : null
      "
      @add="userEdit = { user: null }"
    />
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <Tabs
      v-model="tab"
      :items="tabs"
      :label="t('admin.tabsLabel')"
    />

    <UsersTab
      v-if="tab === 'users'"
      :users="users"
      :me-id="meId"
      @manage="(u) => (userEdit = { user: u })"
    />
    <MethodsTab
      v-else-if="tab === 'methods'"
      v-model:oauth-on="oauthOn"
      :providers="providers"
      :oauth="oauth"
      :busy="busy"
      @config="(p) => (provEdit = p)"
    />
    <KeysTab
      v-else-if="tab === 'keys'"
      v-model:no-expiry="noExpiry"
      :key-policy="keyPolicy"
      :busy="busy"
    />
    <ServerTab v-else />

    <UserDialog
      v-if="userEdit"
      :user="userEdit.user"
      :me-id="meId"
      :users="users"
      :pw-min="pwMin"
      @close="userEdit = null"
      @done="userDone"
    />
    <ProviderDialog
      v-if="provEdit"
      :provider="provEdit"
      :pw-policy="pwPolicy"
      @close="provEdit = null"
      @done="providerDone"
    />

    <ConfirmOffDialog
      v-if="askKeysOff"
      :title="t('admin.noExpiryLabel')"
      :note="t('admin.confirmOff')"
      :busy="busy"
      ok-testid="keys-off-ok"
      @close="askKeysOff = false"
      @confirm="setNoExpiry(false)"
    />
    <ConfirmOffDialog
      v-if="askOAuthOff"
      :title="t('oauth.admin.title')"
      :note="t('oauth.admin.confirmOff')"
      :busy="busy"
      ok-testid="oauth-off-ok"
      @close="askOAuthOff = false"
      @confirm="setOAuth(false)"
    />
  </main>
</template>
