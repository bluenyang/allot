<script setup lang="ts">
// The consent screen of an external app connection (spec 015 S-4, S-5), in the login card of the design (LoginCard):
// which app asks, where it goes back, and one of the three permissions. The authorization endpoint sends the browser
// here with a signed request in the address; the server checks the signature and says which app it is
// (GET /api/oauth-apps/request). Allow or deny goes to Better Auth's /oauth2/consent, which answers with the address to
// go to next. The requests are the ones the screen made before the 0.1.10 rebuild, unchanged.
import { computed, onMounted, ref } from 'vue'

import ChoiceCards from '../components/ui/ChoiceCards.vue'
import Icon from '../components/ui/Icon.vue'
import LoginCard from '../components/ui/LoginCard.vue'
import { t, type MessageKey } from '../i18n'
import { api, ApiError } from '../lib/api'
import { authClient } from '../lib/auth-client'

type Scope = 'allot:read' | 'allot:propose' | 'allot:apply'
interface Request {
  clientId: string
  name: string
  redirectHost: string
  redirectUri: string
  localhostOnly: boolean
  requested: Scope[]
  extra: string[]
}

const SCOPES: Scope[] = ['allot:read', 'allot:propose', 'allot:apply']
const LABEL: Record<Scope, [MessageKey, MessageKey]> = {
  'allot:read': ['oauth.consent.read', 'oauth.consent.readDesc'],
  'allot:propose': ['oauth.consent.propose', 'oauth.consent.proposeDesc'],
  'allot:apply': ['oauth.consent.apply', 'oauth.consent.applyDesc'],
}

const session = authClient.useSession()
const req = ref<Request | null>(null)
const err = ref('')
const busy = ref(false)
const chosen = ref<Scope | null>(null)
const query = window.location.search.replace(/^\?/, '')
const asked = (s: Scope) => req.value?.requested.includes(s) ?? false
const canAllow = computed(() => !!chosen.value && asked(chosen.value) && !busy.value)
// a permission the app did not ask for cannot be chosen (and none while the answer is on its way)
const choices = computed(() =>
  SCOPES.map((s) => ({
    id: s,
    label: t(LABEL[s][0]),
    desc: asked(s) ? t(LABEL[s][1]) : t('oauth.consent.notAsked'),
    off: !asked(s) || busy.value,
  })),
)

onMounted(async () => {
  try {
    req.value = await api<Request>('GET', `/api/oauth-apps/request?q=${encodeURIComponent(query)}`)
    // the narrowest permission the app asked for is the starting choice
    chosen.value = SCOPES.find((s) => req.value!.requested.includes(s)) ?? null
  } catch (e) {
    err.value = e instanceof ApiError ? e.message : t('oauth.consent.failed')
  }
})

function pick(s: Scope) {
  if (asked(s) && !busy.value) chosen.value = s
}

/** Better Auth answers { redirect, url }; the client's redirect plugin follows it. Follow it here too, in case. */
async function decide(accept: boolean) {
  if (!req.value || busy.value) return
  err.value = ''
  busy.value = true
  const scope = accept && chosen.value ? [chosen.value, ...req.value.extra].join(' ') : undefined
  const { data, error } = await authClient.$fetch<{ redirect: boolean; url: string }>(
    '/oauth2/consent',
    {
      method: 'POST',
      body: { accept, ...(scope ? { scope } : {}), oauth_query: query },
    },
  )
  if (error || !data?.url) {
    busy.value = false
    err.value = t('oauth.consent.failed')
    return
  }
  window.location.href = data.url
}
</script>

<template>
  <div class="flex min-h-[100vh] max-w-full min-w-0 [flex:1_1_100%] flex-col">
    <main
      class="flex max-w-full min-w-0 flex-1 items-start justify-center px-4 pt-22 pb-10 max-[760px]:items-start max-[760px]:gap-4! max-[760px]:p-4!"
    >
      <LoginCard
        wide
        :title="req ? t('oauth.consent.asks', { name: req.name }) : t('oauth.consent.title')"
        :tagline="t('oauth.consent.title')"
        title-id="c-t"
        class="consent"
      >
        <p
          v-if="!req && !err"
          class="m-0 flex items-center gap-2 rounded-[8px] bg-tile px-3 py-2.5 text-13 text-label"
        >
          {{ t('oauth.consent.loading') }}
        </p>
        <template v-if="req">
          <p
            v-if="session.data"
            class="m-0 flex items-center gap-2 rounded-[8px] bg-tile px-3 py-2.5 text-13 text-label"
          >
            <Icon name="user" />{{ t('oauth.consent.account', { email: session.data.user.email }) }}
          </p>
          <div class="flex flex-col gap-1 rounded-[10px] bg-tile p-3">
            <span class="text-12 text-ink-3">{{ t('oauth.consent.returnsTo') }}</span>
            <b class="font-['IBM_Plex_Mono',_monospace] text-18 wrap-anywhere">{{
              req.redirectHost
            }}</b>
          </div>
          <p
            v-if="req.localhostOnly"
            class="m-0 flex items-start gap-2.5 rounded-[10px] bg-warn-soft p-3 text-13 leading-[1.5]"
            role="note"
          >
            <Icon
              class="mt-0.25 text-warn-ink"
              name="alert"
            /><span>{{ t('oauth.consent.localhostWarn') }}</span>
          </p>
          <p
            v-if="!req.requested.length"
            class="m-0 flex items-start gap-2.5 rounded-[10px] bg-warn-soft p-3 text-13 leading-[1.5]"
            role="note"
          >
            <Icon
              class="mt-0.25 text-warn-ink"
              name="alert"
            /><span>{{ t('oauth.consent.noneAsked') }}</span>
          </p>
          <div
            data-testid="field"
            v-else
            data-fld
            class="group/fld flex min-w-0 flex-col gap-1.5"
          >
            <p
              data-testid="field-label"
              id="c-scope"
              class="m-0 block text-13 font-semibold text-label"
            >
              {{ t('oauth.consent.choose') }}
            </p>
            <ChoiceCards
              :model-value="chosen ?? ('' as Scope)"
              :items="choices"
              :cols="1"
              labelledby="c-scope"
              @update:model-value="pick"
            />
          </div>
          <div
            data-lacts
            class="group/lacts flex grid-cols-[1fr_1fr] gap-2"
          >
            <button
              class="inline-flex h-11 w-full flex-1 items-center justify-center gap-1.5 rounded-ctl border border-line bg-card px-4 py-0 text-15 font-medium whitespace-nowrap text-ink no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [&[disabled]]:cursor-not-allowed [&[disabled]]:opacity-50"
              type="button"
              :disabled="busy"
              @click="decide(false)"
            >
              {{ t('oauth.consent.deny') }}
            </button>
            <button
              class="inline-flex h-11 w-full flex-1 items-center justify-center gap-1.5 rounded-ctl border border-brand bg-brand px-4 py-0 text-15 font-semibold whitespace-nowrap text-on-brand no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [&[disabled]]:cursor-not-allowed [&[disabled]]:opacity-50"
              type="button"
              :disabled="!canAllow"
              @click="decide(true)"
            >
              {{ busy ? t('oauth.consent.sending') : t('oauth.consent.allow') }}
            </button>
          </div>
        </template>
        <p
          v-if="err"
          class="m-0 flex items-start gap-2 rounded-[8px] border border-warn-line bg-warn-box px-3 py-2.5 text-13 text-warn-ink"
          role="alert"
        >
          <Icon name="alert" /><span>{{ err }}</span>
        </p>
      </LoginCard>
    </main>
  </div>
</template>
