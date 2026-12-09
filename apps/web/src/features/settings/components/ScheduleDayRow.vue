<script setup lang="ts">
import type { DayShift } from '@allot/core/data/types'

import HelpButton from '../../../components/ui/HelpButton.vue'
import Seg from '../../../components/ui/Seg.vue'
import { t } from '../../../i18n'
import { g } from '../text'
import { md, type ScheduleShifted, type ScheduleSlot } from '../useScheduleDraft'

// One of the three days: its use, this month's date, the day number and the weekend / holiday rule.
defineProps<{
  s: ScheduleSlot
  shifted: ScheduleShifted | null
  shifts: { id: DayShift; label: string }[]
  shiftFor: (name: string) => string
}>()
const day = defineModel<number>('day', { required: true })
const shift = defineModel<DayShift>('shift', { required: true })
</script>

<template>
  <li class="flex flex-col gap-2.5 border-t border-t-line px-0 py-3.5">
    <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <b class="min-w-0 grow text-14 font-semibold wrap-anywhere"
        >{{ g(s.name) }}<HelpButton :text="g(s.use)"
      /></b>
      <span
        v-if="shifted"
        class="text-12 text-ink-3"
        >{{ g('thisMonth') }}
        <b
          class="text-13 text-ink tabular-nums"
          :class="{ 'text-brand!': shifted[s.slot].shifted }"
          >{{ md(shifted[s.slot].date) }}</b
        ><template v-if="shifted[s.slot].unresolved"> {{ g('noBizDay') }}</template
        ><template v-else-if="shifted[s.slot].shifted">
          · {{ g(shifted[s.slot].shifted === 'before' ? 'moveBefore' : 'moveAfter') }}</template
        ></span
      >
      <span
        v-else
        class="text-12 text-ink-3"
        >{{ g('loadingHolidays') }}</span
      >
    </div>
    <div class="flex flex-wrap items-center gap-2.5 text-13 text-ink-2">
      <span>{{ g('monthly') }}</span>
      <span
        class="flex h-10 w-24 items-center rounded-[10px] border border-line bg-field pr-2.5 focus-within:border-brand focus-within:shadow-[0_0_0_3px_var(--brand-bg)]"
        ><input
          class="h-full min-w-0 flex-1 border-0 bg-transparent pt-0 pr-1.5 pb-0 pl-2.5 text-right text-ink tabular-nums outline-none"
          :id="s.ids"
          v-model.number="day"
          type="number"
          min="1"
          max="31"
          :aria-label="g(s.name)"
        /><span class="text-13 text-ink-3">{{ g('dayUnit') }}</span></span
      >
      <span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1.5 max-[760px]:ml-0"
        ><span>{{ g('shiftLabel') }}</span
        ><Seg
          v-model="shift"
          :items="shifts"
          :label="shiftFor(g(s.name))"
      /></span>
    </div>
  </li>
</template>
