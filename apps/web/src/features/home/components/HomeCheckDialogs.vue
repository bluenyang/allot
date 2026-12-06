<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import Field from '../../../components/ui/Field.vue'
import Note from '../../../components/ui/Note.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import { useHomeCtx } from '../useHomeCtx'

const { chkEd, asking, removeCheck } = useHomeCtx()
</script>

<template>
  <Dialog
    v-if="chkEd.item.value"
    :title="t('dashboard.editCheck')"
    @close="chkEd.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('dashboard.details')"
      req
      ><TextInput
        :id="id"
        v-model="chkEd.item.value.text"
    /></Field>
    <Note
      v-if="chkEd.error.value"
      warn
      role="alert"
      >{{ chkEd.error.value }}</Note
    >
    <template #foot>
      <Button
        v-if="chkEd.item.value.id"
        sm
        kind="bad"
        icon="trash"
        @click="asking = true"
        >{{ t('common.delete') }}</Button
      >
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="chkEd.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="chkEd.busy.value"
        @click="chkEd.save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
  <Dialog
    v-if="asking && chkEd.item.value"
    :title="t('common.deleteAsk', { name: chkEd.item.value.text.trim() })"
    :width="480"
    @close="asking = false"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="asking = false"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="danger"
        @click="removeCheck"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
