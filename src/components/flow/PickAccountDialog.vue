<script setup lang="ts">
// 통장 고르기 for one target (canvas NextFlowLink; spec 019 S-30, S-34; 0.1.10 rebuild in the kit's large dialog): the
// accounts as choice cards (the bank line and role under each name). The account the salary comes into is shown, not
// chosen, with why (S-30); '연결 안 함' is shown, not chosen, with why (S-34: a target needs an account). '+ 새 통장' asks the
// page for the account editor (`newAccount`). Saving writes the target with the account picked (nothing when unchanged).
// The amount in the line is the target's in the month `ym` (this month when not given), as the map shows it.
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { bankLine } from '../../lib/accounts'
import { flowAt } from '../../lib/calc'
import { fmtMoney } from '../../lib/display'
import { thisYm } from '../../lib/month'
import { saveItem, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import ChoiceCards from '../ui/ChoiceCards.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{
  targetId: string
  /** the month whose amount the line names; this month when left out */ ym?: string
}>()
const emit = defineEmits<{ close: []; newAccount: [] }>()

const target = computed(() => store.targets.find((x) => x.id === props.targetId) ?? null)
const payAcc = computed(() =>
  store.accounts.some((a) => a.id === store.settings.payAccountId)
    ? store.settings.payAccountId!
    : null,
)
const amount = computed(
  () =>
    flowAt(store, props.ym ?? thisYm()).nodes.find((n) => n.targetId === props.targetId)?.amount ??
    0,
)
const draft = ref(target.value?.accountId ?? '')
const error = ref('')
const busy = ref(false)
const items = computed(() => [
  ...store.accounts.map((a) => ({
    id: a.id,
    label: a.name,
    desc:
      a.id === payAcc.value
        ? t('flow.link.isPay')
        : [bankLine(a), a.role].filter(Boolean).join(' · ') || undefined,
    off: a.id === payAcc.value,
  })),
  { id: '', label: t('flow.link.none'), desc: t('flow.link.noneOff'), off: true },
])
async function save() {
  const tg = target.value
  if (!tg) return
  busy.value = true
  error.value = ''
  try {
    if ((draft.value || null) !== (tg.accountId ?? null))
      await saveItem('targets', { ...tg, accountId: draft.value || null })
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
    v-if="target"
    :title="t('flow.link.title', { name: target.name })"
    :hint="t('flow.link.desc', { amount: fmtMoney(amount) })"
    data-testid="pick-account"
    @close="emit('close')"
  >
    <ChoiceCards
      v-model="draft"
      :items="items"
      :cols="2"
      :label="t('flow.account')"
    />
    <div class="hrow flex flex-wrap items-center gap-2.5">
      <Button
        sm
        data-testid="pick-new-account"
        @click="emit('newAccount')"
        >{{ t('flow.link.newAccount') }}</Button
      >
      <span class="text-13 text-ink-3">{{ t('flow.link.newHint') }}</span>
    </div>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span style="flex-grow: 1" />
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
        >{{ t('flow.link.save') }}</Button
      >
    </template>
  </Dialog>
</template>
