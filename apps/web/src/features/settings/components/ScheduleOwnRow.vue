<script setup lang="ts">
import type { DayShift, ScheduleItem } from '@allot/core/data/types'

import IconButton from '../../../components/ui/IconButton.vue'
import Pill from '../../../components/ui/Pill.vue'
import Seg from '../../../components/ui/Seg.vue'
import { t } from '../../../i18n'
import { g } from '../text'
import { md, type OwnScheduleRow } from '../useScheduleDraft'

// One of the user's own monthly dates: this month's date, its rule (picked here, saved with 저장) and 고치기.
defineProps<{
  x: OwnScheduleRow
  shifts: { id: DayShift; label: string }[]
  shiftFor: (name: string) => string
  accountName: (id: string | null) => string
}>()
const emit = defineEmits<{ shift: [id: string, v: DayShift]; edit: [item: ScheduleItem] }>()
</script>

<template>
  <li
    class="flex flex-row flex-wrap items-center justify-between gap-2.5 border-t border-t-line px-0 py-3.5"
    :data-dir="x.item.direction"
  >
    <div class="flex min-w-0 [flex:1_1_240px] flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <b class="text-14 font-semibold wrap-anywhere">{{ x.item.name }}</b
      ><Pill :tone="x.item.direction === 'in' ? 'in' : 'spend'">{{
        t(`schedule.kind.${x.item.direction}`)
      }}</Pill>
      <small class="min-w-0 grow text-12 text-ink-3"
        >{{ t('schedule.monthlyN', { n: x.item.day }) }} · {{ accountName(x.item.accountId)
        }}<template v-if="x.item.note"> · {{ x.item.note }}</template></small
      >
      <span
        v-if="x.at"
        class="text-12 text-ink-3"
        >{{ g('thisMonth') }}
        <b
          class="text-13 text-ink tabular-nums"
          :class="{ 'text-brand!': x.at.shifted }"
          >{{ md(x.at.date) }}</b
        ><template v-if="x.at.unresolved"> {{ g('noBizDay') }}</template
        ><template v-else-if="x.at.shifted">
          · {{ g(x.at.shifted === 'before' ? 'moveBefore' : 'moveAfter') }}</template
        ></span
      >
      <span
        v-else
        class="text-12 text-ink-3"
        >{{ g('loadingHolidays') }}</span
      >
    </div>
    <div class="flex flex-wrap items-center gap-2.5 text-13 text-ink-2">
      <span class="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1.5 max-[760px]:ml-0"
        ><span>{{ g('shiftLabel') }}</span
        ><Seg
          :model-value="x.item.shift ?? 'none'"
          :items="shifts"
          :label="shiftFor(x.item.name)"
          @update:model-value="emit('shift', x.item.id, $event)"
      /></span>
      <IconButton
        icon="pencil"
        :label="t('schedule.editLabel', { name: x.item.name })"
        @click="emit('edit', x.item)"
      />
    </div>
  </li>
</template>
