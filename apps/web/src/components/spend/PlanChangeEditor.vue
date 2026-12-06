<script setup lang="ts">
import type { PlanChange } from '@allot/core/data/types'

// 플랜 전환 예약·수정 (spec 010 S-7; spec 022 R-5: the kit's large dialog, the same two steps and fields), 대상 · 적용일
// and 새 플랜 · 금액. Every field of the change stays optional as it is (S-10): VAT, 상태 and "그대로" choices, and a
// cancelled subscription is still a target (re-subscribing is a plan change). 예약 취소 (edit mode) asks first.
import ChangeStepPlan from '../../features/spend/plan/components/ChangeStepPlan.vue'
import ChangeStepTarget from '../../features/spend/plan/components/ChangeStepTarget.vue'
import { useChangeForm } from '../../features/spend/plan/useChangeForm'
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{ initial: PlanChange | null }>()
const emit = defineEmits<{ close: [] }>()

const form = useChangeForm(props.initial, () => emit('close'))
const { edit, step, steps, title, error, busy, close, next, save, askDel, confirmDelete } = form
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :width="680"
    :steps="steps"
    :step="step"
    @close="close"
  >
    <ChangeStepTarget
      v-if="step === 1"
      :form="form"
    />

    <ChangeStepPlan
      v-else
      :form="form"
    />

    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step = 1"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{
        step === 2 ? t('subscriptions.saveHint') : t('common.stepOf', { n: step, total: 2 })
      }}</span>
      <Button
        sm
        kind="ghost"
        @click="close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 2"
        sm
        kind="pri"
        icon-end="chev-r"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="busy"
        data-testid="pc-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit"
    :title="t('subscriptions.cancelChangeTitle')"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('subscriptions.cancelChangeBody') }}</Note>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('subscriptions.keepChange') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        @click="confirmDelete"
        >{{ t('subscriptions.cancelChange') }}</Button
      >
    </template>
  </Dialog>
</template>
