<script setup lang="ts">
import type { Debt } from '@allot/core/data/types'
// 부채 추가·수정 (spec 010 S-9, EV-33..36, D-7; spec 022 R-4: the kit's large dialog with two steps): 기본 정보 and 상환.
// The 금리 is any text (a plain number is shown as a percentage, other text as typed; empty is allowed); the 원금 takes
// everything a number field took (0, pasted digits, decimals; S-10); 상환 방식 is one of three or any text under 기타
// (pressing the chosen one again clears it: Chips `clearable`); 계획 is a two-line text. useEditor; delete asks first.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { DEBT_METHODS, debtMethodLabel, isDebtMethod } from '../../lib/labels'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import Chips from '../ui/Chips.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: Debt | null }>()
const emit = defineEmits<{ close: [] }>()

/** the step shown, 1-based (the kit's Dialog) */
const step = ref(1)
const blank = (): Debt => ({ id: '', name: '', principal: 0, rate: '', method: '', plan: '' })
function validate(d: Debt) {
  if (!d.name.trim()) {
    step.value = 1
    return t('timeline.needItemName')
  }
  if (typeof d.principal !== 'number' || !(d.principal >= 0)) {
    step.value = 1
    return t('timeline.needPrincipal')
  }
  return null
}
const ed = useEditor('debts', blank, validate)
const edit = ed.item
ed.open(props.initial ?? undefined)
watch(edit, (v) => {
  if (!v) emit('close')
})
const title = props.initial ? t('timeline.editDebt') : t('timeline.addDebt')
const steps = computed(() => [t('timeline.stepBasic'), t('timeline.stepRepay')])
function next() {
  const problem = validate(edit.value!)
  if (problem) {
    ed.error.value = problem
    return
  }
  ed.error.value = ''
  step.value = 2
}

const principal = computed({
  get: () => (typeof edit.value!.principal === 'number' ? edit.value!.principal : null),
  set: (v: number | null) => {
    edit.value!.principal = v as number
  },
})

// 상환 방식: a stored value that is none of the three is the text of 기타; an empty one selects nothing.
const OTHER = 'other'
const otherOpen = ref(!!props.initial?.method && !isDebtMethod(props.initial.method))
const other = ref(otherOpen.value ? props.initial!.method : '')
const methodOpts = computed(() => [
  ...DEBT_METHODS.map((m) => ({ id: m as string, label: debtMethodLabel(m) })),
  { id: OTHER, label: t('timeline.methodOther') },
])
const method = computed({
  get: () =>
    otherOpen.value
      ? OTHER
      : edit.value && isDebtMethod(edit.value.method)
        ? edit.value.method
        : '',
  set: (id: string) => {
    if (id === OTHER) {
      otherOpen.value = true
      edit.value!.method = other.value
    } else {
      otherOpen.value = false
      edit.value!.method = id
    }
  },
})
function clearMethod() {
  if (otherOpen.value) return // 기타 pressed again stays 기타 with its text, as before
  otherOpen.value = false
  edit.value!.method = ''
}
watch(other, (v) => {
  if (otherOpen.value && edit.value) edit.value.method = v
})
const asking = ref(false)
async function remove() {
  asking.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :steps="steps"
    :step="step"
    @close="ed.close"
  >
    <template v-if="step === 1">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('timeline.item')"
        req
        ><TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          :placeholder="t('timeline.itemPh')"
          data-testid="db-name"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('timeline.principal')"
        req
        :hint="t('timeline.principalHint')"
        ><MoneyInput
          :id="id"
          v-model="principal"
          data-testid="db-principal"
      /></Field>
    </template>
    <template v-else>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('timeline.rate')"
        :hint="t('timeline.rateHint')"
        ><TextInput
          :id="id"
          v-model="edit.rate"
          autocomplete="off"
          :placeholder="t('timeline.ratePh')"
          data-testid="db-rate"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ lid }"
        :label="t('timeline.method')"
        as-button
      >
        <div class="flex flex-col gap-2">
          <Chips
            v-model="method"
            :items="methodOpts"
            :labelledby="lid"
            clearable
            data-testid="db-method"
            @clear="clearMethod"
          />
          <TextInput
            v-if="otherOpen"
            v-model="other"
            autocomplete="off"
            :aria-label="t('timeline.methodOtherLabel')"
            :placeholder="t('timeline.methodOtherPh')"
            data-testid="db-method-other"
          />
        </div>
      </Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('timeline.plan')"
        :hint="t('timeline.planHint')"
        ><TextArea
          :id="id"
          v-model="edit.plan"
          :placeholder="t('timeline.planPh')"
          data-testid="db-plan"
      /></Field>
    </template>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <Button
        v-if="edit.id"
        sm
        kind="bad"
        icon="trash"
        @click="asking = true"
        >{{ t('common.delete') }}</Button
      >
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step = 1"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3"
        >{{ t('common.stepOf', { n: step, total: 2 }) }} · {{ t('timeline.saveHint') }}</span
      >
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
        data-testid="db-next"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="ed.busy.value"
        data-testid="db-save"
        @click="ed.save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
  <Dialog
    v-if="asking && edit"
    :title="
      props.initial?.name.trim()
        ? t('common.deleteAsk', { name: props.initial.name.trim() })
        : t('common.deleteAskPlain')
    "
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
        :disabled="ed.busy.value"
        @click="remove"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
