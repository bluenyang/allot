<script setup lang="ts">
// API 키 관리 (spec 013 S-25, review rc3-1 F-9; spec 022: the kit's large dialog). Its name (이름 바꾸기), the key's first
// characters, its scope (범위 바꾸기: read, or write with ui/chat confirm), its expiry (만료 연장 30 · 90 · 365 days, each
// with the date it gives and marked when it ends sooner; 없음 while the server allows it), the proposals it made, when
// it was last used and its request count, and 폐기 — asked first. Each change is sent alone (PATCH /api/keys/:id) and
// the dialog takes the server's answer.
import { computed, ref } from 'vue'

import { lang, t } from '../../i18n'
import { ApiError } from '../../lib/api'
import { extendChoices } from '../../lib/key-extend'
import { revokeKey, updateKey, type KeyChange, type KeyItem } from '../../lib/keys'
import { sessionScope } from '../../lib/store'
import { showToast } from '../../lib/toast'
import Button from '../ui/Button.vue'
import ChoiceCards from '../ui/ChoiceCards.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import KvList from '../ui/KvList.vue'
import Note from '../ui/Note.vue'
import Pill from '../ui/Pill.vue'
import ReadValue from '../ui/ReadValue.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  item: KeyItem
  noExpiry: boolean
  made: number | null
  capped: boolean
}>()
const emit = defineEmits<{ close: []; changed: [] }>()

const k = ref<KeyItem>(props.item)
const confirming = ref(false)
const error = ref('')
const busy = ref(false)
const changing = ref<'name' | 'scope' | 'extend' | null>(null)
const nameDraft = ref('')
const scopeDraft = ref<{ write: boolean; confirm: 'ui' | 'chat' }>({
  write: false,
  confirm: 'ui',
})
let gone = false

const loc = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
const dateOf = (at: string | null) =>
  at ? new Date(at).toLocaleDateString(loc(), { dateStyle: 'medium' }) : ''
const used = (at: string | null) =>
  at
    ? new Date(at).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' })
    : t('settingsAi.neverUsed')
const writes = (x: KeyItem) => (x.permissions.mcp ?? []).includes('write')
const scopeText = (x: KeyItem) =>
  !writes(x)
    ? t('settingsAi.read')
    : `${t('settingsAi.readWrite')} · ${x.confirm === 'chat' ? t('settingsAi.confirmChatShort') : t('settingsAi.confirmUiShort')}`
const SCOPES = computed(() => [
  { id: 'read' as const, label: t('settingsAi.scopeRead'), desc: t('settingsAi.scopeReadDesc') },
  {
    id: 'write' as const,
    label: t('settingsAi.scopeWrite'),
    desc: t('settingsAi.scopeWriteDesc'),
  },
])
const CONFIRMS = computed(() => [
  { id: 'ui' as const, label: t('settingsAi.confirmUi'), desc: t('settingsAi.confirmUiNote') },
  {
    id: 'chat' as const,
    label: t('settingsAi.confirmChat'),
    desc: t('settingsAi.confirmChatNote'),
  },
])
const scopePick = computed<'read' | 'write'>({
  get: () => (scopeDraft.value.write ? 'write' : 'read'),
  set: (v) => {
    scopeDraft.value.write = v === 'write'
  },
})

function startChange(what: 'name' | 'scope' | 'extend') {
  error.value = ''
  changing.value = changing.value === what ? null : what
  nameDraft.value = k.value.name
  scopeDraft.value = { write: writes(k.value), confirm: k.value.confirm ?? 'ui' }
}
async function change(body: KeyChange, done: string | ((x: KeyItem) => string)) {
  error.value = ''
  busy.value = true
  const s = sessionScope()
  try {
    const r = await updateKey(k.value.id, body)
    if (gone || !s.alive()) return
    k.value = r.item
    changing.value = null
    showToast(typeof done === 'string' ? done : done(r.item))
    emit('changed')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : t('security.updateFailed')
  } finally {
    busy.value = false
  }
}
function saveName() {
  const name = nameDraft.value.trim()
  if (!name) return (error.value = t('settingsAi.needName'))
  if (name.length > 32) return (error.value = t('settingsAi.nameMax'))
  return change({ name }, (x) => t('security.renamed', { name: x.name }))
}
const saveScope = () =>
  change(
    scopeDraft.value.write ? { write: true, confirm: scopeDraft.value.confirm } : { write: false },
    t('security.scopeSaved'),
  )
const EXTEND = [30, 90, 365]
const extendOpts = computed(() => extendChoices(EXTEND, k.value.expiresAt ?? null))
const extend = (days: number | null) => change({ extendDays: days }, t('security.extended'))
async function revoke() {
  error.value = ''
  busy.value = true
  try {
    await revokeKey(k.value.id)
    showToast(t('settingsAi.revoked', { name: k.value.name }))
    emit('changed')
    emit('close')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : t('settingsAi.revokeFailed')
  } finally {
    busy.value = false
  }
}
const countText = (n: number) => t('settingsAi.proposalsN', { n: `${n}${props.capped ? '+' : ''}` })
const close = () => {
  gone = true
  emit('close')
}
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
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settingsAi.nameShort') }}</span
      >
      <div
        v-if="changing !== 'name'"
        class="setline flex items-center gap-2"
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
        class="setline flex items-center gap-2"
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
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settingsAi.colKey') }}</span
      ><ReadValue class="font-['IBM_Plex_Mono',_monospace]">{{ k.start }}…</ReadValue
      ><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('settingsAi.keyOnce') }}</span>
    </div>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settingsAi.scopeLabel') }}</span
      >
      <div class="setline flex items-center gap-2">
        <Pill :tone="writes(k) ? 'in' : 'none'">{{ scopeText(k) }}</Pill
        ><span class="grow" /><Button
          sm
          :disabled="busy"
          :aria-expanded="changing === 'scope' ? 'true' : 'false'"
          @click="startChange('scope')"
          >{{ t('settingsAi.changeScope') }}</Button
        >
      </div>
      <template v-if="changing === 'scope'">
        <ChoiceCards
          v-model="scopePick"
          :items="SCOPES"
          :label="t('settingsAi.scopeLabel')"
          :cols="1"
        />
        <template v-if="scopeDraft.write"
          ><span
            data-testid="field-label"
            id="m-confirm"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('settingsAi.confirmLabel') }}</span
          ><ChoiceCards
            v-model="scopeDraft.confirm"
            :items="CONFIRMS"
            labelledby="m-confirm"
            :cols="1"
        /></template>
        <div class="setline flex items-center gap-2">
          <Button
            sm
            kind="pri"
            :disabled="busy"
            @click="saveScope"
            >{{ t('security.scopeSave') }}</Button
          ><Button
            sm
            kind="ghost"
            @click="changing = null"
            >{{ t('common.cancel') }}</Button
          >
        </div>
      </template>
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('settingsAi.writeWarn') }}</span>
    </div>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settingsAi.expiry') }}</span
      >
      <div class="setline flex items-center gap-2">
        <ReadValue>{{
          t('settingsAi.expiresNow', { date: k.expiresAt ? dateOf(k.expiresAt) : t('common.none') })
        }}</ReadValue
        ><Button
          sm
          :disabled="busy"
          :aria-expanded="changing === 'extend' ? 'true' : 'false'"
          @click="startChange('extend')"
          >{{ t('settingsAi.extend') }}</Button
        >
      </div>
      <template v-if="changing === 'extend'">
        <div class="setline flex flex-wrap items-center gap-2">
          <Button
            v-for="o in extendOpts"
            :key="o.days"
            sm
            :disabled="busy"
            @click="extend(o.days)"
            >{{ t('security.extendTo', { n: o.days, date: dateOf(o.at) })
            }}<span
              v-if="o.shorter"
              class="text-warn-ink"
            >
              · {{ t('security.extendShorter') }}</span
            ></Button
          >
          <Button
            v-if="noExpiry"
            sm
            :disabled="busy"
            @click="extend(null)"
            >{{ t('security.extendNone') }}</Button
          >
        </div>
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('security.extendHint') }}</span
        ><span
          v-if="!noExpiry"
          class="m-0 text-13 leading-[1.45] text-ink-3"
          >{{ t('settingsAi.noExpiryOff') }}</span
        >
      </template>
    </div>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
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
