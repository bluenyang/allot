<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import Note from '../../../components/ui/Note.vue'
import { t } from '../../../i18n'

// The delete question of a regular income: says how many received amounts go with it (an undo brings them back).
defineProps<{ name: string; receipts: number; busy: boolean }>()
const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
  <Dialog
    :title="t('income.editor.deleteTitle', { name })"
    :width="480"
    @close="emit('close')"
  >
    <Note>{{
      receipts ? t('income.editor.deleteBody', { n: receipts }) : t('income.editor.deleteBodyNone')
    }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('income.editor.keep') }}</Button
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
