<script setup lang="ts">
// 설정 › 일반 (spec 010 S-11, spec 022 R-4: the design's cards). Every section of the screen before, each its own card:
// 화면 (language with "browser", time zone), 표시 형식 (date, unit, negative, with the live preview of the coming
// payments), 통화 (KRW fixed, USD and the listed currencies with rate, buffer, auto or manual, uses; 지금 갱신, add,
// edit, delete), 기준 일정 (ScheduleCard), 달의 기준 (basis, card, naming, this month's line; a pick is asked first) and
// 공휴일 (HolidayCard). Display choices save the moment they are made (one after the other, the session noted when the
// save starts, spec 010 A-20/A-21). The cards live in features/settings/components.
import { ref } from 'vue'

import CurrencyCard from '../../features/settings/components/CurrencyCard.vue'
import DisplayCard from '../../features/settings/components/DisplayCard.vue'
import FormatCard from '../../features/settings/components/FormatCard.vue'
import MonthBasisCard from '../../features/settings/components/MonthBasisCard.vue'
import type { FxRow } from '../../features/settings/fx'
import type { MonthAsk } from '../../features/settings/useMonthBasis'
import FxDialog from './FxDialog.vue'
import HolidayCard from './HolidayCard.vue'
import MonthAskDialog from './MonthAskDialog.vue'
import ScheduleCard from './ScheduleCard.vue'

const fxOpen = ref<{ row: FxRow | null } | null>(null)
const mbAsk = ref<MonthAsk | null>(null)
</script>

<template>
  <div class="flex flex-col gap-4">
    <DisplayCard />

    <FormatCard />

    <CurrencyCard @edit="(row) => (fxOpen = { row })" />

    <ScheduleCard @ask="(a) => (mbAsk = a)" />

    <MonthBasisCard v-model:ask="mbAsk" />

    <HolidayCard />

    <FxDialog
      v-if="fxOpen"
      :row="fxOpen.row"
      @close="fxOpen = null"
    />
    <!-- 달의 기준, and the pay day or its rule under a pay basis: asked before it is saved (spec 018 S-4) -->
    <MonthAskDialog
      v-if="mbAsk"
      :ask="mbAsk"
      @close="mbAsk = null"
    />
  </div>
</template>
