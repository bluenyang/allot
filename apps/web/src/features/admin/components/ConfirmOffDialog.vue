<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import Note from '../../../components/ui/Note.vue'
import { t } from '../../../i18n'

defineProps<{ title: string; note: string; busy: boolean; okTestid: string }>()
const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
  <Dialog
    :title="title"
    :width="480"
    @close="emit('close')"
  >
    <Note warn>{{ note }}</Note>
    <template #foot
      ><span class="grow" /><Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      ><Button
        sm
        kind="danger"
        :disabled="busy"
        :data-testid="okTestid"
        @click="emit('confirm')"
        >{{ t('admin.turnOff') }}</Button
      ></template
    >
  </Dialog>
</template>
