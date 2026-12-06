<script setup lang="ts">
import { BUILTIN_SETS } from '@allot/core/data/holidays-kr'
import type { HolidaySet } from '@allot/core/data/types'
// 설정 › 일반 › 공휴일 세트 (spec 010 S-11; spec 022: a card of the design). The built-in KR set (on/off), the user's own
// sets (on/off, 고치기 in a two-step editor, + 세트 추가), this year's list and a month calendar of the holidays of the
// sets that are on. A switch saves at once.
import { computed, defineAsyncComponent, ref } from 'vue'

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
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    aria-labelledby="g-hol"
    data-testid="set-holidays"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2
        class="m-0 text-15 font-bold"
        id="g-hol"
      >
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
    <ul class="m-0 flex list-none flex-col p-0">
      <li class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3">
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ krName }} <Pill>{{ g('builtin') }}</Pill></b
          ><small class="text-12 wrap-anywhere text-ink-3">{{
            g('builtinRules', { n: BUILTIN_SETS.kr!.rules.length })
          }}</small></span
        >
        <Switch
          v-model="krOn"
          :label="g('setOn', { name: krName })"
        />
      </li>
      <li
        class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
        v-for="s in ownSets"
        :key="s.id"
      >
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ s.name }}</b
          ><small class="text-12 wrap-anywhere text-ink-3">{{
            g('rules', { n: s.rules.length })
          }}</small></span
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
    <span class="flex flex-wrap items-center gap-1.5">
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
      data-sethl
      class="group/sethl m-0 list-none [columns:2_220px] p-0 text-13"
    >
      <li
        v-if="!yearHolidays"
        class="[break-inside:avoid] px-0 py-0.75 text-12 text-ink-3"
      >
        {{ t('common.loading') }}
      </li>
      <li
        class="[break-inside:avoid] px-0 py-0.75"
        v-for="h in yearHolidays ?? []"
        :key="h.date + h.name"
      >
        <span class="mr-1.5 font-['IBM_Plex_Mono',_monospace] text-ink-3">{{
          dateText(h.date, fmt)
        }}</span>
        {{ holidayName(h.name) }}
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
