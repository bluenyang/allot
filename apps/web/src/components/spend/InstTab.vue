<script setup lang="ts">
import type { Spending } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import InstCard from '../../features/spend/installments/components/InstCard.vue'
import InstDetail from '../../features/spend/installments/components/InstDetail.vue'
import InstFilters from '../../features/spend/installments/components/InstFilters.vue'
import InstSummary from '../../features/spend/installments/components/InstSummary.vue'
import { md } from '../../features/spend/installments/instData'
import { instDetail } from '../../features/spend/installments/instDetail'
import { useInstList } from '../../features/spend/installments/useInstList'
import { useInstSummary } from '../../features/spend/installments/useInstSummary'
import { t } from '../../i18n'
import type { ActualOf } from '../../lib/actuals'
import { upsertSpending } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import Note from '../ui/Note.vue'
import PayOffDialog from './PayOffDialog.vue'
import RoundEditor from './RoundEditor.vue'
// 할부 tab (spec 011 S-4, S-6, S-7; spec 022 R-4: the design's cards — name and its line, the round amount, the state,
// 실제 금액 넣기, the 회차 띠 with 냄 · 다음 · 남음). Kept from the screen before (R-5): the filters (진행 중 / 완료 / 전체,
// 내는 방식), the picked one's details (총액 · 회당 · 낸 금액 · 남은 금액, how it is paid and where it counts, the rounds
// table with each round's 고치기, the notes and memo), 고치기 (SpendEditor), 중도 완납, 취소 / 다시 켜기, and the three
// summary cards. A buffer use (spec 013 S-8) is listed here too: its rounds are the refills. Every number from calc.ts.

const props = defineProps<{ ym: string }>()
const emit = defineEmits<{
  edit: [s: Spending]
  actual: [of: Extract<ActualOf, { kind: 'round' }>, name: string, when: string]
}>()

const list = useInstList(() => props.ym)
const { inst, items, shown } = list
const summary = useInstSummary(() => props.ym, inst, items)
defineExpose({ exportCsv: list.exportCsv })

// ---------- the one opened: its details ----------
const opened = ref('')
const toggle = (id: string) => {
  opened.value = opened.value === id ? '' : id
  error.value = ''
}
const det = computed(() => {
  const i = shown.value.find((x) => x.s.id === opened.value)
  return i ? instDetail(i) : null
})

// ---------- a round, an early payoff, a cancel ----------
const roundNo = ref<number | null>(null)
const paying = ref(false)
const asking = ref(false)
const busy = ref(false)
const error = ref('')
async function setCancelled(cancelled: boolean) {
  const x = det.value?.s
  if (!x) return
  busy.value = true
  error.value = ''
  try {
    await upsertSpending({ ...(JSON.parse(JSON.stringify(x)) as Spending), cancelled })
    asking.value = false
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
const openAct = (of: Extract<ActualOf, { kind: 'round' }>, name: string) =>
  emit('actual', of, name, md(of.round.date))
</script>

<template>
  <div
    class="flex min-w-0 flex-col"
    data-testid="spend-inst"
  >
    <InstFilters :list="list" />

    <EmptyState
      v-if="!list.list.value.length"
      :title="t('spending.emptyTitle')"
      :hint="t('spending.emptyInst')"
    />
    <InstCard
      v-for="c in list.list.value"
      :key="c.i.s.id"
      :c="c"
      :opened="opened === c.i.s.id"
      @toggle="toggle(c.i.s.id)"
      @edit="emit('edit', $event)"
      @actual="openAct"
    >
      <InstDetail
        v-if="det && opened === c.i.s.id"
        :det="det"
        :error="error"
        :busy="busy"
        @edit="emit('edit', $event)"
        @payoff="paying = true"
        @cancel="asking = true"
        @resume="setCancelled(false)"
        @edit-round="roundNo = $event"
        @actual="openAct"
      />
    </InstCard>

    <InstSummary :summary="summary" />

    <RoundEditor
      v-if="roundNo !== null && det"
      :spending="det.s"
      :no="roundNo"
      @close="roundNo = null"
    />
    <PayOffDialog
      v-if="paying && det"
      :spending="det.s"
      @close="paying = false"
    />
    <Dialog
      v-if="asking && det"
      :title="t('spending.inst.cancelAsk', { name: det.s.name })"
      :width="480"
      @close="asking = false"
    >
      <Note>{{ t('spending.inst.cancelBody') }}</Note>
      <Note
        v-if="error"
        warn
        role="alert"
        >{{ error }}</Note
      >
      <template #foot>
        <span class="grow" />
        <Button
          sm
          kind="ghost"
          @click="asking = false"
          >{{ t('spending.inst.cancelKeep') }}</Button
        >
        <Button
          sm
          kind="danger"
          :disabled="busy"
          @click="setCancelled(true)"
          >{{ t('spending.inst.cancelDo') }}</Button
        >
      </template>
    </Dialog>
  </div>
</template>
