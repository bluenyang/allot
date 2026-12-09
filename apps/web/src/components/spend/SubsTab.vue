<script setup lang="ts">
import { ymd, type SubActual } from '@allot/core/calc'
import type { PlanChange, Subscription } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import SubsCalc from '../../features/spend/subs/components/SubsCalc.vue'
import SubsCards from '../../features/spend/subs/components/SubsCards.vue'
import SubsChanges from '../../features/spend/subs/components/SubsChanges.vue'
import SubsListTools from '../../features/spend/subs/components/SubsListTools.vue'
import SubsPreview from '../../features/spend/subs/components/SubsPreview.vue'
import SubsSummary from '../../features/spend/subs/components/SubsSummary.vue'
import SubsTable from '../../features/spend/subs/components/SubsTable.vue'
import { exportSubsCsv } from '../../features/spend/subs/subsCsv'
import { md } from '../../features/spend/subs/subsRow'
import { useSubsRows, type Row } from '../../features/spend/subs/useSubsRows'
import { useSubsCalc, useSubsPreview } from '../../features/spend/subs/useSubsViews'
import { t } from '../../i18n'
import type { ActualOf } from '../../lib/actuals'
import { localToday } from '../../lib/now'
import { store } from '../../lib/store'
import Button from '../ui/Button.vue'
import EmptyState from '../ui/EmptyState.vue'
import Tabs from '../ui/Tabs.vue'
// 구독 tab (spec 010 S-7; spec 022 R-4: the design's table 이름 · 결제 금액 · 월 환산 · 영수증 · 상태 · 실제 금액 넣기). Kept
// from the screen before (R-5): the four summary numbers (월 환산 합계 and next month's, 영수증 미확인, 적용 환율, 연 환산), the
// four views — 목록, 전환 미리보기, 변경 일정 (with 전환 예약 and each change's 고치기), 이체액 계산 (two months' sums, 12
// months of needed transfers, each subscription's share) — the list's filters (상태, 검색, 분류, 결제 경로; its month is the
// page's) and columns (플랜, 분류, 주기, 다음 결제 with the next charge's own plan, 경로 and what pays it, 영수증 확인). The
// design's 영수증 column is the month's actual amount (확인됨 / 차이 / 아직 결제 전); `verified` (금액·VAT 확인함) stays its own.

const props = defineProps<{ ym: string; lines: readonly SubActual[] }>()
const emit = defineEmits<{
  edit: [s: Subscription]
  editChange: [c: PlanChange | null]
  actual: [of: Extract<ActualOf, { kind: 'sub' }>, name: string, when: string]
}>()

const today = ymd(localToday())

type View = 'list' | 'preview' | 'changes' | 'calc'
const view = ref<View>('list')
const views = computed(() => [
  {
    id: 'list' as View,
    label: t('subscriptions.tabList'),
    count: store.subscriptions.length || undefined,
  },
  { id: 'preview' as View, label: t('subscriptions.tabPreview') },
  {
    id: 'changes' as View,
    label: t('subscriptions.tabChanges'),
    count: store.planChanges.length || undefined,
  },
  { id: 'calc' as View, label: t('subscriptions.tabCalc') },
])

const rows = useSubsRows(
  () => props.ym,
  () => props.lines,
)
const { shown } = rows
// the views' own state lives here, so it stays when the view is switched away and back
const preview = useSubsPreview()
const calc = useSubsCalc(() => props.ym, rows)
const openAct = (r: Row) => {
  if (r.of) emit('actual', r.of, r.p.name, r.line ? r.line.dates.map(md).join(', ') : '')
}
defineExpose({ exportCsv: () => exportSubsCsv(shown.value, props.ym) })
</script>

<template>
  <div
    class="flex min-w-0 flex-col"
    data-testid="spend-subs"
  >
    <SubsSummary
      :ym="ym"
      :rows="rows"
    />

    <!-- rule 4: switching what is shown is tabs (the smaller row under the page's tabs); narrowing a list is Seg -->
    <Tabs
      v-model="view"
      :items="views"
      :label="t('spending.d22.viewsLabel')"
      sub
    >
      <Button
        class="mb-1.5!"
        v-if="view === 'changes'"
        sm
        icon="plus"
        @click="emit('editChange', null)"
        >{{ t('subscriptions.addChange') }}</Button
      >
    </Tabs>

    <!-- 목록 -->
    <template v-if="view === 'list'">
      <SubsListTools
        :ym="ym"
        :rows="rows"
      />
      <SubsTable
        v-if="shown.length"
        :shown="shown"
        :today="today"
        @actual="openAct"
        @edit="emit('edit', $event.base)"
      />
      <SubsCards
        v-if="shown.length"
        :shown="shown"
        :today="today"
        @actual="openAct"
        @edit="emit('edit', $event.base)"
      />
      <EmptyState
        v-if="!shown.length"
        :title="t('subscriptions.emptyTitle')"
        :hint="t('subscriptions.emptyHint')"
      />
    </template>

    <!-- 전환 미리보기 -->
    <SubsPreview
      v-else-if="view === 'preview'"
      :preview="preview"
    />

    <!-- 변경 일정 -->
    <SubsChanges
      v-else-if="view === 'changes'"
      @edit-change="emit('editChange', $event)"
    />

    <!-- 이체액 계산 -->
    <SubsCalc
      v-else
      :calc="calc"
    />
  </div>
</template>
