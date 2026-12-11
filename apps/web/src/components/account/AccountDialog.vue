<script setup lang="ts">
import { splitOf, ymLabel } from '@allot/core/calc'
import type { Account } from '@allot/core/data/types'
import { toRefs } from 'vue'

import AccountStepAmount from '../../features/account/components/AccountStepAmount.vue'
import AccountStepBank from '../../features/account/components/AccountStepBank.vue'
import AccountStepBasic from '../../features/account/components/AccountStepBasic.vue'
import AccountStepMoney from '../../features/account/components/AccountStepMoney.vue'
import AccountStepSaving from '../../features/account/components/AccountStepSaving.vue'
import { useAccountForm, type AccountDialogProps } from '../../features/account/useAccountForm'
import { t, type MessageKey } from '../../i18n'
import { wonText } from '../../lib/format'
import { store } from '../../lib/store'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'

// 통장 추가·수정 — the one account dialog (spec 023 R-2, D-3): the money flow's AccountEditor and the Savings / Investment
// BudgetItemEditor merged, every field of both kept. The whole stored row goes back, so a field the dialog does not show
// for the chosen kind keeps its value. The state lives in features/account/useAccountForm; step 1 (기본 정보) and step 2
// (돈) are the AccountStep* components.
// An account that leaves 저축·투자 drops its monthly amount, ratio and phase amounts (the API keeps them for items only,
// as it did) — the dialog says so first. A stopped account (stopFrom) can be sent to again (다시 보내기). The API decides
// what is valid and its message is shown; delete asks first and says what goes with the account.
const props = defineProps<AccountDialogProps>()
const emit = defineEmits<{ close: []; saved: [row: Account] }>()

const form = useAccountForm(props, emit)
const { ed, edit, step, title, steps, startGroup, isNew, askDel, delAmount, delTransfers } =
  toRefs(form)
const { save, resume, next, confirmDelete } = form
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('accounts.editor.desc')"
    :width="680"
    :steps="steps"
    :step="step"
    data-testid="account-dialog"
    @close="ed.close"
  >
    <Note
      v-if="edit.stopFrom"
      warn
      data-testid="account-stopped"
    >
      {{ t('accounts.editor.stoppedText', { ym: ymLabel(edit.stopFrom) }) }}
      <Button
        sm
        :disabled="ed.busy"
        class="ml-2!"
        @click="resume"
        >{{ t('accounts.editor.resume') }}</Button
      >
    </Note>

    <template v-if="step === 1">
      <AccountStepBasic
        :form="form"
        :initial="props.initial"
      />
      <AccountStepBank :form="form" />
    </template>

    <template v-else>
      <template v-if="form.group">
        <AccountStepAmount :form="form" />
        <AccountStepSaving
          v-if="form.group === 'saving'"
          :form="form"
        />
      </template>
      <AccountStepMoney :form="form" />
    </template>

    <DangerBox
      v-if="!isNew"
      :title="t('fa.acc.deleteHead')"
      :text="startGroup ? t('budget.editor.deleteGroupText') : t('fa.acc.deleteText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        data-testid="ac-delete"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="ed.error"
      warn
      role="alert"
      >{{ ed.error }}</Note
    >
    <template #foot>
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step = 1"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{ t('common.stepOf', { n: step, total: 2 }) }}</span>
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 2"
        sm
        kind="pri"
        icon-end="chev-r"
        data-testid="ac-next"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="ed.busy"
        data-testid="ac-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit && props.initial"
    :title="t('common.deleteAsk', { name: props.initial.name })"
    :width="480"
    @close="askDel = false"
  >
    <Note v-if="startGroup">{{
      splitOf(startGroup, store.settings) === 'ratio'
        ? t('budget.editor.deleteBodyRatio', {
            amount: wonText(delAmount),
          })
        : t('budget.editor.deleteBodyAmount', {
            amount: wonText(delAmount),
            cat: t(`budget.${startGroup}.cat` as MessageKey),
          })
    }}</Note>
    <Note v-if="startGroup">{{ t('budget.editor.deleteBodyRecords') }}</Note>
    <Note
      v-if="delTransfers"
      data-testid="delete-note"
      >{{ t('transfers.deleteNote', { n: delTransfers }) }}</Note
    >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('fa.keep') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="ed.busy"
        data-testid="ac-delete-yes"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
