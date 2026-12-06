<script setup lang="ts">
import HelpButton from '../../../../components/ui/HelpButton.vue'
import KvTiles from '../../../../components/ui/KvTiles.vue'
import MiniBars from '../../../../components/ui/MiniBars.vue'
import MonthPicker from '../../../../components/ui/MonthPicker.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { thisYm } from '../../../../lib/month'
import type { SubsCalcState } from '../useSubsViews'

const props = defineProps<{ calc: SubsCalcState }>()
const { calcs, chartFrom, pick, series, shares } = props.calc
</script>

<template>
  <div
    class="grid grid-cols-[repeat(auto-fit,_minmax(260px,_1fr))] gap-3 px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
  >
    <div
      data-testid="spk"
      v-for="(c, i) in calcs"
      :key="c.m"
      class="flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h3 class="m-0 text-14 font-bold">
          {{ c.title
          }}<HelpButton
            v-if="i === 0"
            :text="t('subscriptions.calcFoot')"
          />
        </h3>
      </div>
      <KvTiles :items="c.lines.map((l) => ({ k: l.k, v: l.v }))" />
    </div>
  </div>
  <div
    data-ltool
    class="group/ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
  >
    <b class="text-14">{{ t('subscriptions.needed12') }}</b>
    <span class="grow" />
    <span class="text-12 text-ink-3">{{ t('subscriptions.startMonth') }}</span
    ><MonthPicker
      v-model="chartFrom"
      :now="thisYm()"
      sm
      :group="t('subscriptions.startMonth')"
    />
    <span class="text-12 text-ink-3">{{ t('spending.d22.shareMonth') }}</span
    ><MonthPicker
      v-model="pick"
      :now="thisYm()"
      sm
      :group="t('spending.d22.shareMonth')"
    />
  </div>
  <div class="px-5 py-3">
    <MiniBars
      :bars="series"
      :label="t('transferChart.ariaLabel')"
      width="100%"
      current="spend"
    />
  </div>
  <div class="relative overflow-x-auto">
    <table
      data-testid="sptbl"
      class="tbl sptbl w-full border-collapse text-14"
    >
      <caption class="sr-only">
        {{ t('subscriptions.shareTitle', { ym: pick.replace('-', '.') }) }}
      </caption>
      <thead>
        <tr>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ t('subscriptions.colService') }}
          </th>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ t('subscriptions.colPlan') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.colMonthly') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.colShare') }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="i in shares"
          :key="i.id"
        >
          <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
            {{ i.name }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle text-12 text-ink-3 first:pl-5 last:pr-5"
          >
            {{ i.plan }}
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5"
          >
            {{ fmtMoney(i.monthly) }}
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle text-12 text-ink-3 tabular-nums first:pl-5 last:pr-5"
          >
            {{ i.pct }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
