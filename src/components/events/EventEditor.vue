<script setup lang="ts">
// 월 계획 추가·수정 (spec 010 S-9, EV-31, D-7; spec 022 R-4: the kit's large dialog): one field per row — 내용, 시기,
// 분류 chips, 상태. The 시기 takes what it took before: one month or a range inside a year (`2027-01~02`; the end may be
// before the start), and a range into a later year (`2026-11~2027-02`, spec 013 S-18); a stored value that fits none
// shows as text and saves as it is. useEditor; delete asks first.
import { computed, ref, watch } from 'vue'

import type { EventState, PlanEvent } from '../../data/types'
import { t } from '../../i18n'
import { ymOf } from '../../lib/calc'
import { WHEN_RE, composeWhen, whenParts, type WhenMode } from '../../lib/event-when'
import { DEFAULT_EVENT_KIND, EVENT_KINDS, eventKindLabel } from '../../lib/labels'
import { localToday } from '../../lib/now'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import Chips from '../ui/Chips.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MonthPicker from '../ui/MonthPicker.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: PlanEvent | null
  /** the month a new one starts on (the month shown) */ month?: string
}>()
const emit = defineEmits<{ close: [] }>()

// An event's month is a month of the calendar (the events' calendar is always the 1st to the last day, spec 018 S-3): a
// new one starts on the month shown (else today's calendar month); an emptied field shows and steps from today's.
const now = ymOf(localToday())
const start = props.month ?? now
const blank = (): PlanEvent => ({
  id: '',
  when: start,
  kind: DEFAULT_EVENT_KIND,
  title: '',
  state: 'todo',
})
const parts = ref(whenParts(props.initial?.when ?? start))

function validate(e: PlanEvent) {
  if (!e.title.trim()) return t('timeline.needDetails')
  const when = composeWhen(parts.value)
  if (!WHEN_RE.test(when)) return t('timeline.needWhen')
  e.when = when
  return null
}
const ed = useEditor('events', blank, validate)
const edit = ed.item
ed.open(props.initial ?? undefined)
watch(edit, (v) => {
  if (!v) emit('close')
})
const title = props.initial ? t('timeline.editEvent') : t('timeline.addEvent')

const modeOpts = computed(() => [
  { id: 'one' as WhenMode, label: t('timeline.whenOne') },
  { id: 'range' as WhenMode, label: t('timeline.whenRange') },
  { id: 'raw' as WhenMode, label: t('timeline.whenFree') },
])
const mode = computed({ get: () => parts.value.mode, set: (m: WhenMode) => setMode(m) })
function setMode(m: WhenMode) {
  const p = parts.value
  if (m === 'raw' && p.mode !== 'raw') parts.value = { ...p, mode: 'raw', raw: composeWhen(p) }
  else if (p.mode === 'raw' && m !== 'raw') {
    const q = whenParts(p.raw) // text that a picker can hold carries over; anything else starts from this month
    const keep = q.mode === m ? q : { ...q, one: now, from: now, to: now }
    parts.value = { ...keep, mode: m, raw: p.raw }
  } else if (m === 'range' && p.mode !== 'range')
    parts.value = { ...p, mode: 'range', from: p.one || now, to: p.one || now }
  else if (m === 'one' && p.mode !== 'one')
    parts.value = { ...p, mode: 'one', one: /^\d{4}-\d{2}$/.test(p.from) ? p.from : now }
  else parts.value = { ...p, mode: m }
}
/** A stored kind that is none of the ten stays selectable as one more chip. */
const kinds = computed(() =>
  (edit.value && !EVENT_KINDS.includes(edit.value.kind)
    ? [...EVENT_KINDS, edit.value.kind]
    : EVENT_KINDS
  ).map((k) => ({ id: k as string, label: eventKindLabel(k) })),
)
const kind = computed({
  get: () => edit.value!.kind as string,
  set: (v: string) => {
    edit.value!.kind = v as PlanEvent['kind']
  },
})
const STATES: EventState[] = ['todo', 'doing', 'done']
const stateOpts = computed(() => STATES.map((id) => ({ id, label: t(`timeline.state.${id}`) })))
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
    :hint="t('timeline.eventDesc')"
    @close="ed.close"
  >
    <Field
      v-slot="{ id }"
      :label="t('timeline.details')"
      req
      ><TextInput
        :id="id"
        v-model="edit.title"
        autocomplete="off"
        :placeholder="t('timeline.detailsPh')"
        data-testid="ev-title"
    /></Field>
    <Field
      v-slot="{ lid }"
      :label="t('timeline.when')"
      as-button
    >
      <div style="display: flex; flex-direction: column; gap: 8px">
        <Seg
          v-model="mode"
          :items="modeOpts"
          :labelledby="lid"
          data-testid="ev-when-mode"
        />
        <MonthPicker
          v-if="parts.mode === 'one'"
          v-model="parts.one"
          field
          clearable
          :placeholder="now"
          :now="now"
          :group="t('timeline.month')"
          data-testid="ev-month"
        />
        <template v-else-if="parts.mode === 'range'">
          <div
            style="
              display: grid;
              grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
              gap: 8px;
              align-items: center;
            "
          >
            <MonthPicker
              v-model="parts.from"
              field
              clearable
              :placeholder="now"
              :now="now"
              :group="t('timeline.fromMonth')"
              data-testid="ev-from"
            />
            <span
              aria-hidden="true"
              class="m-0 text-13 leading-[1.45] text-ink-3"
              >~</span
            >
            <MonthPicker
              v-model="parts.to"
              field
              clearable
              :placeholder="now"
              :now="now"
              :group="t('timeline.toMonth')"
              data-testid="ev-to"
            />
          </div>
          <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('timeline.rangeHint') }}</span>
        </template>
        <template v-else>
          <TextInput
            v-model="parts.raw"
            placeholder="2026-11~2027-02"
            :aria-label="t('timeline.whenRaw')"
            :aria-description="t('timeline.whenRawHint')"
            data-testid="ev-raw"
          />
        </template>
      </div>
    </Field>
    <Field
      v-slot="{ lid }"
      :label="t('timeline.category')"
      as-button
      ><Chips
        v-model="kind"
        :items="kinds"
        :labelledby="lid"
        data-testid="ev-kind"
    /></Field>
    <Field
      v-slot="{ lid }"
      :label="t('timeline.status')"
      as-button
      ><Seg
        v-model="edit.state"
        :items="stateOpts"
        :labelledby="lid"
        data-testid="ev-state"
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
      <span
        class="text-13 text-ink-3"
        style="flex-grow: 1"
        >{{ t('timeline.saveHint') }}</span
      >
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
        data-testid="ev-save"
        @click="ed.save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
  <Dialog
    v-if="asking && edit"
    :title="
      props.initial?.title.trim()
        ? t('common.deleteAsk', { name: props.initial.title.trim() })
        : t('common.deleteAskPlain')
    "
    :width="480"
    @close="asking = false"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span style="flex-grow: 1" />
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
