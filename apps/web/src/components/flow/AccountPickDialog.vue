<script setup lang="ts">
import { bankLine } from '@allot/core/accounts'
// 통장 고르기 (spec 027 D-4): the accounts as choice cards (the bank line and role under each name), for whatever the
// caller links — a target (PickAccountDialog), the account the salary comes into, a card's paying account. An account
// in `off` is shown, not chosen, with why; `none` is one more card shown, never chosen (a target's 연결 안 함). `warnOf`
// says what picking an account would change besides (e.g. the targets it unlinks). '+ 새 통장' asks the page for the
// account editor (`newAccount`). Saving calls `save` with the pick (nothing when it is the current one) and closes.
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { store } from '../../lib/store'
import Button from '../ui/Button.vue'
import ChoiceCards from '../ui/ChoiceCards.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{
  title: string
  hint?: string
  current: string | null
  off?: Readonly<Record<string, string>>
  none?: { label: string; why: string }
  warnOf?: (id: string) => string | null
  save: (id: string) => Promise<void>
}>()
const emit = defineEmits<{ close: []; newAccount: [] }>()

const draft = ref(props.current ?? '')
const error = ref('')
const busy = ref(false)
const items = computed(() => [
  ...store.accounts.map((a) => ({
    id: a.id,
    label: a.name,
    desc: props.off?.[a.id] ?? ([bankLine(a), a.role].filter(Boolean).join(' · ') || undefined),
    off: !!props.off?.[a.id],
  })),
  ...(props.none ? [{ id: '', label: props.none.label, desc: props.none.why, off: true }] : []),
])
const warn = computed(() => (draft.value ? (props.warnOf?.(draft.value) ?? null) : null))
async function submit() {
  if (!draft.value) return
  busy.value = true
  error.value = ''
  try {
    if (draft.value !== (props.current ?? '')) await props.save(draft.value)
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
    :title="title"
    :hint="hint"
    data-testid="pick-account"
    @close="emit('close')"
  >
    <ChoiceCards
      v-model="draft"
      :items="items"
      :cols="2"
      :label="t('flow.account')"
    />
    <div class="flex flex-wrap items-center gap-2.5">
      <Button
        sm
        data-testid="pick-new-account"
        @click="emit('newAccount')"
        >{{ t('flow.link.newAccount') }}</Button
      >
      <span class="text-13 text-ink-3">{{ t('flow.link.newHint') }}</span>
    </div>
    <Note
      v-if="warn"
      warn
      data-testid="pick-warn"
      >{{ warn }}</Note
    >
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
        :disabled="busy || !draft"
        @click="submit"
        >{{ t('flow.link.save') }}</Button
      >
    </template>
  </Dialog>
</template>
