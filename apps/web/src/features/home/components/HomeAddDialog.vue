<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import ChoiceCards from '../../../components/ui/ChoiceCards.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import Dropdown from '../../../components/ui/Dropdown.vue'
import Field from '../../../components/ui/Field.vue'
import Note from '../../../components/ui/Note.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import { useHomeCtx } from '../useHomeCtx'

const {
  adding,
  addKind,
  addText,
  evTitle,
  evWhen,
  evKind,
  addError,
  addBusy,
  ADD_KINDS,
  evKinds,
  saveAdd,
} = useHomeCtx()
</script>

<template>
  <Dialog
    v-if="adding"
    :title="t('shell.addRecord')"
    :hint="t('addRecord.lead')"
    @close="adding = false"
  >
    <ChoiceCards
      v-model="addKind"
      :items="ADD_KINDS"
      :label="t('addRecord.kindLabel')"
      :cols="2"
    />
    <Field
      class="gap-2!"
      v-if="addKind === 'todo'"
      v-slot="{ id }"
      :label="t('addRecord.content')"
      req
      ><TextInput
        :id="id"
        v-model="addText"
        :placeholder="t('addRecord.contentPh')"
    /></Field>
    <template v-else-if="addKind === 'event'">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('addRecord.eventTitle')"
        req
        ><TextInput
          :id="id"
          v-model="evTitle"
          :placeholder="t('addRecord.eventTitlePh')"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id, hid }"
        :label="t('addRecord.when')"
        req
        :hint="t('addRecord.whenHint')"
        ><TextInput
          :id="id"
          v-model="evWhen"
          mono
          :describedby="hid"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('addRecord.eventKind')"
        as-button
        ><Dropdown
          :id="id"
          v-model="evKind"
          :options="evKinds"
          :title="t('addRecord.eventKind')"
          full
          :labelledby="lid"
      /></Field>
    </template>
    <Note v-else>{{ addKind === 'sub' ? t('addRecord.subNote') : t('addRecord.oneoffNote') }}</Note>
    <Note
      v-if="addError"
      warn
      role="alert"
      >{{ addError }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ t('addRecord.foot') }}</span>
      <Button
        sm
        kind="ghost"
        @click="adding = false"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="addBusy"
        @click="saveAdd"
        >{{
          addKind === 'sub' || addKind === 'oneoff' ? t('common.next') : t('common.save')
        }}</Button
      >
    </template>
  </Dialog>
</template>
