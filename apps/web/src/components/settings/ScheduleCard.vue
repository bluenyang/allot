<script setup lang="ts">
// 설정 › 일반 › 기준 일정 (spec 010 S-11, spec 018 S-1/S-4, spec 013 S-22; spec 022: a card of the design). The pay,
// transfer and billing days (1–31) each with its weekend and holiday rule and this month's date, then the user's own
// monthly dates (their rule on the row, 고치기 opens ScheduleItemEditor, 추가). Edited as a copy: 저장 sends the three days
// and the rows whose rule changed, 취소 drops them. Under a pay basis a change of the days is asked first (`ask`).
import ScheduleDayRow from '../../features/settings/components/ScheduleDayRow.vue'
import ScheduleOwnRow from '../../features/settings/components/ScheduleOwnRow.vue'
import { g } from '../../features/settings/text'
import type { MonthAsk } from '../../features/settings/useMonthBasis'
import { SCHEDS, useScheduleDraft } from '../../features/settings/useScheduleDraft'
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import HelpButton from '../ui/HelpButton.vue'
import ScheduleItemEditor from './ScheduleItemEditor.vue'

const emit = defineEmits<{ ask: [a: MonthAsk] }>()
const {
  smsg,
  busy,
  dirty,
  setOwn,
  save,
  cancel,
  SHIFTS,
  shifted,
  shiftFor,
  itemEdit,
  openItem,
  accountName,
  ownItems,
  days,
  shifts,
} = useScheduleDraft((a) => emit('ask', a))
</script>

<template>
  <form
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    :aria-label="g('scheduleForm')"
    novalidate
    data-testid="set-schedule"
    @submit.prevent="save"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ g('schedule') }}<HelpButton :text="g('scheduleDesc')" />
      </h2>
      <Button
        sm
        icon="plus"
        data-testid="sched-add"
        @click="openItem(null)"
        >{{ t('settings.d22.addSchedule') }}</Button
      >
    </div>
    <ul class="m-0 list-none p-0">
      <ScheduleDayRow
        v-for="s in SCHEDS"
        :key="s.id"
        v-model:day="days[s.id].value"
        v-model:shift="shifts[s.shift].value"
        :s="s"
        :shifted="shifted"
        :shifts="SHIFTS"
        :shift-for="shiftFor"
      />
      <ScheduleOwnRow
        v-for="x in ownItems"
        :key="x.item.id"
        :x="x"
        :shifts="SHIFTS"
        :shift-for="shiftFor"
        :account-name="accountName"
        @shift="setOwn"
        @edit="openItem"
      />
    </ul>
    <div class="flex flex-wrap items-center gap-2 border-t border-t-line pt-3">
      <span class="min-w-0 grow text-12 text-ink-3">{{ g('logged') }}</span
      ><span
        v-if="smsg"
        class="text-12 text-ink-3"
        :class="{ 'text-warn-ink!': smsg !== g('saved') }"
        role="status"
        >{{ smsg }}</span
      >
      <Button
        sm
        kind="ghost"
        :disabled="!dirty"
        @click="cancel"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        type="submit"
        :disabled="busy || !dirty"
        data-testid="sched-save"
        >{{ t('common.save') }}</Button
      >
    </div>
  </form>
  <!-- outside the form: Enter in the editor's fields must not send the days -->
  <ScheduleItemEditor
    v-if="itemEdit"
    :initial="itemEdit.item"
    @close="itemEdit = null"
  />
</template>
