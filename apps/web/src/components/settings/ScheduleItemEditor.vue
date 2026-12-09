<script setup lang="ts">
import type { DayShift, ScheduleItem } from '@allot/core/data/types'
// 기준 일정 추가·수정 (spec 013 S-22, A-36; spec 018 S-1; spec 022: the kit's large dialog): a monthly date of the user's
// own — name, day (1–31), money in or out, its own weekend and holiday rule, account (optional), note (optional). No
// amount. useEditor; the API decides what is valid and its message is shown. Delete is asked first.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: ScheduleItem | null }>()
const emit = defineEmits<{ close: [] }>()

const blank = (): ScheduleItem => ({
  id: '',
  name: '',
  day: 1,
  accountId: null,
  direction: 'out',
  note: '',
  shift: 'none',
})
const ed = useEditor('schedules', blank, (x) => (!x.name.trim() ? t('schedule.needName') : null))
const edit = ed.item
ed.open(props.initial ?? undefined)
watch(edit, (v) => {
  if (!v) emit('close')
})
const title = props.initial ? t('schedule.editTitle') : t('schedule.addTitle')
const askDel = ref(false)

// '' in a drawn select is "none" (null); the days are their numbers' text
const account = computed({
  get: () => edit.value?.accountId ?? '',
  set: (v: string) => {
    edit.value!.accountId = v || null
  },
})
const accountOpts = computed(() => [
  ['', t('schedule.accountNone')] as const,
  ...store.accounts.map((a) => [a.id, a.name] as const),
])
const day = computed({
  get: () => String(edit.value?.day ?? 1),
  set: (v: string) => {
    edit.value!.day = Number(v)
  },
})
const dayOpts = Array.from(
  { length: 31 },
  (_, i) => [String(i + 1), t('schedule.dayOf', { n: i + 1 })] as const,
)
const dir = computed({
  get: () => edit.value?.direction ?? 'out',
  set: (v: ScheduleItem['direction']) => {
    edit.value!.direction = v
  },
})
const DIRS = computed(() => [
  { id: 'in' as const, label: t('schedule.dirIn') },
  { id: 'out' as const, label: t('schedule.dirOut') },
])
const shift = computed<DayShift>({
  get: () => edit.value?.shift ?? 'none',
  set: (v) => {
    edit.value!.shift = v
  },
})
const SHIFTS = computed(() =>
  (['before', 'none', 'after'] as const).map((id) => ({
    id,
    label: t(`settings.general.shiftShort.${id}`),
  })),
)
const note = computed({
  get: () => edit.value?.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})
function remove() {
  askDel.value = false
  void ed.remove()
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('schedule.desc')"
    data-testid="sched-editor"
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
    >
      <Dropdown
        :id="id"
        v-model="day"
        :options="dayOpts"
        :title="t('schedule.day')"
        full
        :labelledby="lid"
        data-testid="si-day"
      />
    </Field>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="si-dir"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('schedule.direction') }}</span
      ><Seg
        class="flex! w-full!"
        v-model="dir"
        :items="DIRS"
        labelledby="si-dir"
      />
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="si-shift"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('settings.general.shiftLabel') }}</span
      ><Seg
        class="flex! w-full!"
        v-model="shift"
        :items="SHIFTS"
        labelledby="si-shift"
      />
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('schedule.account')"
      opt
      as-button
    >
      <Dropdown
        :id="id"
        v-model="account"
        :options="accountOpts"
        :title="t('schedule.account')"
        full
        :labelledby="lid"
        data-testid="si-acc"
      />
    </Field>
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
    <DangerBox
      v-if="edit.id"
      :title="t('common.delete')"
      :text="t('common.deleteAskNote')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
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
    v-if="askDel && edit"
    :title="t('common.deleteAsk', { name: edit.name })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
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
        :disabled="ed.busy.value"
        @click="remove"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
