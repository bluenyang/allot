<script setup lang="ts">
// 설정 › AI·연동 (spec 008 S-4, spec 015, spec 017; spec 022 R-4: the design's MCP 연결 cards). MCP 서버 (this server's
// address with copy, what the tools can do — reading, proposing, and applying only for a key or app whose proposals are
// confirmed in the chat; the old /api/mcp note), OAuth 연결 (OAuthCard), API 키 (n / max, active, the proposals keys
// made; each key with its scope, start, made, expiry, last use and 관리; 새 키 만들기), 앱 연결 (the per-app guide),
// 앱에 넣을 설정 (the JSON an app takes, OAuth or key) and AI 모델 (준비 중, as before). The MCP on/off switch the design
// draws has no feature yet: shown, 준비 중. A key's text is shown once, in the new-key dialog.
import AiModelsCard from '../../features/settings/components/AiModelsCard.vue'
import AppConfigCard from '../../features/settings/components/AppConfigCard.vue'
import KeyListCard from '../../features/settings/components/KeyListCard.vue'
import McpServerCard from '../../features/settings/components/McpServerCard.vue'
import { useApiKeys } from '../../features/settings/useApiKeys'
import Note from '../ui/Note.vue'
import ConnectAppsCard from './ConnectAppsCard.vue'
import KeyManageDialog from './KeyManageDialog.vue'
import KeyNewDialog from './KeyNewDialog.vue'
import OAuthCard from './OAuthCard.vue'

const {
  keys,
  noExpiry,
  max,
  loaded,
  error,
  made,
  madeCapped,
  full,
  proposalTotal,
  making,
  managing,
  openNew,
  refresh,
} = useApiKeys()
/** The page head's 새 API 키 opens the same dialog. */
defineExpose({ openNew, full })
</script>

<template>
  <div class="flex flex-col gap-4">
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >

    <McpServerCard />

    <OAuthCard />

    <KeyListCard
      :keys="keys"
      :max="max"
      :loaded="loaded"
      :proposal-total="proposalTotal"
      :made-capped="madeCapped"
      @manage="(k) => (managing = k)"
    />

    <ConnectAppsCard />

    <AppConfigCard />

    <AiModelsCard />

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
