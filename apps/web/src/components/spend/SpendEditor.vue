<script setup lang="ts">
import type { Spending } from '@allot/core/data/types'
// 지출 추가·수정 (spec 011 S-2, S-3, S-4, S-6, S-8; spec 022 R-4, R-5: the kit's large dialog, the same three steps and
// fields as before) — 무엇을 샀나요, 내는 방식, 회차 확인 — for a one-off spending of the 일반 tab (a lump sum) and of the
// 할부 tab (card installment, split, buffer use). The rounds are worked out by `planRounds` (calc.ts) and shown on the
// last step before they are saved; the saved spending carries them in its body. Edit mode opens with the stored values.
// While the inputs that decide the rounds are as they were, the stored rounds are saved untouched; once one is changed
// the rounds are worked out again and the editor says so first (A-22). Delete asks first. Spec 013: a card payment may
// name its card (S-13), and 버퍼 사용 (S-8) pays the card bill from the buffer of the card's paying account.
// The state and rules live in `features/spend/editor/` (`useSpendEditor`); the steps are components there.
import { toRefs } from 'vue'

import StepBought from '../../features/spend/editor/components/StepBought.vue'
import StepHow from '../../features/spend/editor/components/StepHow.vue'
import StepHowDates from '../../features/spend/editor/components/StepHowDates.vue'
import StepRounds from '../../features/spend/editor/components/StepRounds.vue'
import { useSpendEditor } from '../../features/spend/editor/useSpendEditor'
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{
  initial: Spending | null
  /** which tab asked for a new one: decides how it starts (일시불 or 카드 할부) */ start?:
    | 'general'
    | 'inst'
}>()
const emit = defineEmits<{ close: [] }>()

const f = useSpendEditor(props, () => emit('close'))
const { onSave, confirmReplan, confirmDelete, next, close, I } = f
const { edit, error, busy, step, steps, title, askDel, askRe, marks } = toRefs(f)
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
    <!-- 1/3 무엇을 샀나요 -->
    <StepBought v-if="step === 1" />

    <!-- 2/3 내는 방식 -->
    <template v-else-if="step === 2">
      <StepHow />
      <StepHowDates />
    </template>

    <!-- 3/3 회차 확인 -->
    <StepRounds v-else />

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
        @click="step--"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{
        step === 3 ? t('spending.ed.foot') : t('common.stepOf', { n: step, total: 3 })
      }}</span>
      <Button
        sm
        kind="ghost"
        @click="close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 3"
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
        data-testid="sp-save"
        @click="onSave"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit"
    :title="t('spending.ed.deleteTitle', { name: I?.name ?? '' })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('spending.ed.deleteBody') }}</Note>
    <span class="text-13 text-ink-3">{{ t('spending.ed.deleteHint') }}</span>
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

  <Dialog
    v-if="askRe && edit"
    :title="t('spending.ed.replanTitle')"
    :width="480"
    @close="askRe = false"
  >
    <Note warn>{{ t('spending.ed.replanText', { marks }) }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askRe = false"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="confirmReplan"
        >{{ t('spending.ed.replanConfirm') }}</Button
      >
    </template>
  </Dialog>
</template>
