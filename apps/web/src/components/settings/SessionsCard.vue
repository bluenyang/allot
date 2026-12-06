<script setup lang="ts">
import { computed, onActivated, onMounted, ref } from 'vue'

import { lang, t } from '../../i18n'
import { authClient } from '../../lib/auth-client'
import { vEll } from '../../lib/ell'
import { sessionScope } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { deviceOf } from '../../lib/user-agent'
import Button from '../ui/Button.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconTile from '../ui/IconTile.vue'
import Note from '../ui/Note.vue'
import Pill from '../ui/Pill.vue'
// 설정 › 로그인·보안 › 로그인한 기기 (spec 022, the design's 계정과 보안 card): the signed-in user's own sessions, from
// Better Auth's list-sessions (only that user's sessions that have not ended), each with its system and browser read
// from the user agent and when it was last used — no address, no place. This browser's session says so; any other can
// be signed out with Better Auth's revoke-session (it ends only a session of the signed-in user).
import RowActions from '../ui/RowActions.vue'

interface Sess {
  id: string
  token: string
  userAgent?: string | null
  createdAt: string | Date
  updatedAt: string | Date
}
const current = authClient.useSession()
const list = ref<Sess[]>([])
const loaded = ref(false)
const error = ref('')
const busy = ref('')

async function load() {
  const scope = sessionScope()
  const r = await authClient.listSessions()
  if (!scope.alive()) return
  if (r.error) {
    error.value = r.error.message || t('settings.d22.sessionsFailed')
    return
  }
  error.value = ''
  list.value = (r.data ?? []) as unknown as Sess[]
  loaded.value = true
}
onMounted(() => {
  void load()
})
onActivated(() => {
  void load()
})

const meId = computed(() => current.value.data?.session.id ?? '')
const loc = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
const when = (at: string | Date) =>
  new Date(at).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' })
const rows = computed(() =>
  [...list.value]
    .sort((a, b) =>
      a.id === meId.value
        ? -1
        : b.id === meId.value
          ? 1
          : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
    .map((s) => {
      const d = deviceOf(s.userAgent)
      const name = [d.os, d.browser].filter(Boolean).join(' · ') || t('settings.d22.deviceUnknown')
      const mine = s.id === meId.value
      return {
        s,
        name,
        mine,
        icon: d.os === 'iPhone' || d.os === 'Android' ? ('phone' as const) : ('laptop' as const),
        at: mine
          ? t('settings.d22.sessionNow')
          : t('settings.d22.sessionLast', { at: when(s.updatedAt) }),
      }
    }),
)

async function signOut(s: Sess) {
  busy.value = s.id
  error.value = ''
  try {
    const r = await authClient.revokeSession({ token: s.token })
    if (r.error) {
      error.value = r.error.message || t('settings.d22.sessionOutFailed')
      return
    }
    showToast(t('settings.d22.sessionOut'))
    await load()
  } finally {
    busy.value = ''
  }
}
const all = ref(false)
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="sessions"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('settings.d22.sessions') }}<HelpButton :text="t('settings.d22.sessionsHint')" />
      </h2>
    </div>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <ul
      v-if="rows.length"
      class="m-0 flex list-none flex-col p-0"
    >
      <li
        class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
        v-for="r in rows.slice(0, all ? rows.length : 5)"
        :key="r.s.id"
        :data-session="r.mine ? 'this' : 'other'"
      >
        <IconTile
          :icon="r.icon"
          tone="none"
        />
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            ><span
              class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
              v-ell
              >{{ r.name }}</span
            > <Pill
              v-if="r.mine"
              tone="in"
              >{{ t('settings.d22.thisBrowser') }}</Pill
            ></b
          ><small
            class="block max-w-full min-w-0 overflow-hidden text-12 wrap-anywhere text-ellipsis whitespace-nowrap text-ink-3"
            v-ell
            >{{ r.at }}</small
          ></span
        >
        <RowActions
          :slots="1"
          :items="[
            !r.mine && {
              icon: 'logout',
              label: t('settings.d22.sessionOutLabel', { name: r.name }),
              tip: t('shell.logout'),
              disabled: !!busy,
              onClick: () => signOut(r.s),
            },
          ]"
        />
      </li>
    </ul>
    <span
      v-else-if="loaded"
      class="text-12 text-ink-3"
      >{{ t('settings.d22.sessionsNone') }}</span
    >
    <!-- rule 5 (user 2026-12-04): five devices, 더 보기 shows the rest -->
    <span
      v-if="rows.length > 5"
      class="flex justify-end"
      ><Button
        sm
        :icon="all ? 'chev-l' : 'chev-d'"
        @click="all = !all"
        >{{
          all
            ? t('settings.d22.sessionsLess')
            : t('settings.d22.sessionsMore', { n: rows.length - 5 })
        }}</Button
      ></span
    >
  </section>
</template>
