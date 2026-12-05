<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'

import {
  ADMISSION,
  TITLE,
  type OAuthSwitch,
  type Provider,
  type PwPolicy,
  type User,
} from '../components/admin/admin'
import ProviderDialog from '../components/admin/ProviderDialog.vue'
import UserDialog from '../components/admin/UserDialog.vue'
import Button from '../components/ui/Button.vue'
import Dialog from '../components/ui/Dialog.vue'
import Ell from '../components/ui/Ell.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import IconTile from '../components/ui/IconTile.vue'
import Note from '../components/ui/Note.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import PageHead from '../components/ui/PageHead.vue'
import Pill from '../components/ui/Pill.vue'
// 관리 (spec 006 S-3, S-8; spec 022 R-4: the design's look). Admins only (the menu shows it to them; the server checks
// every action again). Accounts and login methods only: nobody's financial data is shown or reachable here. Tabs:
// 사용자 (the accounts: e-mail, name, role, status, how they came in, when; 계정 만들기; each one's manage dialog),
// 로그인 방식 (password with its policy and login locks, OIDC, GitHub, Google; the OAuth switch), API 키 (may a key have
// no expiry) and 서버 (the design's server, backup, devices and log cards: no feature yet, 준비 중). Every call is the
// one the screen before made.
import RowActions from '../components/ui/RowActions.vue'
import SoonButton from '../components/ui/SoonButton.vue'
import Switch from '../components/ui/Switch.vue'
import Tabs from '../components/ui/Tabs.vue'
import { lang, t, type MessageKey } from '../i18n'
import { ApiError, api } from '../lib/api'
import { vEll } from '../lib/ell'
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
const STATUS = (u: User) =>
  u.banned
    ? t('admin.statusBanned')
    : u.status === 'pending'
      ? t('admin.statusPending')
      : t('admin.statusActive')
const statusTone = (u: User) =>
  u.banned ? ('none' as const) : u.status === 'pending' ? ('warn' as const) : ('in' as const)
const summary = computed(() => {
  const n = users.value
  const banned = n.filter((u) => u.banned).length
  const waiting = n.filter((u) => u.status === 'pending' && !u.banned).length
  return (
    t('admin.summary', { n: n.length, active: n.length - banned - waiting, waiting }) +
    (banned ? ` · ${t('admin.summaryBanned', { n: banned })}` : '')
  )
})
const fmt = (at: string) =>
  new Date(at).toLocaleDateString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
    dateStyle: 'medium',
  })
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
const SIGNUP = (id: string) => t(`admin.signup.${id}` as MessageKey)
const provEdit = ref<Provider | null>(null)
const provPill = (p: Provider) =>
  p.usable
    ? { tone: 'in' as const, text: t('common.on') }
    : p.values.enabled
      ? { tone: 'warn' as const, text: t('admin.onUnusable') }
      : { tone: 'none' as const, text: t('common.off') }
const PROV_ICON = { password: 'lock', oidc: 'key', github: 'user', google: 'globe' } as const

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
const oauthPill = computed(() =>
  !oauth.value
    ? null
    : oauth.value.enabled && oauth.value.possible
      ? { tone: 'in' as const, text: t('common.on') }
      : oauth.value.enabled
        ? { tone: 'warn' as const, text: t('admin.onUnusable') }
        : { tone: 'none' as const, text: t('common.off') },
)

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

    <template v-if="tab === 'users'">
      <section
        class="scard admtbl flex min-w-0 flex-col gap-0 overflow-visible rounded-card border border-line bg-card p-0"
        data-testid="admin-users"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2 px-5 py-4 max-[760px]:px-4 max-[760px]:py-3.5"
        >
          <h2 class="m-0 text-15 font-bold">{{ t('admin.accounts') }}</h2>
          <span class="text-12 text-ink-3">{{ summary }}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="tbl phc w-full border-collapse text-14 max-[760px]:block">
            <thead class="max-[760px]:hidden">
              <tr
                class="max-[760px]:flex max-[760px]:flex-wrap max-[760px]:items-center max-[760px]:gap-x-3.5 max-[760px]:gap-y-1 max-[760px]:border-b max-[760px]:border-b-pale max-[760px]:px-3.5 max-[760px]:py-3 max-[760px]:after:order-1 max-[760px]:after:h-0 max-[760px]:after:[flex-basis:100%] max-[760px]:last:[border-bottom:0]"
              >
                <th
                  class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  scope="col"
                >
                  {{ t('login.email') }}
                </th>
                <th
                  scope="col"
                  class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ t('admin.name') }}
                </th>
                <th
                  scope="col"
                  class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ t('admin.role') }}
                </th>
                <th
                  scope="col"
                  class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ t('admin.status') }}
                </th>
                <th
                  scope="col"
                  class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ t('admin.admissionCol') }}
                </th>
                <th
                  scope="col"
                  class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ t('admin.createdCol') }}
                </th>
                <th
                  scope="col"
                  class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  <span
                    class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
                    >{{ t('admin.manage') }}</span
                  >
                </th>
              </tr>
            </thead>
            <tbody class="max-[760px]:block">
              <tr
                class="max-[760px]:flex max-[760px]:flex-wrap max-[760px]:items-center max-[760px]:gap-x-3.5 max-[760px]:gap-y-1 max-[760px]:border-b max-[760px]:border-b-pale max-[760px]:px-3.5 max-[760px]:py-3 max-[760px]:after:order-1 max-[760px]:after:h-0 max-[760px]:after:[flex-basis:100%] max-[760px]:last:[border-bottom:0]"
                v-for="u in users"
                :key="u.id"
                :data-user="u.email"
              >
                <td
                  class="nmc w-full max-w-0 border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:block max-[760px]:w-auto max-[760px]:max-w-none max-[760px]:min-w-0 max-[760px]:[flex:1_1_0] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  <span class="hrow flex flex-nowrap! flex-wrap items-center gap-1.5! gap-2.5"
                    ><b
                      data-testid="nm"
                      v-ell
                      class="nm block max-w-full min-w-0 overflow-hidden font-semibold wrap-anywhere break-keep text-ellipsis whitespace-nowrap"
                      >{{ u.email }}</b
                    ><small
                      v-if="u.id === meId"
                      class="flex-none text-12 text-ink-3"
                      >{{ t('admin.me') }}</small
                    ></span
                  >
                </td>
                <td
                  class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 max-[760px]:data-[l]:flex max-[760px]:data-[l]:min-w-0 max-[760px]:data-[l]:items-baseline max-[760px]:[&:not(:empty)]:data-[l]:before:mr-1.5 max-[760px]:[&:not(:empty)]:data-[l]:before:text-12 max-[760px]:[&:not(:empty)]:data-[l]:before:font-semibold max-[760px]:[&:not(:empty)]:data-[l]:before:text-ink-3 max-[760px]:[&:not(:empty)]:data-[l]:before:content-[attr(data-l)]"
                  :data-l="t('admin.name')"
                >
                  <Ell
                    :text="u.name"
                    class="max-w-40!"
                  />
                </td>
                <td
                  class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  <Pill :tone="u.role === 'admin' ? 'brand' : 'none'">{{
                    u.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser')
                  }}</Pill>
                </td>
                <td
                  class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  <Pill :tone="statusTone(u)">{{ STATUS(u) }}</Pill>
                </td>
                <td
                  class="border-b border-b-pale px-4 py-3 align-middle text-12 whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ ADMISSION(u.admission) }}
                </td>
                <td
                  class="border-b border-b-pale px-4 py-3 align-middle text-12 whitespace-nowrap text-ink-3 tabular-nums first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ fmt(u.createdAt) }}
                </td>
                <td
                  class="r act border-b border-b-pale px-4 py-3 text-right align-middle first:pl-5 last:pr-5 max-[760px]:ml-auto max-[760px]:block max-[760px]:flex-none max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  <RowActions
                    :items="[
                      {
                        icon: 'sliders',
                        label: t('admin.manageLabel', { email: u.email }),
                        tip: t('admin.manage'),
                        onClick: () => (userEdit = { user: u }),
                      },
                    ]"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <template v-else-if="tab === 'methods'">
      <div
        class="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_420px),_1fr))] items-start gap-5"
      >
        <section
          v-for="p in providers"
          :key="p.id"
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          :data-provider="p.id"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <span class="flex flex-wrap items-center gap-2"
              ><IconTile
                :icon="PROV_ICON[p.id]"
                tone="none"
                size="sm"
              />
              <h2 class="m-0 text-15 font-bold">
                {{ TITLE(p.id)
                }}<span
                  v-if="p.id === 'oidc' && p.values.name !== 'OIDC'"
                  class="text-12 text-ink-3"
                >
                  · {{ p.values.name }}</span
                >
              </h2></span
            ><Pill :tone="provPill(p).tone">{{ provPill(p).text }}</Pill>
          </div>
          <span class="text-12 text-ink-3">{{
            p.id === 'password'
              ? t('admin.pwPolicyHint')
              : t('admin.signupIs', { how: SIGNUP(p.values.signup) })
          }}</span>
          <Note
            v-if="p.problem"
            warn
            >{{ p.problem }}</Note
          >
          <span
            v-if="Object.values(p.source).includes('env')"
            class="text-12 text-ink-3"
            >{{ t('admin.someEnv') }}</span
          >
          <span
            ><Button
              sm
              icon="sliders"
              :aria-label="t('admin.configLabel', { name: TITLE(p.id) })"
              @click="provEdit = p"
              >{{ t('admin.config') }}</Button
            ></span
          >
        </section>
      </div>
      <section
        v-if="oauth"
        class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        data-testid="admin-oauth"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h2 class="m-0 text-15 font-bold">{{ t('oauth.admin.title') }}</h2>
          <Pill
            v-if="oauthPill"
            :tone="oauthPill.tone"
            >{{ oauthPill.text }}</Pill
          >
        </div>
        <div
          class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
        >
          <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ t('oauth.admin.label') }}</b
            ><small class="text-12 wrap-anywhere text-ink-3">{{
              t('oauth.admin.desc')
            }}</small></span
          >
          <Switch
            v-model="oauthOn"
            :label="t('oauth.admin.label')"
            :disabled="oauth.locked || busy"
          />
        </div>
        <Note
          v-if="!oauth.possible"
          warn
          >{{ t('oauth.admin.impossible') }}</Note
        >
        <span
          v-if="oauth.locked"
          class="text-12 text-ink-3"
          >{{ t('admin.envLocked', { env: 'ALLOT_OAUTH_ENABLED' }) }}</span
        >
      </section>
    </template>

    <template v-else-if="tab === 'keys'">
      <section
        class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        data-testid="admin-keys"
      >
        <div
          data-testid="sch"
          class="sch flex flex-wrap items-baseline justify-between gap-2"
        >
          <h2 class="m-0 text-15 font-bold">
            {{ t('admin.noExpiryTitle') }}<HelpButton :text="t('admin.noExpiryNote')" />
          </h2>
          <Pill
            v-if="keyPolicy"
            :tone="keyPolicy.noExpiry ? 'warn' : 'none'"
            >{{ keyPolicy.noExpiry ? t('admin.allowed') : t('admin.notAllowed') }}</Pill
          >
        </div>
        <div
          v-if="keyPolicy"
          class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
        >
          <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ t('admin.noExpiryLabel') }}</b
            ><small class="text-12 wrap-anywhere text-ink-3">{{
              t('admin.noExpiryDesc')
            }}</small></span
          >
          <Switch
            v-model="noExpiry"
            :label="t('admin.noExpiryLabel')"
            :disabled="keyPolicy.locked || busy"
          />
        </div>
        <span
          v-if="keyPolicy?.locked"
          class="text-12 text-ink-3"
          >{{ t('admin.envLocked', { env: 'ALLOT_API_KEY_NO_EXPIRY' }) }}</span
        >
      </section>
    </template>

    <template v-else>
      <div
        class="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_420px),_1fr))] items-start gap-5"
        data-testid="admin-server"
      >
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <span class="flex flex-wrap items-center gap-2"
              ><IconTile
                icon="server"
                tone="none"
                size="sm" />
              <h2 class="m-0 text-15 font-bold">
                {{ t('admin.d22.server')
                }}<HelpButton :text="t('admin.d22.serverDesc')" /></h2></span
            ><Pill>{{ t('shell.soon') }}</Pill>
          </div>
          <span class="flex flex-wrap items-center gap-1.5"
            ><SoonButton sm>{{ t('admin.d22.changes') }}</SoonButton
            ><SoonButton
              sm
              icon="download"
              >{{ t('admin.d22.update') }}</SoonButton
            ></span
          >
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <span class="flex flex-wrap items-center gap-2"
              ><IconTile
                icon="layers"
                tone="none"
                size="sm" />
              <h2 class="m-0 text-15 font-bold">
                {{ t('admin.d22.backup')
                }}<HelpButton :text="t('admin.d22.backupDesc')" /></h2></span
            ><Pill>{{ t('shell.soon') }}</Pill>
          </div>
          <div
            class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
          >
            <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
              ><b
                class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
                >{{ t('admin.d22.autoBackup') }}</b
              ><small class="text-12 wrap-anywhere text-ink-3">{{ t('shell.soon') }}</small></span
            ><Switch
              :model-value="false"
              disabled
              :label="`${t('admin.d22.autoBackup')} · ${t('shell.soon')}`"
            />
          </div>
          <span class="flex flex-wrap items-center gap-1.5"
            ><SoonButton
              sm
              icon="download"
              >{{ t('admin.d22.backupNow') }}</SoonButton
            ><SoonButton
              sm
              icon="upload"
              >{{ t('admin.d22.restore') }}</SoonButton
            ></span
          >
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <span class="flex flex-wrap items-center gap-2"
              ><IconTile
                icon="shield"
                tone="none"
                size="sm" />
              <h2 class="m-0 text-15 font-bold">
                {{ t('admin.d22.security')
                }}<HelpButton :text="t('admin.d22.securityDesc')" /></h2></span
            ><OpenLink
              to="/settings/security"
              :name="t('admin.d22.mySecurity')"
            />
          </div>
          <div
            class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
          >
            <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
              ><b
                class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
                >{{ t('settings.d22.twoFactor') }}</b
              ><small class="text-12 wrap-anywhere text-ink-3">{{ t('shell.soon') }}</small></span
            ><Pill>{{ t('shell.soon') }}</Pill>
          </div>
        </section>
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <div
            data-testid="sch"
            class="sch flex flex-wrap items-baseline justify-between gap-2"
          >
            <span class="flex flex-wrap items-center gap-2"
              ><IconTile
                icon="file"
                tone="none"
                size="sm" />
              <h2 class="m-0 text-15 font-bold">
                {{ t('admin.d22.logs') }}<HelpButton :text="t('admin.d22.logsDesc')" /></h2></span
            ><Pill>{{ t('shell.soon') }}</Pill>
          </div>
          <span class="flex flex-wrap items-center gap-1.5"
            ><SoonButton
              sm
              icon="download"
              >{{ t('admin.d22.logsDownload') }}</SoonButton
            ></span
          >
        </section>
      </div>
    </template>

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

    <Dialog
      v-if="askKeysOff"
      :title="t('admin.noExpiryLabel')"
      :width="480"
      @close="askKeysOff = false"
    >
      <Note warn>{{ t('admin.confirmOff') }}</Note>
      <template #foot
        ><span class="grow" /><Button
          sm
          kind="ghost"
          @click="askKeysOff = false"
          >{{ t('common.cancel') }}</Button
        ><Button
          sm
          kind="danger"
          :disabled="busy"
          data-testid="keys-off-ok"
          @click="setNoExpiry(false)"
          >{{ t('admin.turnOff') }}</Button
        ></template
      >
    </Dialog>
    <Dialog
      v-if="askOAuthOff"
      :title="t('oauth.admin.title')"
      :width="480"
      @close="askOAuthOff = false"
    >
      <Note warn>{{ t('oauth.admin.confirmOff') }}</Note>
      <template #foot
        ><span class="grow" /><Button
          sm
          kind="ghost"
          @click="askOAuthOff = false"
          >{{ t('common.cancel') }}</Button
        ><Button
          sm
          kind="danger"
          :disabled="busy"
          data-testid="oauth-off-ok"
          @click="setOAuth(false)"
          >{{ t('admin.turnOff') }}</Button
        ></template
      >
    </Dialog>
  </main>
</template>
