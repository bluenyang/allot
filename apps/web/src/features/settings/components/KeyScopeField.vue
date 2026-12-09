<script setup lang="ts">
import { computed, ref } from 'vue'

import Button from '../../../components/ui/Button.vue'
import ChoiceCards from '../../../components/ui/ChoiceCards.vue'
import Pill from '../../../components/ui/Pill.vue'
import { t } from '../../../i18n'
import type { KeyChange, KeyItem } from '../../../lib/keys'
import { scopeText, writes } from '../keyText'

// 범위 바꾸기: read, or write with ui/chat confirm. The draft is this field's; the parent saves the body.
const props = defineProps<{
  k: KeyItem
  busy: boolean
  changing: 'name' | 'scope' | 'extend' | null
}>()
const emit = defineEmits<{ start: []; cancel: []; save: [body: KeyChange] }>()

const draft = ref<{ write: boolean; confirm: 'ui' | 'chat' }>({ write: false, confirm: 'ui' })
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
  get: () => (draft.value.write ? 'write' : 'read'),
  set: (v) => {
    draft.value.write = v === 'write'
  },
})
const body = computed<KeyChange>(() =>
  draft.value.write ? { write: true, confirm: draft.value.confirm } : { write: false },
)
function start() {
  draft.value = { write: writes(props.k), confirm: props.k.confirm ?? 'ui' }
  emit('start')
}
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('settingsAi.scopeLabel') }}</span
    >
    <div
      data-setline
      class="flex items-center gap-2"
    >
      <Pill :tone="writes(k) ? 'in' : 'none'">{{ scopeText(k) }}</Pill><span class="grow" /><Button
        sm
        :disabled="busy"
        :aria-expanded="changing === 'scope' ? 'true' : 'false'"
        @click="start"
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
      <template v-if="draft.write"
        ><span
          data-testid="field-label"
          id="m-confirm"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('settingsAi.confirmLabel') }}</span
        ><ChoiceCards
          v-model="draft.confirm"
          :items="CONFIRMS"
          labelledby="m-confirm"
          :cols="1"
      /></template>
      <div
        data-setline
        class="flex items-center gap-2"
      >
        <Button
          sm
          kind="pri"
          :disabled="busy"
          @click="emit('save', body)"
          >{{ t('security.scopeSave') }}</Button
        ><Button
          sm
          kind="ghost"
          @click="emit('cancel')"
          >{{ t('common.cancel') }}</Button
        >
      </div>
    </template>
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('settingsAi.writeWarn') }}</span>
  </div>
</template>
