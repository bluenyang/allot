<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import Note from '../../../components/ui/Note.vue'
import { t } from '../../../i18n'
import { useHistoryPage } from '../context'
import { actorOf, dayOf, timeOf } from '../useHistoryText'

const { data, text, revert: rv } = useHistoryPage()
const { busy } = data
const { summary, effect } = text
const { ask, askError, revert } = rv
</script>

<template>
  <Dialog
    v-if="ask"
    :title="t('history.askTitle')"
    :hint="t('history.askHint')"
    @close="ask = null"
  >
    <div
      class="m-0 flex! grid grid-cols-[auto_1fr] flex-col gap-0.5! gap-x-3.5 gap-y-2 rounded-[10px] bg-soft px-3.5 py-3 text-13"
    >
      <small class="text-13 text-ink-3"
        >{{ actorOf(ask) }} · {{ dayOf(ask.at) }} {{ timeOf(ask.at) }}</small
      >
      <b>{{ summary(ask) }}</b>
    </div>
    <p class="m-0 text-14">{{ effect(ask) }}</p>
    <Note
      v-if="askError"
      warn
      role="alert"
      >{{ askError }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        kind="ghost"
        @click="ask = null"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        kind="pri"
        icon="undo"
        :disabled="busy"
        @click="revert"
        >{{ t('history.revertBtn') }}</Button
      >
    </template>
  </Dialog>
</template>
