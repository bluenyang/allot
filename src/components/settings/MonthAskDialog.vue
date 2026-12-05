<script setup lang="ts">
// The question asked before a save that changes what a month is (spec 018 S-4): the month names stay, the dates they
// stand for change — this month before and after. 바꾸기 runs the save that waited; 취소 saves nothing.
import { ref } from 'vue'

import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import KvList from '../ui/KvList.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{
  ask: { before: string; after: string; run: () => Promise<unknown> }
}>()
const emit = defineEmits<{ close: [] }>()
const busy = ref(false)
async function confirm() {
  busy.value = true
  try {
    await props.ask.run()
  } finally {
    busy.value = false
    emit('close')
  }
}
</script>

<template>
  <Dialog
    :title="t('settings.general.monthAskTitle')"
    :width="520"
    data-testid="month-ask"
    @close="emit('close')"
  >
    <Note>{{ t('settings.general.monthAskBody') }}</Note>
    <KvList
      :items="[
        { k: t('settings.general.monthAskBefore'), v: ask.before, testid: 'month-before' },
        { k: t('settings.general.monthAskAfter'), v: ask.after, testid: 'month-after' },
      ]"
      box
    />
    <span class="text-13 text-ink-3">{{ t('settings.general.monthAskKept') }}</span>
    <template #foot>
      <span style="flex-grow: 1" />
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
        data-testid="month-ask-ok"
        @click="confirm"
        >{{ t('settings.general.monthAskOk') }}</Button
      >
    </template>
  </Dialog>
</template>
