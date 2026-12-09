<script setup lang="ts">
import Button from '../../../../components/ui/Button.vue'
import FlowMini from '../../../../components/ui/FlowMini.vue'
import FlowRibbons from '../../../../components/ui/FlowRibbons.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import OverBar from '../../../../components/ui/OverBar.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { useFlow } from '../flowKey'
import { useFlowRibbons } from '../useFlowRibbons'

const {
  pick,
  bar,
  barIn,
  barRest,
  barRestTip,
  barLabel,
  fig,
  miniMaps,
  select,
  targetEdit,
  phone,
} = useFlow()
const { mapEl, layout, ribbonScale, ribbonNodes, mapCols, ribbonLinks, mapAria, chain } =
  useFlowRibbons(useFlow())
</script>

<template>
  <section
    data-scard
    class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="flow-map"
    :aria-label="t('mf.mapTitle')"
  >
    <div
      data-testid="sch"
      data-sch
      class="group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <div
        class="flex flex-wrap gap-x-4 gap-y-1 text-13 text-ink-2"
        aria-hidden="true"
      >
        <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
          ><i
            :class="mark('in')"
            class="h-2.5 w-2.5 flex-none rounded-[3px]"
          />{{ t('mf.legend.in') }}</span
        >
        <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
          ><i
            :class="mark('out')"
            class="h-2.5 w-2.5 flex-none rounded-[3px]"
          />{{ t('mf.legend.send') }}</span
        >
        <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
          ><i
            :class="mark('spend')"
            class="h-2.5 w-2.5 flex-none rounded-[3px]"
          />{{ t('mf.legend.out') }}</span
        >
        <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
          ><i
            class="box-border h-2.5 w-2.5 flex-none rounded-[3px] border-[1.5px] border-dashed border-ink-3 border-warn! bg-transparent"
          />{{ t('mf.legend.short') }}</span
        >
      </div>
      <HelpButton :text="t('mf.mapDesc')" />
    </div>
    <div
      v-if="!phone"
      ref="mapEl"
    >
      <FlowRibbons
        pick
        :nodes="ribbonNodes"
        :links="ribbonLinks"
        :cols="mapCols"
        :scale="ribbonScale"
        :width="layout.width"
        :height="layout.height"
        :label="mapAria"
        :selected="pick"
        :hi="chain"
        @pick="select"
      />
    </div>
    <div
      v-else
      class="flex flex-col gap-2.5"
      data-testid="flow-mini"
    >
      <FlowMini
        v-for="m in miniMaps"
        :key="m.key"
        :head="m.head"
        :items="m.items"
        :color="m.color"
        :label="m.label"
        :selected="pick"
        @pick="select"
      />
    </div>
    <!-- the month's bar, the same part and numbers as 현황's (src/lib/month-bar.ts) -->
    <OverBar
      v-if="barIn > 0 || fig.send + fig.out > 0"
      :income="barIn"
      :parts="bar"
      :rest="barRest"
      :rest-tip="barRestTip"
      :rest-label="t('flow.cat.rest')"
      :over-label="t('dashboard.home.d22.over')"
      :income-label="t('dashboard.home.kpi.in')"
      rest-color="bg-rest/70"
      :label="barLabel"
      data-testid="flow-bar"
    />
    <div class="flex flex-wrap items-center justify-end gap-2! gap-2.5">
      <Button
        sm
        icon="plus"
        data-testid="add-target"
        @click="targetEdit = { initial: null }"
        >{{ t('flow.acc.addTarget') }}</Button
      >
    </div>
  </section>
</template>
