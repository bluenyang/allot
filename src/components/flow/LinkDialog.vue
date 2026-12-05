<script setup lang="ts">
// 통장 연결 (spec 013 S-5, spec 019 S-30/S-34; 0.1.10 rebuild in the kit's large dialog): every target with a drawn select of
// the account its money goes to, and the target's amount this month after its name. '연결 안 함' and the account the
// salary comes into are listed but cannot be chosen (each says why); a target that has one of them keeps it until another
// is picked. Saving writes only the targets whose account changed, one by one (stopped when the session ends).
// '+ 새 통장 추가' asks the page for the account editor (`newAccount`).
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { flowAt } from '../../lib/calc'
import { fmtMoney } from '../../lib/display'
import { thisYm } from '../../lib/month'
import { saveItem, sessionScope, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'

const emit = defineEmits<{ close: []; newAccount: [] }>()

const flow = computed(() => flowAt(store, thisYm()))
const payAcc = computed(() => flow.value.payAccountId)
const amountOf = (id: string) => flow.value.nodes.find((n) => n.targetId === id)?.amount ?? 0
const draft = ref<Record<string, string>>(
  Object.fromEntries(store.targets.map((x) => [x.id, x.accountId ?? ''])),
)
const opts = computed(() => [
  ['', t('payroll.accountNoneOff')] as const,
  ...store.accounts.map(
    (a) =>
      [a.id, a.id === payAcc.value ? t('payroll.accountIsPay', { name: a.name }) : a.name] as const,
  ),
])
const off = computed(() => ['', ...(payAcc.value ? [payAcc.value] : [])])
const error = ref('')
const busy = ref(false)
async function save() {
  const scope = sessionScope()
  busy.value = true
  error.value = ''
  try {
    for (const tg of store.targets.slice()) {
      if (!scope.alive()) return
      const next = draft.value[tg.id] || null
      if (next !== (tg.accountId ?? null)) await saveItem('targets', { ...tg, accountId: next })
    }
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
    :title="t('accounts.link.title')"
    :hint="t('accounts.link.desc')"
    data-testid="link-dialog"
    @close="emit('close')"
  >
    <Field
      v-for="tg in store.targets"
      :key="tg.id"
      v-slot="{ id, lid }"
      :label="`${tg.name} · ${fmtMoney(amountOf(tg.id))}`"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="draft[tg.id]!"
        :options="opts"
        :off="off"
        :title="tg.name"
        full
        :labelledby="lid"
        :data-testid="`lk-${tg.id}`"
      />
    </Field>
    <div class="hrow flex flex-wrap items-center gap-2.5">
      <Button
        sm
        data-testid="link-new-account"
        @click="emit('newAccount')"
        >{{ t('accounts.link.newAccount') }}</Button
      >
    </div>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span
        class="text-13 text-ink-3"
        style="flex-grow: 1; min-width: 0"
        >{{ t('accounts.link.foot') }}</span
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
</template>
