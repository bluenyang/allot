<script setup lang="ts">
// API 키 관리 (spec 013 S-25, review rc3-1 F-9; spec 022: the kit's large dialog). Its name (이름 바꾸기), the key's first
// characters, its scope (범위 바꾸기: read, or write with ui/chat confirm), its expiry (만료 연장 30 · 90 · 365 days, each
// with the date it gives and marked when it ends sooner; 없음 while the server allows it), the proposals it made, when
// it was last used and its request count, and 폐기 — asked first. Each change is sent alone (PATCH /api/keys/:id) and
// the dialog takes the server's answer.
import KeyExpiryField from '../../features/settings/components/KeyExpiryField.vue'
import KeyScopeField from '../../features/settings/components/KeyScopeField.vue'
import { dateOf, used, writes } from '../../features/settings/keyText'
import { useKeyManage } from '../../features/settings/useKeyManage'
import { t } from '../../i18n'
import type { KeyItem } from '../../lib/keys'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import KvList from '../ui/KvList.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  item: KeyItem
  noExpiry: boolean
  made: number | null
  capped: boolean
}>()
const emit = defineEmits<{ close: []; changed: [] }>()

const {
  k,
  confirming,
  error,
  busy,
  changing,
  nameDraft,
  startChange,
  saveName,
  saveScope,
  extend,
  revoke,
  countText,
  close,
} = useKeyManage(props, emit)
</script>

<template>
  <Dialog
    v-if="!confirming"
    :title="t('settingsAi.manageTitle', { name: k.name })"
    :hint="t('settingsAi.manageSub', { made: dateOf(k.createdAt), used: used(k.lastUsedAt) })"
    :width="600"
    data-testid="key-manage"
    @close="close"
  >
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settingsAi.nameShort') }}</span
      >
      <div
        v-if="changing !== 'name'"
        data-setline
        class="flex items-center gap-2"
      >
        <ReadValue>{{ k.name }}</ReadValue
        ><Button
          sm
          :disabled="busy"
          @click="startChange('name')"
          >{{ t('settingsAi.rename') }}</Button
        >
      </div>
      <div
        v-else
        data-setline
        class="flex items-center gap-2"
      >
        <TextInput
          v-model="nameDraft"
          :maxlength="32"
          autocomplete="off"
          :aria-label="t('settingsAi.nameShort')"
          data-testid="key-rename"
          @keydown.enter.prevent="saveName"
        />
        <Button
          sm
          kind="pri"
          :disabled="busy"
          @click="saveName"
          >{{ t('security.renameSave') }}</Button
        ><Button
          sm
          kind="ghost"
          @click="changing = null"
          >{{ t('common.cancel') }}</Button
        >
      </div>
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settingsAi.colKey') }}</span
      ><ReadValue class="font-['IBM_Plex_Mono',_monospace]">{{ k.start }}…</ReadValue
      ><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('settingsAi.keyOnce') }}</span>
    </div>
    <KeyScopeField
      :k="k"
      :busy="busy"
      :changing="changing"
      @start="startChange('scope')"
      @cancel="changing = null"
      @save="saveScope"
    />
    <KeyExpiryField
      :k="k"
      :busy="busy"
      :no-expiry="noExpiry"
      :changing="changing"
      @start="startChange('extend')"
      @extend="extend"
    />
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settingsAi.recent') }}</span
      >
      <KvList
        :items="[
          ...(writes(k) && made !== null
            ? [{ k: t('settingsAi.writeProposals'), v: countText(made) }]
            : []),
          { k: t('security.lastUsed'), v: used(k.lastUsedAt) },
          { k: t('security.requests'), v: String(k.requestCount) },
        ]"
        box
      />
    </div>
    <DangerBox
      :title="t('settingsAi.revokeTitle')"
      :text="t('settingsAi.revokeDesc')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        :aria-label="t('settingsAi.revokeLabel', { name: k.name })"
        data-testid="key-revoke"
        @click="confirming = true"
        >{{ t('settingsAi.revoke') }}</Button
      >
    </DangerBox>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot
      ><span class="grow" /><Button
        sm
        kind="ghost"
        @click="close"
        >{{ t('common.close') }}</Button
      ></template
    >
  </Dialog>
  <Dialog
    v-else
    :title="t('settingsAi.revokeAsk', { name: k.name })"
    :hint="t('settingsAi.revokeAskDesc')"
    :width="480"
    @close="confirming = false"
  >
    <Note warn>{{ t('settingsAi.revokeAskText') }}</Note>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ t('settingsAi.revokeFoot') }}</span>
      <Button
        sm
        kind="ghost"
        @click="confirming = false"
        >{{ t('settingsAi.revokeBack') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        data-testid="key-revoke-ok"
        @click="revoke"
        >{{ t('settingsAi.revokeBtn') }}</Button
      >
    </template>
  </Dialog>
</template>
