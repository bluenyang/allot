<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, ref } from 'vue'

import { lang, t } from '../../i18n'
import { ApiError } from '../../lib/api'
import { countProposalsByKey, listKeys, type KeyItem } from '../../lib/keys'
import { sessionScope } from '../../lib/store'
import CodeBox from '../ui/CodeBox.vue'
import CopyRow from '../ui/CopyRow.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconTile from '../ui/IconTile.vue'
import Note from '../ui/Note.vue'
import Pill from '../ui/Pill.vue'
// 설정 › AI·연동 (spec 008 S-4, spec 015, spec 017; spec 022 R-4: the design's MCP 연결 cards). MCP 서버 (this server's
// address with copy, what the tools can do — reading, proposing, and applying only for a key or app whose proposals are
// confirmed in the chat; the old /api/mcp note), OAuth 연결 (OAuthCard), API 키 (n / max, active, the proposals keys
// made; each key with its scope, start, made, expiry, last use and 관리; 새 키 만들기), 앱 연결 (the per-app guide),
// 앱에 넣을 설정 (the JSON an app takes, OAuth or key) and AI 모델 (준비 중, as before). The MCP on/off switch the design
// draws has no feature yet: shown, 준비 중. A key's text is shown once, in the new-key dialog.
import RowActions from '../ui/RowActions.vue'
import Seg from '../ui/Seg.vue'
import SoonButton from '../ui/SoonButton.vue'
import Switch from '../ui/Switch.vue'
import ConnectAppsCard from './ConnectAppsCard.vue'
import KeyManageDialog from './KeyManageDialog.vue'
import KeyNewDialog from './KeyNewDialog.vue'
import OAuthCard from './OAuthCard.vue'

const keys = ref<KeyItem[]>([])
const noExpiry = ref(false)
const max = ref(10)
const loaded = ref(false)
const error = ref('')
/** Proposals each key made, all time; null until counted. */
const made = ref<Record<string, number> | null>(null)
const madeCapped = ref(false)

/** Counts the times the screen was left: an answer that began in an earlier showing is dropped. */
let generation = 0
/** Counts the loads started: only the newest load's answers are applied. */
let seq = 0
let inflight: { gen: number; p: Promise<void> } | null = null
function load() {
  if (inflight && inflight.gen === generation) return inflight.p
  return start()
}
const refresh = () => start()
function start() {
  const mine: { gen: number; p: Promise<void> } = {
    gen: generation,
    p: run().finally(() => {
      if (inflight === mine) inflight = null
    }),
  }
  inflight = mine
  return mine.p
}
async function run() {
  const scope = sessionScope()
  const gen = generation
  const mySeq = ++seq
  const current = () => scope.alive() && gen === generation && mySeq === seq
  try {
    const r = await listKeys()
    if (current()) {
      keys.value = r.keys
      noExpiry.value = r.policy.noExpiry
      max.value = r.max
      loaded.value = true
    }
  } catch (e) {
    if (current()) error.value = e instanceof ApiError ? e.message : t('settingsAi.loadFailed')
    return
  }
  void (async () => {
    try {
      const c = await countProposalsByKey(current)
      if (current()) {
        made.value = c.counts
        madeCapped.value = c.capped
      }
    } catch {
      /* the count is a nicety: without it the line is left out */
    }
  })()
}
onMounted(() => {
  void load()
})
onActivated(() => {
  void load()
})
// Kept alive when left: a key shown once must not stay for the next visit (the dialogs close), an answer on its way is dropped.
onDeactivated(() => {
  generation++
  inflight = null
  making.value = false
  managing.value = null
})

const full = computed(() => keys.value.length >= max.value)
const proposalTotal = computed(() =>
  made.value ? keys.value.reduce((a, k) => a + (made.value![k.id] ?? 0), 0) : null,
)
const making = ref(false)
const managing = ref<KeyItem | null>(null)
/** The page head's 새 API 키 opens the same dialog. */
function openNew() {
  if (!full.value) making.value = true
}
defineExpose({ openNew, full })

const loc = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
const dateOf = (at: string | null) =>
  at ? new Date(at).toLocaleDateString(loc(), { dateStyle: 'medium' }) : ''
const used = (at: string | null) =>
  at
    ? new Date(at).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' })
    : t('settingsAi.neverUsed')
const writes = (k: KeyItem) => (k.permissions.mcp ?? []).includes('write')
const scope = (k: KeyItem) =>
  !writes(k)
    ? t('settingsAi.read')
    : `${t('settingsAi.readWrite')} · ${k.confirm === 'chat' ? t('settingsAi.confirmChatShort') : t('settingsAi.confirmUiShort')}`

// spec 015 S-11: the root /mcp takes keys and OAuth; /api/mcp keeps taking keys.
const url = `${window.location.origin}/mcp`
const oldUrl = `${window.location.origin}/api/mcp`
const cfg = ref<'oauth' | 'key'>('oauth')
const CFGS = computed(() => [
  { id: 'oauth' as const, label: 'OAuth' },
  { id: 'key' as const, label: t('settingsAi.apiKey') },
])
const cfgText = computed(() =>
  cfg.value === 'oauth'
    ? JSON.stringify({ mcpServers: { allot: { url } } }, null, 2)
    : JSON.stringify(
        {
          mcpServers: {
            allot: { url, headers: { Authorization: `Bearer ${t('settingsAi.keyPh')}` } },
          },
        },
        null,
        2,
      ),
)
const PROVIDERS = ['Anthropic Claude', 'OpenAI', 'Google Gemini', 'OpenAI compatible']
const mcpOn = ref(true)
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
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="mcp-server"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <span class="flex flex-wrap items-center gap-2"
          ><h2 class="m-0 text-15 font-bold">
            {{ t('settings.d22.mcpTitle')
            }}<HelpButton
              :text="
                [
                  t('settings.d22.mcpDesc'),
                  t('settingsAi.keyScope'),
                  t('oauth.apps.keyPath', { old: oldUrl }),
                ].join('\n')
              "
            /></h2
        ></span>
        <span class="flex flex-wrap items-center gap-2"
          ><Pill>{{ t('shell.soon') }}</Pill
          ><Switch
            v-model="mcpOn"
            disabled
            :label="`${t('settings.d22.mcpSwitch')} · ${t('shell.soon')}`"
        /></span>
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-12 font-semibold text-label"
          >{{ t('settings.d22.mcpUrl') }}</span
        ><CopyRow
          :value="url"
          :label="t('settings.d22.copyUrl')"
          :what="t('settingsAi.whatUrl')"
          data-testid="mcp-url"
        />
      </div>
      <span class="flex flex-wrap gap-2">
        <Pill
          tone="in"
          icon="check"
          >{{ t('settings.d22.toolRead') }}</Pill
        >
        <Pill
          tone="in"
          icon="check"
          >{{ t('settings.d22.toolPropose') }}</Pill
        >
        <Pill
          icon="info"
          :tip="t('settings.d22.toolApplyTip')"
          >{{ t('settings.d22.toolApply') }}</Pill
        >
      </span>
    </section>

    <OAuthCard />

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="api-keys"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <span class="flex flex-wrap items-center gap-2"
          ><h2 class="m-0 text-15 font-bold">
            {{ t('settingsAi.apiKey') }}<HelpButton :text="t('settings.d22.keySub')" />
          </h2>
          <span class="text-12 text-ink-3 tabular-nums">{{ keys.length }} / {{ max }}</span></span
        >
      </div>
      <span
        class="text-12 text-ink-3"
        data-testid="keys-sum"
        >{{ t('settingsAi.activeN', { n: keys.length })
        }}<template v-if="proposalTotal !== null">
          · {{ t('settingsAi.writeProposals') }}
          <b class="tabular-nums">{{ proposalTotal }}{{ madeCapped ? '+' : '' }}</b></template
        ></span
      >
      <ul
        v-if="keys.length"
        class="setlist m-0 flex list-none flex-col p-0"
      >
        <li
          class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
          v-for="k in keys"
          :key="k.id"
          :data-key="k.name"
        >
          <IconTile
            icon="key"
            tone="none"
          />
          <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ k.name }} <Pill :tone="writes(k) ? 'in' : 'none'">{{ scope(k) }}</Pill></b
            >
            <small class="font-['IBM_Plex_Mono',_monospace] text-12 wrap-anywhere text-ink-3"
              >{{ k.start }}…</small
            >
            <small class="text-12 wrap-anywhere text-ink-3"
              >{{ t('settings.d22.keyMade', { date: dateOf(k.createdAt) }) }} ·
              {{ t('settings.d22.keyUsed', { at: used(k.lastUsedAt) }) }} ·
              {{
                t('settingsAi.expiresShort', {
                  date: k.expiresAt ? dateOf(k.expiresAt) : t('common.none'),
                })
              }}</small
            ></span
          >
          <RowActions
            :items="[
              {
                icon: 'sliders',
                label: t('settingsAi.manageLabel', { name: k.name }),
                tip: t('settingsAi.manage'),
                onClick: () => (managing = k),
              },
            ]"
          />
        </li>
      </ul>
      <span
        v-if="loaded && !keys.length"
        class="text-12 text-ink-3"
        >{{ t('settingsAi.none') }}</span
      >
    </section>

    <ConnectAppsCard />

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="app-config"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ t('settings.d22.cfgTitle')
          }}<HelpButton
            :text="cfg === 'oauth' ? t('settings.d22.cfgOauth') : t('settings.d22.cfgKey')"
          />
        </h2>
        <Seg
          v-model="cfg"
          :items="CFGS"
          :label="t('settings.d22.cfgHow')"
        />
      </div>
      <CodeBox
        :value="cfgText"
        :label="t('settings.d22.copyCfg')"
        :what="t('settings.d22.cfgWhat')"
        :failed="t('settingsAi.copyFailed')"
      />
    </section>

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="ai-models"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ t('settingsAi.modelTitle') }}<HelpButton :text="t('settingsAi.modelText')" />
        </h2>
        <SoonButton
          sm
          icon="plus"
          >{{ t('settings.d22.addModel') }}</SoonButton
        >
      </div>
      <ul class="setlist m-0 flex list-none flex-col p-0">
        <li
          v-for="p in PROVIDERS"
          :key="p"
          aria-disabled="true"
          class="off flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3 opacity-70"
        >
          <span class="setnm flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ p }}</b
            ><small class="text-12 wrap-anywhere text-ink-3">{{
              t('settingsAi.notConnected')
            }}</small></span
          ><Pill>{{ t('shell.soon') }}</Pill>
        </li>
      </ul>
    </section>

    <KeyNewDialog
      v-if="making"
      :no-expiry="noExpiry"
      @close="making = false"
      @made="refresh"
    />
    <KeyManageDialog
      v-if="managing"
      :key="managing.id"
      :item="managing"
      :no-expiry="noExpiry"
      :made="made ? (made[managing.id] ?? 0) : null"
      :capped="madeCapped"
      @close="managing = null"
      @changed="refresh"
    />
  </div>
</template>
