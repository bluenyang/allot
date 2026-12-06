<script setup lang="ts">
import Button from '../../../../components/ui/Button.vue'
import Dialog from '../../../../components/ui/Dialog.vue'
import Note from '../../../../components/ui/Note.vue'
// The "delete this?" question the flow editors ask before `useEditor().remove` (the name in the title, a note, keep / delete).
import { t } from '../../../../i18n'

defineProps<{ name: string; keepLabel: string; busy: boolean }>()
const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
  <Dialog
    :title="t('common.deleteAsk', { name })"
    :width="480"
    @close="emit('close')"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ keepLabel }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        @click="emit('confirm')"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
