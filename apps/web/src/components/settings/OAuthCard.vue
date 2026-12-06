<script setup lang="ts">
// 설정 › AI·연동 › OAuth 연결 (spec 015 S-10; spec 022: the design's card). The apps the user connected with OAuth, their
// permission, when they were connected and last used, and 연결 끊기 — asked first (GET / DELETE /api/oauth-apps;
// disconnecting refuses the app's token at once). When OAuth is off on this server, says so. The design's 토큰 유효 기간
// and 허용한 리디렉션 주소 have no feature yet (the lifetime is fixed, clients register themselves): shown, 준비 중.
// "새 연결은 매번 승인" is not built: the consent screen always runs.
import { onActivated, onMounted, ref } from 'vue'

import { lang, t, type MessageKey } from '../../i18n'
import { api, ApiError } from '../../lib/api'
import { sessionScope } from '../../lib/store'
import { showToast } from '../../lib/toast'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconTile from '../ui/IconTile.vue'
import Note from '../ui/Note.vue'
import Pill from '../ui/Pill.vue'
import SoonButton from '../ui/SoonButton.vue'

type Scope = 'allot:read' | 'allot:propose' | 'allot:apply'
interface App {
  clientId: string
  name: string
  scope: Scope | null
  connectedAt: string
  lastUsedAt: string | null
}
const SCOPE: Record<Scope, MessageKey> = {
  'allot:read': 'oauth.apps.read',
  'allot:propose': 'oauth.apps.propose',
  'allot:apply': 'oauth.apps.apply',
}
const apps = ref<App[]>([])
const enabled = ref(false)
const loaded = ref(false)
const error = ref('')
const busy = ref(false)
const asking = ref<App | null>(null)

const loc = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
const day = (at: string) => new Date(at).toLocaleDateString(loc(), { dateStyle: 'medium' })
const used = (at: string | null) =>
  at
    ? new Date(at).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' })
    : t('oauth.apps.neverUsed')
const scopeText = (s: Scope | null) => (s ? t(SCOPE[s]) : '—')

async function load() {
  const scope = sessionScope()
  try {
    const r = await api<{ enabled: boolean; apps: App[] }>('GET', '/api/oauth-apps')
    if (!scope.alive()) return
    apps.value = r.apps
    enabled.value = r.enabled
    loaded.value = true
  } catch (e) {
    if (scope.alive()) error.value = e instanceof ApiError ? e.message : t('oauth.apps.failed')
  }
}
onMounted(load)
onActivated(load)

async function disconnect() {
  const app = asking.value
  if (!app) return
  busy.value = true
  error.value = ''
  try {
    await api('DELETE', `/api/oauth-apps/${encodeURIComponent(app.clientId)}`)
    showToast(t('oauth.apps.disconnected', { name: app.name }))
    asking.value = null
    await load()
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : t('oauth.apps.failed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    data-scard
    class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="oauth-apps"
  >
    <div
      data-testid="sch"
      data-sch
      class="group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <span class="flex flex-wrap items-center gap-2"
        ><h2 class="m-0 text-15 font-bold">
          {{ t('settings.d22.oauthTitle')
          }}<HelpButton :text="`${t('oauth.apps.intro')}\n${t('settings.d22.oauthSub')}`" />
        </h2>
        <Pill tone="brand">{{ t('settings.d22.recommended') }}</Pill></span
      >
    </div>
    <span
      v-if="!enabled"
      class="text-12 text-ink-3"
      >{{ t('oauth.apps.off') }}</span
    >
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <ul
      v-if="apps.length"
      class="m-0 flex list-none flex-col p-0"
    >
      <li
        class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
        v-for="a in apps"
        :key="a.clientId"
      >
        <IconTile
          icon="sparkles"
          tone="none"
        />
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ a.name }}
            <Pill :tone="a.scope === 'allot:read' ? 'none' : 'in'">{{
              scopeText(a.scope)
            }}</Pill></b
          >
          <small class="text-12 wrap-anywhere text-ink-3"
            >{{ t('oauth.apps.colConnected') }} {{ day(a.connectedAt) }} ·
            {{ t('oauth.apps.colLastUsed') }} {{ used(a.lastUsedAt) }}</small
          ></span
        >
        <Button
          sm
          :disabled="busy"
          :aria-label="t('oauth.apps.disconnectLabel', { name: a.name })"
          @click="asking = a"
          >{{ t('settings.d22.disconnect') }}</Button
        >
      </li>
    </ul>
    <span
      v-else-if="loaded"
      class="text-12 text-ink-3"
      >{{ t('oauth.apps.none') }}</span
    >
    <div
      data-setsub
      class="group/setsub flex flex-col border-t border-t-line pt-1"
    >
      <div
        data-setsrow
        class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [[data-setsrow]+&]:group-data-setsub/setsub:border-t [[data-setsrow]+&]:group-data-setsub/setsub:border-t-line"
      >
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ t('settings.d22.tokenLife') }}</b
          ><small class="text-12 wrap-anywhere text-ink-3">{{
            t('settings.d22.tokenLifeNow')
          }}</small></span
        ><SoonButton sm>{{ t('settings.d22.change') }}</SoonButton>
      </div>
      <div
        data-setsrow
        class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [[data-setsrow]+&]:group-data-setsub/setsub:border-t [[data-setsrow]+&]:group-data-setsub/setsub:border-t-line"
      >
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ t('settings.d22.redirects') }}</b
          ><small class="text-12 wrap-anywhere text-ink-3">{{
            t('settings.d22.redirectsNow')
          }}</small></span
        ><SoonButton
          sm
          icon="plus"
          >{{ t('settings.d22.addRedirect') }}</SoonButton
        >
      </div>
    </div>
  </section>
  <Dialog
    v-if="asking"
    :title="t('oauth.apps.confirmTitle', { name: asking.name })"
    :width="480"
    @close="asking = null"
  >
    <Note>{{ t('oauth.apps.confirmBody') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="asking = null"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        data-testid="oauth-disconnect"
        @click="disconnect"
        >{{ t('oauth.apps.disconnect') }}</Button
      >
    </template>
  </Dialog>
</template>
