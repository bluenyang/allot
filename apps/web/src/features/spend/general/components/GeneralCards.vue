<script setup lang="ts">
import Mark from '../../../../components/ui/Mark.vue'
import type { RowAct } from '../../../../components/ui/RowActions.vue'
import RowActions from '../../../../components/ui/RowActions.vue'
import { t } from '../../../../i18n'
import { fmtDate, fmtMoney } from '../../../../lib/display'
import { vEll } from '../../../../lib/ell'
import { actualText } from '../rowActs'
import type { GeneralRow } from '../useGeneralRows'

defineProps<{ shown: GeneralRow[]; acts: (r: GeneralRow) => (RowAct | null)[] }>()
</script>

<template>
  <div class="hidden flex-col gap-2.5 px-4 py-3 max-[760px]:flex!">
    <div
      class="flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3"
      v-for="r in shown"
      :key="r.s.id"
      :class="[{ 'off opacity-65': r.st === 'cancelled' }]"
      :data-spending="r.s.id"
    >
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span class="flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
          ><b
            class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold text-ellipsis whitespace-nowrap"
            v-ell
            >{{ r.s.name }}</b
          ><small
            v-ell
            class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
            >{{ fmtDate(r.s.bought) }} · {{ r.pay }} · {{ r.paidIn || r.month }}</small
          ></span
        ><Mark
          v-if="r.mk"
          :mark="r.mk"
          focusable
        />
      </div>
      <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span class="flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
          ><small class="text-12 text-ink-3"
            >{{ t('spending.d22.colExpected') }} {{ fmtMoney(r.krw)
            }}<template v-if="r.orig"> · {{ r.orig }}</template></small
          ><b class="text-15 text-16! font-semibold text-spend-ink tabular-nums">{{
            actualText(r)
          }}</b></span
        >
        <span class="flex flex-nowrap! flex-wrap items-center gap-1.5! gap-2.5">
          <RowActions
            :slots="2"
            :items="acts(r)"
          />
        </span>
      </div>
    </div>
  </div>
</template>
