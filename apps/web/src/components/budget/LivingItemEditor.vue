<script setup lang="ts">
import type { LivingItem } from '@allot/core/data/types'
// 생활비 항목 추가·수정 (spec 013 S-2, S-4; spec 022 R-4, R-5: master's LivingItemEditor in the kit's large dialog, every
// field kept). Step 1: 분류 (chips 식비·교통·용돈·생필품·기타; 기타 → free text; pressing the chosen chip again chooses none;
// a stored value that is no chip stays as typed), 이름, 주로 쓰는 결제 수단 (chips, optional, pressing the chosen one
// clears it; a stored value that is no chip is kept as an extra chip). Step 2: 매달 금액, 언제부터 (this or next month, or
// the stored month as it is — null stays null), 구간별 금액 (optional, one field per phase; empty = the monthly amount),
// 메모. Delete asks first. Every change goes to the API (useEditor).
import { toRefs } from 'vue'

import LivingStepAmount from '../../features/living/components/LivingStepAmount.vue'
import LivingStepBasic from '../../features/living/components/LivingStepBasic.vue'
import { useLivingForm } from '../../features/living/useLivingForm'
import { t } from '../../i18n'
import { wonText } from '../../lib/format'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{ initial: LivingItem | null }>()
const emit = defineEmits<{ close: [] }>()

const form = useLivingForm(props, emit)
const { ed, edit, step, isNew, title, steps, askDel, delAmount } = toRefs(form)
const { next, save, confirmDelete } = form
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('budget.v.editorDescLiving')"
    :width="680"
    :steps="steps"
    :step="step"
    data-testid="living-editor"
    @close="ed.close"
  >
    <template v-if="step === 1">
      <LivingStepBasic :form="form" />
    </template>

    <template v-else>
      <LivingStepAmount :form="form" />
    </template>

    <DangerBox
      v-if="!isNew"
      :title="t('budget.editor.deleteLiving')"
      :text="t('budget.editor.deleteLivingText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        data-testid="lv-delete"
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
      <span class="grow text-13 text-ink-3">{{
        step < 2 ? t('common.stepOf', { n: step, total: 2 }) : t('budget.v.saveNow')
      }}</span>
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
        data-testid="lv-next"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="ed.busy"
        data-testid="lv-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit && props.initial"
    :title="t('budget.editor.deleteTitleLiving', { name: props.initial.name })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('budget.editor.deleteBodyLiving', { amount: wonText(delAmount) }) }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('budget.editor.keep') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="ed.busy"
        data-testid="lv-delete-yes"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
