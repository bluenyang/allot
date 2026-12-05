<script setup lang="ts">
// 월급 (spec 014 S-2; 0.1.10 rebuild in the kit's large dialog): the salary is no income row; its expected amount is
// settings.netPay and its day settings.payDay. This dialog writes both through the settings save, as 돈의 흐름's 월
// 실수령 and 설정 › 기준 일정 do; those stay where they are. The values go as typed: the API decides what is valid and
// its message is shown. Under a pay basis the pay day is what a month is: a save that changes it is asked first with the
// same question as 설정 (spec 018 S-4, review 6 finding 1). Cancelled, nothing is saved and the form stays as typed.
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { monthChange } from '../../lib/month'
import { saveSettings, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import KvTiles from '../ui/KvTiles.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'

const emit = defineEmits<{ close: [] }>()

const pay = ref<number | null>(store.settings.netPay)
const day = ref(String(store.settings.payDay))
const error = ref('')
const busy = ref(false)
// the stored day is always one of 1–31
const dayOpts = computed(() =>
  Array.from(
    { length: 31 },
    (_, i) => [String(i + 1), t('income.editor.dayOf', { n: i + 1 })] as const,
  ),
)

const ask = ref<{ before: string; after: string } | null>(null)
function save() {
  if (typeof pay.value !== 'number') return void (error.value = t('income.needAmount'))
  const change = monthChange({ settings: { payDay: Number(day.value) } })
  if (change) return void (ask.value = change)
  return write()
}
async function write() {
  if (typeof pay.value !== 'number') return
  ask.value = null
  busy.value = true
  error.value = ''
  try {
    await saveSettings({ netPay: pay.value, payDay: Number(day.value) })
    emit('close')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog
    :title="t('income.salaryEditor.title')"
    :hint="t('income.salaryEditor.desc')"
    @close="emit('close')"
  >
    <Field
      v-slot="{ id }"
      :label="t('income.salaryEditor.amount')"
      req
      ><MoneyInput
        :id="id"
        v-model="pay"
        data-testid="sal-amount"
    /></Field>
    <Field
      v-slot="{ id, lid }"
      :label="t('income.salaryEditor.day')"
      :hint="t('income.salaryEditor.dayHint')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="day"
        :options="dayOpts"
        :title="t('income.salaryEditor.day')"
        full
        :labelledby="lid"
        data-testid="sal-day"
      />
    </Field>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span
        class="text-13 text-ink-3"
        style="flex-grow: 1"
        >{{ t('income.foot') }}</span
      >
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <!-- the question before a save that moves what a month is (as 설정's) -->
  <Dialog
    v-if="ask"
    :title="t('settings.general.monthAskTitle')"
    :hint="t('settings.general.monthAskBody')"
    :width="480"
    @close="ask = null"
  >
    <div data-testid="month-ask">
      <KvTiles
        :items="[
          { k: t('settings.general.monthAskBefore'), v: ask.before },
          { k: t('settings.general.monthAskAfter'), v: ask.after },
        ]"
      />
    </div>
    <Note>{{ t('settings.general.monthAskKept') }}</Note>
    <template #foot>
      <span style="flex-grow: 1" />
      <Button
        sm
        kind="ghost"
        @click="ask = null"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="write"
        >{{ t('settings.general.monthAskOk') }}</Button
      >
    </template>
  </Dialog>
</template>
