<script setup lang="ts">
// 결제 통장 바꾸기 (rc2-8d; 0.1.10 rebuild in the kit's large dialog): the account a card's bills are paid from, changed in
// place — the card is saved as the card editor saves it with only its paying account changed (none allowed). Unchanged,
// nothing is sent. The API's message is shown.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { saveItem, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{ cardId: string }>()
const emit = defineEmits<{ close: [] }>()

const card = computed(() => store.cards.find((x) => x.id === props.cardId) ?? null)
watch(card, (c) => {
  if (!c) emit('close')
})
const draft = ref(card.value?.accountId ?? '')
const opts = computed(() => [
  ['', t('accounts.cardEditor.accountNone')] as const,
  ...store.accounts.map((a) => [a.id, a.name] as const),
])
const error = ref('')
const busy = ref(false)
async function save() {
  const c = card.value
  if (!c) return
  if ((draft.value || null) === c.accountId) {
    emit('close')
    return
  }
  busy.value = true
  error.value = ''
  try {
    await saveItem('cards', { ...c, accountId: draft.value || null })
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
    v-if="card"
    :title="t('flow.cardPay.title', { name: card.name })"
    :hint="t('flow.cardPay.desc')"
    data-testid="card-pay"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('flow.cardPay.label')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="draft"
        :options="opts"
        :title="t('flow.cardPay.label')"
        full
        :labelledby="lid"
        data-testid="cp-acc"
      />
    </Field>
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
</template>
