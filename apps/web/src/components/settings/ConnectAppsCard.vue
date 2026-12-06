<script setup lang="ts">
// 설정 › AI·연동 › 앱 연결 (spec 017 S-1–S-4; spec 022: a card and the kit's large dialog). One tile per AI app
// (src/lib/connect-guide.ts); a tile opens the app's steps with this server's MCP address filled in, each value in a code
// box with copy, the notes, the official help links and, for the apps that take them, the skills to download (GET
// /api/skills, /api/skills/:file). When OAuth is not possible on this server (GET /api/oauth-apps → enabled:false), the
// apps that need it are dimmed with the reason, and still open.
import { computed, onActivated, onMounted, ref } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { api } from '../../lib/api'
import { CONNECT_APPS, blockedWithoutOauth, filled, type ConnectApp } from '../../lib/connect-guide'
import { sessionScope } from '../../lib/store'
import Button from '../ui/Button.vue'
import CodeBox from '../ui/CodeBox.vue'
import Dialog from '../ui/Dialog.vue'
import HelpButton from '../ui/HelpButton.vue'
import Note from '../ui/Note.vue'

const origin = window.location.origin
const fill = computed(() => ({ url: `${origin}/mcp`, origin, keyPh: t('settingsAi.keyPh') }))
const oauthOn = ref<boolean | null>(null)
const open = ref<ConnectApp | null>(null)
const skills = ref<{ name: string; file: string; bytes: number }[] | null>(null)
const skillsError = ref('')

async function load() {
  const scope = sessionScope()
  try {
    const r = await api<{ enabled: boolean }>('GET', '/api/oauth-apps')
    if (scope.alive()) oauthOn.value = r.enabled
  } catch {
    /* keep every app as it is */
  }
}
onMounted(load)
onActivated(load)

const off = computed(() => oauthOn.value === false)
const dimmed = (app: ConnectApp) => off.value && blockedWithoutOauth(app)
const authLabel = (app: ConnectApp) =>
  t(
    app.auth === 'oauth'
      ? 'connect.oauthOnly'
      : app.auth === 'key'
        ? 'connect.keyOnly'
        : 'connect.either',
  )
const steps = computed(() => (open.value ? filled(open.value, fill.value) : []))
const stepText = (s: { text: MessageKey }) =>
  s.text === 'connect.step.keyCommand' ? t(s.text, { key: fill.value.keyPh }) : t(s.text)

async function loadSkills() {
  if (skills.value) return
  const scope = sessionScope()
  skillsError.value = ''
  try {
    const r = await api<{ skills: { name: string; file: string; bytes: number }[] }>(
      'GET',
      '/api/skills',
    )
    if (scope.alive()) skills.value = r.skills
  } catch {
    if (scope.alive()) skillsError.value = t('connect.skills.failed')
  }
}
const skillTitle = (name: string) => {
  const key = `connect.skills.names.${name}` as MessageKey
  const s = t(key)
  return s === key ? name : s
}
const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`
function show(app: ConnectApp) {
  open.value = app
  if (app.skills) void loadSkills()
}
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    aria-labelledby="ca-title"
    data-testid="connect-apps"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2
        class="m-0 text-15 font-bold"
        id="ca-title"
      >
        {{ t('connect.title') }}<HelpButton :text="`${t('connect.sub')}\n${t('connect.asOf')}`" />
      </h2>
    </div>
    <Note
      v-if="off"
      role="note"
      >{{ t('connect.oauthOff') }}</Note
    >
    <ul
      class="m-0 grid list-none grid-cols-[repeat(auto-fill,_minmax(220px,_1fr))] gap-2 p-0"
      :aria-label="t('connect.title')"
    >
      <li
        v-for="app in CONNECT_APPS"
        :key="app.id"
      >
        <button
          class="flex h-full w-full cursor-pointer items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline hover:border-brand"
          type="button"
          :class="[{ 'dim opacity-55': dimmed(app) }]"
          :aria-label="t('connect.open', { name: t(app.name) })"
          :data-app="app.id"
          @click="show(app)"
        >
          <span
            data-testid="nm"
            data-nm
            class="group/nm flex flex-col gap-0.5"
            ><b class="text-14 font-semibold">{{ t(app.name) }}</b
            ><small class="text-12 text-ink-3">{{
              dimmed(app) ? t('connect.oauthOffShort') : authLabel(app)
            }}</small></span
          >
        </button>
      </li>
    </ul>
  </section>

  <Dialog
    v-if="open"
    :title="t(open.name)"
    :hint="`${authLabel(open)} · ${t('connect.asOf')}`"
    :width="640"
    data-testid="connect-guide"
    @close="open = null"
  >
    <Note
      v-if="off && blockedWithoutOauth(open)"
      warn
      role="note"
      >{{ t('connect.oauthOff') }}</Note
    >
    <ol class="setsteps m-0 flex list-none flex-col gap-3 p-0 [counter-reset:st]">
      <li
        class="relative flex flex-col gap-1.5 pl-7.5 text-14 leading-[1.5] [counter-increment:st] before:absolute before:top-0.25 before:left-0 before:grid before:h-5 before:w-5 before:place-items-center before:rounded-full before:bg-soft before:text-12 before:font-semibold before:text-ink-2 before:content-[counter(st)]"
        v-for="(s, i) in steps"
        :key="i"
        :class="{ dim: off && s.mode === 'oauth' }"
      >
        <span class="[.setsteps>li.dim>&]:first:opacity-55">{{ stepText(s) }}</span>
        <span
          v-if="off && s.mode === 'oauth' && open.auth === 'both'"
          class="text-13 text-ink-3 [.setsteps>li.dim>&]:first:opacity-55"
          >{{ t('connect.stepOauthOff') }}</span
        >
        <CodeBox
          v-if="s.value"
          :value="s.value"
          :label="t('connect.copy')"
          :what="t('settingsAi.whatCommand')"
          :failed="t('connect.copyFailed')"
        />
      </li>
    </ol>
    <ul
      v-if="open.notes?.length"
      class="m-0 flex flex-col gap-1 pl-4.5"
    >
      <li
        v-for="n in open.notes"
        :key="n"
        class="text-13 text-ink-3"
      >
        {{ t(n) }}
      </li>
    </ul>
    <section
      v-if="open.skills"
      class="flex flex-col gap-1.5 border-t border-t-line pt-3"
      :aria-label="t('connect.skills.title')"
    >
      <b>{{ t('connect.skills.title') }}</b>
      <span class="text-13 text-ink-3">{{ t('connect.skills.desc') }}</span>
      <Note
        v-if="skillsError"
        warn
        role="alert"
        >{{ skillsError }}</Note
      >
      <span
        v-else-if="skills && !skills.length"
        class="text-13 text-ink-3"
        >{{ t('connect.skills.none') }}</span
      >
      <ul
        v-else-if="skills"
        class="m-0 flex list-none flex-col p-0"
      >
        <li
          class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
          v-for="sk in skills"
          :key="sk.name"
        >
          <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ skillTitle(sk.name) }}</b
            ><small class="font-['IBM_Plex_Mono',_monospace] text-12 wrap-anywhere text-ink-3"
              >{{ sk.file }} · {{ kb(sk.bytes) }}</small
            ></span
          >
          <Button
            sm
            icon="download"
            :href="`/api/skills/${encodeURIComponent(sk.file)}`"
            :download="sk.file"
            >{{ t('connect.skills.download') }}</Button
          >
        </li>
      </ul>
    </section>
    <div class="flex flex-col gap-1 text-13">
      <span
        data-testid="field-label"
        class="mb-2 block text-13 font-semibold text-label"
        >{{ t('connect.help') }}</span
      >
      <a
        class="wrap-anywhere text-brand"
        v-for="h in open.help"
        :key="h.url"
        :href="h.url"
        target="_blank"
        rel="noopener noreferrer"
        >{{ h.title }}</a
      >
    </div>
  </Dialog>
</template>
