<script setup lang="ts">
import type { HolidaySet } from '@allot/core/data/types'
// 공휴일 세트 추가·수정 (spec 010 S-11; spec 022: the kit's large dialog with its step line): 1 세트 (name), 2 규칙 (rows:
// name, dates or a repeat rule, substitute day; src/lib/holiday-rows.ts keeps what the rows do not show). useEditor; the
// API decides what is valid. Delete is asked first.
import { computed, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { emptyRow, toRows, toRules, type RuleRow } from '../../lib/holiday-rows'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: HolidaySet | null }>()
const emit = defineEmits<{ close: [] }>()
const g = (k: string, vars?: Record<string, string | number>) =>
  t(`settings.general.${k}` as MessageKey, vars)

const ed = useEditor(
  'holidaySets',
  () => ({ id: '', name: '', enabled: true, builtin: null, rules: [] }),
  (s) =>
    !s.name.trim()
      ? g('needSetName')
      : !s.rules.length
        ? g('needRule')
        : s.rules.some((r) => !r.name)
          ? g('needRuleName')
          : null,
)
const edit = ed.item
ed.open(props.initial ?? undefined)
watch(edit, (v) => {
  if (!v) emit('close')
})
const rows = ref<RuleRow[]>(props.initial ? toRows(props.initial.rules) : [emptyRow()])
const step = ref(1)
const askDel = ref(false)
const KINDS = computed(
  () =>
    [
      ['dates', g('kindDates')],
      ['rrule', g('kindRrule')],
    ] as const,
)
const SUBS = computed(
  () =>
    [
      ['', t('common.none')],
      ['SU', g('subSU')],
      ['SA', g('subSA')],
      ['SA,SU', g('subBoth')],
    ] as const,
)
function next() {
  if (!edit.value?.name.trim()) {
    ed.error.value = g('needSetName')
    return
  }
  ed.error.value = ''
  step.value = 2
}
function save() {
  if (edit.value) edit.value.rules = toRules(rows.value)
  return ed.save()
}
function remove() {
  askDel.value = false
  void ed.remove()
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="edit.id ? g('setEditTitle') : g('setAddTitle')"
    :hint="g('setDesc')"
    :steps="[g('stepSet'), g('stepRules')]"
    :step="step"
    :width="640"
    data-testid="hol-editor"
    @close="ed.close"
  >
    <template v-if="step === 1">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="g('setName')"
        req
        :hint="g('setNameHint')"
        ><TextInput
          :id="id"
          v-model="edit.name"
          :placeholder="g('setNamePh')"
          data-testid="hs-name"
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
    </template>
    <template v-else>
      <fieldset
        v-for="(r, i) in rows"
        :key="i"
        class="setrule m-0 flex min-w-0 flex-col gap-3.5 rounded-[10px] border border-line p-3.5"
      >
        <legend class="px-1.5 py-0 text-12 font-semibold text-ink-3">
          {{ g('ruleNo', { n: i + 1 }) }}
        </legend>
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="g('ruleName')"
          ><TextInput
            :id="id"
            v-model="r.name"
            :placeholder="g('ruleNamePh')"
        /></Field>
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="g('ruleKind')"
          as-button
          ><Dropdown
            :id="id"
            :model-value="r.kind"
            @update:model-value="r.kind = $event"
            :options="KINDS"
            :title="g('ruleKind')"
            full
            :labelledby="lid"
        /></Field>
        <Field
          class="gap-2!"
          v-if="r.kind === 'dates'"
          v-slot="{ id }"
          :label="g('datesLabel')"
          ><TextInput
            :id="id"
            v-model="r.dates"
            placeholder="2027-06-03"
        /></Field>
        <Field
          class="gap-2!"
          v-else
          v-slot="{ id }"
          label="RRULE"
          ><TextInput
            :id="id"
            v-model="r.rrule"
            mono
            placeholder="FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=17"
        /></Field>
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="g('substitute')"
          as-button
          ><Dropdown
            :id="id"
            :model-value="r.sub"
            @update:model-value="r.sub = $event"
            :options="SUBS"
            :title="g('substitute')"
            full
            :labelledby="lid"
        /></Field>
        <Button
          sm
          kind="bad"
          icon="minus"
          @click="rows.splice(i, 1)"
          >{{ g('removeRule', { n: i + 1 }) }}</Button
        >
      </fieldset>
      <Button
        sm
        icon="plus"
        @click="rows.push(emptyRow())"
        >{{ t('settings.d22.addRule') }}</Button
      >
      <p class="m-0 text-13 text-ink-3">
        {{ g('exampleLunar') }}
        <code class="font-['IBM_Plex_Mono',_monospace]"
          >RSCALE=DANGI;FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=1</code
        >, {{ g('exampleNth') }}
        <code class="font-['IBM_Plex_Mono',_monospace]">FREQ=YEARLY;BYMONTH=5;BYDAY=2MO</code>
      </p>
    </template>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{
        step === 1 ? g('setFoot1') : g('setFoot2', { n: rows.length })
      }}</span>
      <Button
        v-if="step === 2"
        sm
        kind="ghost"
        icon="chev-l"
        @click="step = 1"
        >{{ t('settings.d22.back') }}</Button
      >
      <Button
        v-else
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step === 1"
        sm
        kind="pri"
        icon-end="chev-r"
        data-testid="hs-next"
        @click="next"
        >{{ t('settings.d22.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="ed.busy.value"
        data-testid="hs-save"
        @click="save"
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
