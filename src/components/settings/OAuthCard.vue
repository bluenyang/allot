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
    class="scard"
    data-testid="oauth-apps"
  >
    <div class="sch">
      <span class="setht"
        ><h2>
          {{ t('settings.d22.oauthTitle')
          }}<HelpButton :text="`${t('oauth.apps.intro')}\n${t('settings.d22.oauthSub')}`" />
        </h2>
        <Pill tone="brand">{{ t('settings.d22.recommended') }}</Pill></span
      >
    </div>
    <span
      v-if="!enabled"
      class="hint"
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
      class="setlist"
    >
      <li
        v-for="a in apps"
        :key="a.clientId"
      >
        <IconTile
          icon="sparkles"
          tone="none"
        />
        <span class="setnm"
          ><b
            >{{ a.name }}
            <Pill :tone="a.scope === 'allot:read' ? 'none' : 'in'">{{
              scopeText(a.scope)
            }}</Pill></b
          >
          <small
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
      class="hint"
      >{{ t('oauth.apps.none') }}</span
    >
    <div class="setsub">
      <div class="setsrow">
        <span class="setnm"
          ><b>{{ t('settings.d22.tokenLife') }}</b
          ><small>{{ t('settings.d22.tokenLifeNow') }}</small></span
        ><SoonButton sm>{{ t('settings.d22.change') }}</SoonButton>
      </div>
      <div class="setsrow">
        <span class="setnm"
          ><b>{{ t('settings.d22.redirects') }}</b
          ><small>{{ t('settings.d22.redirectsNow') }}</small></span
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
      <span style="flex-grow: 1" />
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
