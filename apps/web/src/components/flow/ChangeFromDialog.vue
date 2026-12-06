<script setup lang="ts">
// 보내는 통장 바꾸기 (spec 019 S-16, S-30; rc2-7b; 0.1.10 rebuild in the kit's large dialog): the account a fixed target or a
// regular transfer is sent from. The new sending account (a drawn select), then what the change does, said before it is
// made — the plan lines of `targetToTransfers` / `transferToTarget` (src/lib/send-change.ts) — and its changes as one
// change set (`saveBatch`, one undo); a transfer moved to another account changes only its sending account. When it
// cannot be made the reason is said instead. Nothing before the month looked at moves; a past month is said in the foot.

import { useChangeFrom } from '../../features/flow/dialogs/useChangeFrom'
import { t } from '../../i18n'
import { startsInPast } from '../../lib/month'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{
  kind: 'target' | 'transfer'
  id: string
  ym: string
  payName: string
}>()
const emit = defineEmits<{ close: []; done: [] }>()

const { to, error, busy, name, opts, plan, save } = useChangeFrom(props, emit)
</script>

<template>
  <Dialog
    :title="t('flow.change.title', { name })"
    :width="680"
    data-testid="change-dialog"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('flow.change.newFrom')"
      req
      as-button
    >
      <Dropdown
        :id="id"
        v-model="to"
        :options="opts"
        :title="t('flow.change.newFrom')"
        full
        :labelledby="lid"
        data-testid="ch-from"
      />
    </Field>
    <div
      v-if="plan.lines.length"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="change-plan"
    >
      <span
        v-for="(l, i) in plan.lines"
        :key="i"
        :class="[
          l.run ? 'tabular-nums' : 'm-0 text-13 leading-[1.45] text-ink-3',
          l.run ? undefined : 'text-label',
        ]"
        :style="l.run ? { paddingLeft: '16px', fontWeight: 600 } : undefined"
        :data-run="l.run ? '' : undefined"
        >{{ l.text }}</span
      >
    </div>
    <Note
      v-else-if="plan.why"
      warn
      data-testid="change-why"
      >{{ plan.why }}</Note
    >
    <Note
      v-if="error && error !== plan.why"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span
        class="min-w-0 grow text-13 font-semibold text-ink-3 text-warn-ink!"
        role="status"
        data-testid="past-warn"
        >{{ startsInPast(ym) ? t('flow.pastWarn') : '' }}</span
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
        >{{ t('flow.change.save') }}</Button
      >
    </template>
  </Dialog>
</template>
