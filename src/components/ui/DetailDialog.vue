<script setup lang="ts">
// 자세히 창 (spec 023 R-5): what a picked card, row or number tile shows in detail — the kit's large dialog (a bottom
// sheet on a phone) with the content only and a 닫기 at the foot; the buttons that change something sit in the content
// and open their own dialogs.
import Button from './Button.vue'
import Dialog from './Dialog.vue'
import { t } from '../../i18n'

defineProps<{ title: string; hint?: string; width?: number }>()
const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <Dialog :title="title" :hint="hint" :width="width ?? 720" data-testid="detail-dialog" @close="emit('close')">
    <div class="dtl"><slot /></div>
    <template #foot>
      <slot name="actions" />
      <span style="flex-grow:1" />
      <Button sm @click="emit('close')">{{ t('kit.close') }}</Button>
    </template>
  </Dialog>
</template>
