<script setup lang="ts">
import Icon from '../../../../components/ui/Icon.vue'
import Pill from '../../../../components/ui/Pill.vue'
import RowActions from '../../../../components/ui/RowActions.vue'
import { t } from '../../../../i18n'
import { fmtDate, fmtMoney } from '../../../../lib/display'
import { vEll } from '../../../../lib/ell'
import { chargeText, paidCell, rowActs, subLine, verifiedPill } from '../subsRow'
import type { Row } from '../useSubsRows'

defineProps<{ shown: readonly Row[]; today: string }>()
const emit = defineEmits<{ edit: [r: Row]; actual: [r: Row] }>()
const acts = (r: Row) =>
  rowActs(
    r,
    () => emit('actual', r),
    () => emit('edit', r),
  )
</script>

<template>
  <div class="hidden flex-col gap-2.5 px-4 py-3 max-[760px]:flex!">
    <div
      class="flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3"
      v-for="r in shown"
      :key="r.base.id"
      :class="[{ 'off opacity-65': r.p.status === 'cancelled' }]"
      :data-sub="r.base.id"
    >
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span class="flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
          ><b
            class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold text-ellipsis whitespace-nowrap"
            v-ell
            >{{ r.p.name }}</b
          ><small
            v-ell
            class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
            >{{ r.next ? fmtDate(r.next) : '—' }} · {{ chargeText(r) }} · {{ subLine(r) }}</small
          ></span
        >
        <span class="flex flex-col items-end gap-0.5"
          ><b
            class="text-15 font-bold whitespace-nowrap text-spend-ink text-spend-ink! tabular-nums"
            >{{ r.p.status === 'active' ? fmtMoney(r.monthly) : '—' }}</b
          ><small class="text-11 text-ink-3">{{ t('subscriptions.colMonthly') }}</small></span
        >
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span
          :class="paidCell(r, today).color"
          class="flex flex-wrap items-center gap-1.5! gap-2.5"
          ><Icon
            :name="paidCell(r, today).icon"
            :size="15"
          /><span class="text-13">{{ paidCell(r, today).text }}</span></span
        >
        <span class="flex flex-nowrap! flex-wrap items-center gap-1.5! gap-2.5"
          ><Pill :tone="verifiedPill(r).tone">{{ verifiedPill(r).text }}</Pill>
          <RowActions
            :slots="2"
            :items="acts(r)"
        /></span>
      </div>
    </div>
  </div>
</template>
