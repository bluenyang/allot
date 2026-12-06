<script setup lang="ts">
import type { PlanChange, Subscription } from '@allot/core/data/types'

// 구독 추가·수정 (spec 010 S-7; spec 022 R-5: the kit's large dialog, the same two steps and fields), 기본 정보 and 결제.
// Edit mode ends step 2 with 해지로 바꾸기 and 구독 삭제 (asks first). Every change goes through the API (useEditor). The
// amount takes everything a number field took (S-10). Step 1 also asks how it is paid (spec 018 S-8): 없음, a card or an
// account — apart from the payment path of step 2. A plan change in force at the page's month is named, with a button
// to edit it (`editChange`).
import SubStepBasic from '../../features/spend/subs/components/SubStepBasic.vue'
import SubStepPlan from '../../features/spend/subs/components/SubStepPlan.vue'
import { useSubForm } from '../../features/spend/subs/useSubForm'
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{
  initial: Subscription | null
  /** the page's month, for the "전환 적용 중" note */ ym: string
}>()
const emit = defineEmits<{ close: []; editChange: [c: PlanChange] }>()

const form = useSubForm(
  props.initial,
  () => props.ym,
  () => emit('close'),
)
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
    <SubStepBasic
      v-if="step === 1"
      :form="form"
    />

    <SubStepPlan
      v-else
      :form="form"
      :ym="ym"
      @edit-change="emit('editChange', $event)"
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
        data-testid="sub-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit"
    :title="t('subscriptions.deleteTitle', { name: props.initial?.name ?? '' })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('subscriptions.deleteBody') }}</Note>
    <span class="text-13 text-ink-3">{{ t('subscriptions.deleteHint') }}</span>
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
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
