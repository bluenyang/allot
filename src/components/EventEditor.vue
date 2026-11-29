<script setup lang="ts">
// 이벤트 추가·수정 (spec 010 S-9, EV-31, D-7): one field per row — 내용, 시기, 분류 chips, 상태. The 시기 takes
// what it took before: one month or a range inside a year (`2027-01~02`; the end may be before the start), and a
// range into a later year (`2026-11~2027-02`, spec 013 S-18); a stored value that fits none shows as text and saves
// as it is.
import { computed, ref, watch } from 'vue'
import { t } from '../i18n'
import EditSheet from './EditSheet.vue'
import Seg from './Seg.vue'
import { useEditor } from '../lib/useEditor'
import { DEFAULT_EVENT_KIND, EVENT_KINDS, eventKindLabel } from '../lib/labels'
import { WHEN_RE, composeWhen, whenParts, type WhenMode } from '../lib/event-when'
import type { EventState, PlanEvent } from '../data/types'
import MonthField from './ui/MonthField.vue'
import { ymOf } from '../lib/calc'
import { localToday } from '../lib/now'
import { thisYm } from '../lib/month'

const props = defineProps<{ initial: PlanEvent | null }>()
const emit = defineEmits<{ close: [] }>()

// An event's month is a month of the calendar (the events' calendar is always the 1st to the last day, spec 018 S-3):
// a new one starts on today's calendar month, not on the name the month basis gives today's period (review 2 F-7).
const now = ymOf(localToday())
// An emptied month field shows (and steps from) this month of the basis: the month its '지금' marks and its '이번 달로'
// goes to (MonthField, A-66), so the three agree; a new event's own month stays the calendar month above.
const basisNow = thisYm()
const blank = (): PlanEvent => ({ id: '', when: now, kind: DEFAULT_EVENT_KIND, title: '', state: 'todo' })
const parts = ref(whenParts(props.initial?.when ?? now))

function validate(e: PlanEvent) {
  if (!e.title.trim()) return t('timeline.needDetails')
  const when = composeWhen(parts.value)
  if (!WHEN_RE.test(when)) return t('timeline.needWhen')
  e.when = when
  return null
}
const { item: edit, error, busy, open, close, save, remove } = useEditor('events', blank, validate)
open(props.initial ?? undefined)
watch(edit, (v) => { if (!v) emit('close') })
const title = props.initial ? t('timeline.editEvent') : t('timeline.addEvent')

const modeOpts = computed(() => [{ id: 'one', label: t('timeline.whenOne') }, { id: 'range', label: t('timeline.whenRange') }, { id: 'raw', label: t('timeline.whenFree') }])
function setMode(m: WhenMode) {
  const p = parts.value
  if (m === 'raw' && p.mode !== 'raw') parts.value = { ...p, mode: 'raw', raw: composeWhen(p) }
  else if (p.mode === 'raw' && m !== 'raw') {
    const q = whenParts(p.raw) // text that a picker can hold carries over; anything else starts from this month
    const keep = q.mode === m ? q : { ...q, one: now, from: now, to: now }
    parts.value = { ...keep, mode: m, raw: p.raw }
  } else if (m === 'range' && p.mode !== 'range') parts.value = { ...p, mode: 'range', from: p.one || now, to: p.one || now }
  else if (m === 'one' && p.mode !== 'one') parts.value = { ...p, mode: 'one', one: /^\d{4}-\d{2}$/.test(p.from) ? p.from : now }
  else parts.value = { ...p, mode: m }
}
/** A stored kind that is none of the ten stays selectable as one more chip. */
const kinds = computed(() => (edit.value && !EVENT_KINDS.includes(edit.value.kind) ? [...EVENT_KINDS, edit.value.kind] : EVENT_KINDS))
const STATES: EventState[] = ['todo', 'doing', 'done']
const stateOpts = computed(() => STATES.map((id) => ({ id, label: t(`timeline.state.${id}`) })))
</script>

<template>
  <EditSheet
    v-if="edit" :title="title" :desc="t('timeline.eventDesc')" :error="error" :busy="busy" :hint="t('timeline.saveHint')"
    :can-delete="!!edit.id" :delete-name="edit.title" @save="save" @cancel="close" @delete="remove"
  >
    <div class="field">
      <label for="ev-title" class="req">{{ t('timeline.details') }}</label>
      <input id="ev-title" v-model="edit.title" class="in" autocomplete="off" :placeholder="t('timeline.detailsPh')">
    </div>

    <div class="field">
      <span id="ev-when-l" class="flabel">{{ t('timeline.when') }}</span>
      <div class="seg" role="group" aria-labelledby="ev-when-l">
        <button v-for="o in modeOpts" :key="o.id" type="button" :aria-pressed="parts.mode === o.id ? 'true' : 'false'" @click="setMode(o.id as WhenMode)">{{ o.label }}</button>
      </div>
      <MonthField clearable v-if="parts.mode === 'one'" v-model="parts.one" :placeholder="basisNow" :aria-label="t('timeline.month')" />
      <template v-else-if="parts.mode === 'range'">
        <div class="rng">
          <MonthField v-model="parts.from" clearable :placeholder="basisNow" :aria-label="t('timeline.fromMonth')" />
          <span aria-hidden="true" class="muted">~</span>
          <MonthField v-model="parts.to" clearable :placeholder="basisNow" :aria-label="t('timeline.toMonth')" />
        </div>
        <span class="hint">{{ t('timeline.rangeHint') }}</span>
      </template>
      <template v-else>
        <input v-model="parts.raw" class="in" placeholder="2026-11~2027-02" :aria-label="t('timeline.whenRaw')">
        <span class="hint">{{ t('timeline.whenRawHint') }}</span>
      </template>
    </div>

    <div class="field">
      <span id="ev-k-l" class="flabel">{{ t('timeline.category') }}</span>
      <div class="chips" role="radiogroup" aria-labelledby="ev-k-l">
        <button v-for="k in kinds" :key="k" type="button" role="radio" class="chip" :class="{ on: edit.kind === k }" :aria-checked="edit.kind === k ? 'true' : 'false'" @click="edit.kind = k">{{ eventKindLabel(k) }}</button>
      </div>
    </div>

    <div class="field">
      <span id="ev-st-l" class="flabel">{{ t('timeline.status') }}</span>
      <Seg v-model="edit.state" :options="stateOpts" labelledby="ev-st-l" />
    </div>
  </EditSheet>
</template>

<style scoped>
.req::after{content:" *";color:var(--accent-text)}
.flabel{font-size:12px;color:var(--text-2);font-weight:600}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.rng{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:8px;align-items:center}
</style>
