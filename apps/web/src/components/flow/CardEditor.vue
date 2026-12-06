<script setup lang="ts">
import type { Card } from '@allot/core/data/types'

import DeleteAskDialog from '../../features/flow/dialogs/components/DeleteAskDialog.vue'
import { useCardEditor } from '../../features/flow/dialogs/useCardEditor'
// 카드 추가·수정 (spec 013 S-13, spec 018 S-2/S-4; 0.1.10 rebuild in the kit's large dialog): name*, last 4 digits, the
// paying account (its bill leaves that account; none allowed), the billing day (empty = the settings' billing day), the
// first day of the usage period (empty = none) with the line of today's period and its bill, memo. useEditor; the API
// decides what is valid (last 4 digits, day 1–31) and its message is shown. Delete asks first; the API refuses it while a
// buffer use goes through the card; otherwise the spendings that named it lose the card (their rounds stay as saved).
// The card the month basis counts by (설정 › 달의 기준 › 카드 집계): a save that changes its first day of use, and deleting
// it, are asked first with the question of a change of the basis (spec 018 S-4, review 2 F-2); cancelled, nothing is
// saved or deleted. A save is asked only for a card the editor would send: what the fields lack (the name) is said first.
// State: features/flow/dialogs/useCardEditor.ts.
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import KvTiles from '../ui/KvTiles.vue'
import Note from '../ui/Note.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: Card | null }>()
const emit = defineEmits<{ close: [] }>()

const {
  ed,
  edit,
  isNew,
  title,
  ask,
  askDel,
  saveAsked,
  removeAsked,
  confirmAsk,
  last4,
  note,
  account,
  accountOpts,
  day,
  dayOpts,
  usage,
  usageOpts,
  usageNow,
} = useCardEditor(props, emit)
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('accounts.cardEditor.desc')"
    @close="ed.close"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.cardEditor.name')"
        req
        ><TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          :placeholder="t('accounts.cardEditor.namePh')"
          data-testid="cd-name"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.cardEditor.last4')"
        opt
        ><TextInput
          :id="id"
          v-model="last4"
          inputmode="numeric"
          autocomplete="off"
          :placeholder="t('accounts.editor.last4Ph')"
          data-testid="cd-last4"
      /></Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('accounts.cardEditor.account')"
      opt
      :hint="t('accounts.cardEditor.accountHint')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="account"
        :options="accountOpts"
        :title="t('accounts.cardEditor.account')"
        full
        :labelledby="lid"
        data-testid="cd-acc"
      />
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('accounts.cardEditor.day')"
      opt
      :hint="t('accounts.cardEditor.dayHint')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="day"
        :options="dayOpts"
        :title="t('accounts.cardEditor.day')"
        full
        :labelledby="lid"
        data-testid="cd-day"
      />
    </Field>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('accounts.cardEditor.usage')"
        opt
        :hint="`${t('accounts.cardEditor.usageHint')}\n${t('accounts.cardEditor.usageNote')}`"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="usage"
          :options="usageOpts"
          :title="t('accounts.cardEditor.usage')"
          full
          :labelledby="lid"
          data-testid="cd-usage"
        />
      </Field>
      <!-- the line of today's period, only when a day is picked (no empty line held for it) -->
      <span
        v-if="usageNow"
        class="m-0 text-13 leading-[1.45] text-ink-3 text-label! tabular-nums"
        data-testid="cd-usage-now"
        >{{ usageNow }}</span
      >
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('accounts.cardEditor.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        data-testid="cd-note"
    /></Field>
    <DangerBox
      v-if="!isNew"
      :title="t('fa.card.deleteHead')"
      :text="t('fa.card.deleteText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="ed.busy.value"
        @click="saveAsked"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <DeleteAskDialog
    v-if="askDel && edit && props.initial"
    :name="props.initial.name"
    :keep-label="t('fa.keep')"
    :busy="ed.busy.value"
    @close="askDel = false"
    @confirm="removeAsked"
  />

  <!-- a change of what a month is (spec 018 S-4): the month names stay, the dates they stand for change -->
  <Dialog
    v-if="ask"
    :title="t('settings.general.monthAskTitle')"
    :width="520"
    data-testid="month-ask"
    @close="ask = null"
  >
    <Note>{{ t('settings.general.monthAskBody') }}</Note>
    <KvTiles
      :items="[
        { k: t('settings.general.monthAskBefore'), v: ask.before },
        { k: t('settings.general.monthAskAfter'), v: ask.after },
      ]"
    />
    <span class="text-13 text-ink-3">{{ t('settings.general.monthAskKept') }}</span>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="ask = null"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="ed.busy.value"
        @click="confirmAsk"
        >{{ t('settings.general.monthAskOk') }}</Button
      >
    </template>
  </Dialog>
</template>
