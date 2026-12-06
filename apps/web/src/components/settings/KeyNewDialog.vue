<script setup lang="ts">
// 새 API 키 (spec 008 S-4, spec 009, spec 013 S-25; spec 022: the design's dialog). The form: name (≤ 32), scope (read
// only, or write proposals with where they are confirmed: in Allot or in the chat, and the write warning), expiry (30 ·
// 90 · 180 · 365 days, and 없음 only while the server allows it). 만들기 sends it (POST /api/keys); the key's text comes
// back once and is shown here, in the dialog, with a copy button; closing the dialog (or leaving the screen, which
// closes it) forgets it. The server checks everything again.
import { computed, onBeforeUnmount, ref } from 'vue'

import { lang, t } from '../../i18n'
import { ApiError } from '../../lib/api'
import { createKey } from '../../lib/keys'
import { sessionScope } from '../../lib/store'
import Button from '../ui/Button.vue'
import ChoiceCards from '../ui/ChoiceCards.vue'
import CopyRow from '../ui/CopyRow.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ noExpiry: boolean }>()
const emit = defineEmits<{ close: []; made: [] }>()

const DAYS = [30, 90, 180, 365]
const draft = ref({ name: '', expires: '90', write: false, confirm: 'ui' as 'ui' | 'chat' })
const error = ref('')
const busy = ref(false)
/** Shown once after the key is made; closing forgets it. */
const fresh = ref<{ key: string; name: string } | null>(null)
let gone = false
onBeforeUnmount(() => {
  gone = true
  fresh.value = null
})

const expOptions = computed(() => [
  ...DAYS.map((d) => ({ id: String(d), label: t('settingsAi.days', { n: d }) })),
  ...(props.noExpiry ? [{ id: 'none', label: t('settingsAi.noExpiry') }] : []),
])
const scope = computed<'read' | 'write'>({
  get: () => (draft.value.write ? 'write' : 'read'),
  set: (v) => {
    draft.value.write = v === 'write'
  },
})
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
const loc = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
const expFoot = computed(() => {
  const d = draft.value
  if (d.expires === 'none') return t('settingsAi.expiresNone')
  return t('settingsAi.expiresOn', {
    date: new Date(Date.now() + Number(d.expires) * 86_400_000).toLocaleDateString(loc(), {
      dateStyle: 'medium',
    }),
  })
})

async function make() {
  const d = draft.value
  const name = d.name.trim()
  if (!name) return (error.value = t('settingsAi.needName'))
  if (name.length > 32) return (error.value = t('settingsAi.nameMax'))
  busy.value = true
  error.value = ''
  const s = sessionScope()
  try {
    const r = await createKey({
      name,
      expiresInDays: d.expires === 'none' ? null : Number(d.expires),
      ...(d.write ? { write: true, confirm: d.confirm } : {}),
    })
    if (gone || !s.alive()) return // the screen was left (or the account changed): the key text is not kept
    fresh.value = { key: r.key, name: r.item.name }
    emit('made')
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : t('settingsAi.createFailed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog
    :title="fresh ? t('settingsAi.made', { name: fresh.name }) : t('settingsAi.newKeyTitle')"
    :hint="fresh ? undefined : t('settingsAi.shownOnceNote')"
    :width="560"
    data-testid="key-new"
    @close="emit('close')"
  >
    <template v-if="!fresh">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('settingsAi.nameLabel')"
        req
        :hint="t('settingsAi.nameHint')"
        ><TextInput
          :id="id"
          v-model="draft.name"
          :maxlength="32"
          autocomplete="off"
          :placeholder="t('settingsAi.namePh')"
          data-testid="key-name"
      /></Field>
      <div
        data-testid="field"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="k-scope"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('settingsAi.scopeLabel') }}</span
        ><ChoiceCards
          v-model="scope"
          :items="SCOPES"
          labelledby="k-scope"
          :cols="1"
        />
      </div>
      <div
        data-testid="field"
        v-if="draft.write"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="k-confirm"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('settingsAi.confirmLabel') }}</span
        ><ChoiceCards
          v-model="draft.confirm"
          :items="CONFIRMS"
          labelledby="k-confirm"
          :cols="1"
        />
        <Note
          warn
          role="note"
          >{{ t('settingsAi.writeWarn') }}</Note
        >
      </div>
      <div
        data-testid="field"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="k-exp"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('settingsAi.expiry') }}</span
        ><Seg
          class="flex! w-full!"
          v-model="draft.expires"
          :items="expOptions"
          labelledby="k-exp"
        />
        <span
          v-if="!noExpiry"
          class="m-0 text-13 leading-[1.45] text-ink-3"
          >{{ t('settingsAi.noExpiryOff') }}</span
        >
      </div>
      <Note
        v-if="error"
        warn
        role="alert"
        >{{ error }}</Note
      >
    </template>
    <template v-else>
      <Note
        warn
        role="status"
        >{{ t('settingsAi.shownOnce') }}</Note
      >
      <CopyRow
        :value="fresh.key"
        :label="t('settings.d22.copyKey')"
        :what="t('settingsAi.whatKey')"
        data-testid="key-fresh"
      />
    </template>
    <template #foot>
      <template v-if="!fresh">
        <span class="grow text-13 text-ink-3">{{ expFoot }}</span>
        <Button
          sm
          kind="ghost"
          @click="emit('close')"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          sm
          kind="pri"
          :disabled="busy"
          data-testid="key-make"
          @click="make"
          >{{ t('settingsAi.makeBtn') }}</Button
        >
      </template>
      <template v-else>
        <span class="grow" />
        <Button
          sm
          kind="pri"
          data-testid="key-done"
          @click="emit('close')"
          >{{ t('settings.d22.done') }}</Button
        >
      </template>
    </template>
  </Dialog>
</template>
