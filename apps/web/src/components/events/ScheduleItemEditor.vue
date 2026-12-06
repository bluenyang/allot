<script setup lang="ts">
import type { DayShift, ScheduleItem } from '@allot/core/data/types'
// 기준 일정 추가·수정 (spec 013 S-22, A-36; spec 022 R-4: the kit's large dialog, reached from 일정's 일정 추가): a monthly
// date of the user's own — name, day (1–31), money in or out, its own weekend and holiday rule (spec 018 S-1), account
// (optional), note (optional). No amount: it is not part of the distribution or transfer. useEditor; the API decides
// what is valid and its message is shown. `day` starts a new one on the day chosen in the calendar. Delete asks first.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: ScheduleItem | null; day?: number }>()
const emit = defineEmits<{ close: [] }>()

const blank = (): ScheduleItem => ({
  id: '',
  name: '',
  day: props.day ?? 1,
  accountId: null,
  direction: 'out',
  note: '',
  shift: 'none',
})
const ed = useEditor('schedules', blank, (x) => (!x.name.trim() ? t('schedule.needName') : null))
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value) edit.value.shift ??= 'none'
watch(edit, (v) => {
  if (!v) emit('close')
})
const title = props.initial ? t('schedule.editTitle') : t('schedule.addTitle')

// the drawn select takes string keys: the day as its number's text (the stored value is always listed); '' = no account
const dayOpts = computed(() => {
  const d = edit.value?.day
  const days = Array.from({ length: 31 }, (_, i) => i + 1)
  if (typeof d === 'number' && !days.includes(d)) days.push(d)
  return days.map((n) => [String(n), t('schedule.dayOf', { n })] as const)
})
const dayModel = computed({
  get: () => String(edit.value!.day),
  set: (v: string) => {
    edit.value!.day = Number(v)
  },
})
const accountOpts = computed(() => {
  const list: (readonly [string, string])[] = [
    ['', t('schedule.accountNone')],
    ...store.accounts.map((a) => [a.id, a.name] as const),
  ]
  const cur = edit.value?.accountId
  if (cur && !store.accounts.some((a) => a.id === cur)) list.push([cur, cur])
  return list
})
const account = computed({
  get: () => edit.value!.accountId ?? '',
  set: (v: string) => {
    edit.value!.accountId = v || null
  },
})
const dirs = computed(() => [
  { id: 'in' as const, label: t('schedule.dirIn') },
  { id: 'out' as const, label: t('schedule.dirOut') },
])
const shifts = computed(() =>
  (['before', 'none', 'after'] as const).map((id) => ({
    id: id as DayShift,
    label: t(`settings.general.shiftShort.${id}`),
  })),
)
const note = computed({
  get: () => edit.value!.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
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
    :hint="t('schedule.desc')"
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('schedule.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :placeholder="t('schedule.namePh')"
        data-testid="si-name"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('schedule.day')"
      :hint="t('schedule.dayHint')"
      as-button
      ><Dropdown
        :id="id"
        v-model="dayModel"
        :options="dayOpts"
        :title="t('schedule.day')"
        full
        :labelledby="lid"
        data-testid="si-day"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ lid }"
      :label="t('schedule.direction')"
      as-button
      ><Seg
        class="flex! w-full!"
        v-model="edit.direction"
        :items="dirs"
        :labelledby="lid"
        data-testid="si-dir"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ lid }"
      :label="t('settings.general.shiftLabel')"
      as-button
      ><Seg
        class="flex! w-full!"
        v-model="edit.shift"
        :items="shifts"
        :labelledby="lid"
        data-testid="si-shift"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('schedule.account')"
      opt
      as-button
      ><Dropdown
        :id="id"
        v-model="account"
        :options="accountOpts"
        :title="t('schedule.account')"
        full
        :labelledby="lid"
        data-testid="si-acc"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('schedule.note')"
      opt
      ><TextInput
        :id="id"
        v-model="note"
        autocomplete="off"
        data-testid="si-note"
    /></Field>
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
      <span class="grow text-13 text-ink-3">{{ t('schedule.foot') }}</span>
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="ed.busy.value"
        data-testid="si-save"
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
