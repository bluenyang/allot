<script setup lang="ts">
// 설정 › 일반 › 공휴일 세트 (spec 010 S-11; spec 022: a card of the design). The built-in KR set (on/off), the user's own
// sets (on/off, 고치기 in a two-step editor, + 세트 추가), this year's list and a month calendar of the holidays of the
// sets that are on. A switch saves at once.
import { computed, defineAsyncComponent, ref } from 'vue'

import { BUILTIN_SETS } from '../../data/holidays-kr'
import type { HolidaySet } from '../../data/types'
import { t, type MessageKey } from '../../i18n'
import { dateText } from '../../lib/format'
import { holidayName, setName } from '../../lib/holiday-names'
import { holidayList } from '../../lib/holidays-lazy'
import { localToday } from '../../lib/now'
import { saveItem, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconButton from '../ui/IconButton.vue'
import Note from '../ui/Note.vue'
import Pill from '../ui/Pill.vue'
import Switch from '../ui/Switch.vue'
import HolidaySetEditor from './HolidaySetEditor.vue'

// the calendar loads the holiday rules only when it is opened
const HolidayCalendar = defineAsyncComponent(() => import('./HolidayCalendar.vue'))
const g = (k: string, vars?: Record<string, string | number>) =>
  t(`settings.general.${k}` as MessageKey, vars)
const krRow = computed(() => store.holidaySets.find((s) => s.builtin === 'kr'))
const krOn = computed({
  get: () => krRow.value?.enabled ?? true,
  set: (on: boolean) => {
    void toggleKr(on)
  },
})
const krName = computed(() => setName({ name: BUILTIN_SETS.kr!.name, builtin: 'kr' }))
const ownSets = computed(() => store.holidaySets.filter((s) => !s.builtin))
const holErr = ref('')
async function toggleKr(on: boolean) {
  holErr.value = ''
  const row = krRow.value
  await saveItem(
    'holidaySets',
    row
      ? { ...row, enabled: on }
      : { id: '', name: BUILTIN_SETS.kr!.name, enabled: on, builtin: 'kr', rules: [] },
  ).catch((e: Error) => {
    holErr.value = e.message
  })
}
const toggleOwn = (s: HolidaySet, on: boolean) =>
  saveItem('holidaySets', { ...s, enabled: on }).catch((e: Error) => {
    holErr.value = e.message
  })
const showYear = ref(false)
const showCal = ref(false)
const year = localToday().getFullYear()
const yearHolidays = computed(() =>
  holidayList(store.holidaySets, `${year}-01-01`, `${year}-12-31`),
)
const fmt = computed(() => ({
  amountUnit: store.preferences.amountUnit,
  negative: store.preferences.negative,
  dateFormat: store.preferences.dateFormat,
}))
const setEdit = ref<{ set: HolidaySet | null } | null>(null)
</script>

<template>
  <section
    class="scard"
    aria-labelledby="g-hol"
    data-testid="set-holidays"
  >
    <div class="sch">
      <h2 id="g-hol">
        {{ g('holidaySets') }}<HelpButton :text="`${g('holidayIntro')}\n${g('holidayNote')}`" />
      </h2>
      <Button
        sm
        icon="plus"
        data-testid="hol-add"
        @click="setEdit = { set: null }"
        >{{ t('settings.d22.addSet') }}</Button
      >
    </div>
    <Note
      v-if="holErr"
      warn
      role="alert"
      >{{ holErr }}</Note
    >
    <ul class="setlist">
      <li>
        <span class="setnm"
          ><b>{{ krName }} <Pill>{{ g('builtin') }}</Pill></b
          ><small>{{ g('builtinRules', { n: BUILTIN_SETS.kr!.rules.length }) }}</small></span
        >
        <Switch
          v-model="krOn"
          :label="g('setOn', { name: krName })"
        />
      </li>
      <li
        v-for="s in ownSets"
        :key="s.id"
      >
        <span class="setnm"
          ><b>{{ s.name }}</b><small>{{ g('rules', { n: s.rules.length }) }}</small></span
        >
        <IconButton
          icon="pencil"
          :label="g('editLabel', { name: s.name })"
          @click="setEdit = { set: s }"
        />
        <Switch
          :model-value="s.enabled"
          :label="g('setOn', { name: s.name })"
          @update:model-value="toggleOwn(s, $event)"
        />
      </li>
    </ul>
    <span class="setbtns">
      <Button
        sm
        icon="list"
        :aria-expanded="showYear ? 'true' : 'false'"
        @click="showYear = !showYear"
        >{{ showYear ? g('closeList') : g('yearList', { year }) }}</Button
      >
      <Button
        sm
        kind="ghost"
        icon="calendar"
        :aria-expanded="showCal ? 'true' : 'false'"
        @click="showCal = !showCal"
        >{{ showCal ? g('closeCalendar') : g('calendar') }}</Button
      >
    </span>
    <ul
      v-if="showYear"
      class="sethl"
    >
      <li
        v-if="!yearHolidays"
        class="hint"
      >
        {{ t('common.loading') }}
      </li>
      <li
        v-for="h in yearHolidays ?? []"
        :key="h.date + h.name"
      >
        <span class="mono">{{ dateText(h.date, fmt) }}</span> {{ holidayName(h.name) }}
      </li>
    </ul>
    <HolidayCalendar v-if="showCal" />
  </section>
  <HolidaySetEditor
    v-if="setEdit"
    :initial="setEdit.set"
    @close="setEdit = null"
  />
</template>
