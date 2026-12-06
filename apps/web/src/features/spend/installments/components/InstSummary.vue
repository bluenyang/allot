<script setup lang="ts">
import HelpButton from '../../../../components/ui/HelpButton.vue'
import MiniBars from '../../../../components/ui/MiniBars.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import RatioBar from '../../../../components/ui/RatioBar.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import type { useInstSummary } from '../useInstSummary'

const props = defineProps<{ summary: ReturnType<typeof useInstSummary> }>()
const { k1, k2, k3 } = props.summary
</script>

<template>
  <section
    data-testid="spkp"
    class="grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] gap-3 border-t border-t-line px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    :aria-label="t('spending.inst.summaryLabel')"
  >
    <div
      data-testid="spk"
      class="flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h3 class="m-0 text-14 font-bold">{{ t('spending.inst.k2') }}</h3>
        <span
          data-testid="hint"
          class="text-12 text-ink-3"
          >{{ k2.badge }}</span
        >
      </div>
      <b
        data-testid="spkv"
        class="text-20 font-bold wrap-anywhere tabular-nums"
        >{{ fmtMoney(k2.value) }}
        <small class="text-12 font-semibold text-ink-3">{{ k2.right }}</small></b
      >
      <span class="text-12 text-ink-3">{{ k2.sub }}</span>
      <MiniBars
        :bars="k2.bars"
        :label="k2.aria"
        width="100%"
        current="spend"
      />
    </div>
    <div
      data-testid="spk"
      class="flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h3 class="m-0 text-14 font-bold">{{ t('spending.inst.k1') }}</h3>
        <span
          data-testid="hint"
          class="text-12 text-ink-3"
          >{{ t('spending.inst.count', { n: k1.n }) }}</span
        >
      </div>
      <b
        data-testid="spkv"
        class="text-20 font-bold wrap-anywhere tabular-nums"
        >{{ fmtMoney(k1.left) }}
        <small class="text-12 font-semibold text-ink-3">{{ t('spending.inst.k1Right') }}</small></b
      >
      <span class="text-12 text-ink-3">{{ k1.n ? k1.sub : t('spending.inst.k1Empty') }}</span>
      <div>
        <PanelRow
          v-for="g in k1.rows"
          :key="g.key"
          plain
          :name="g.name"
          :dot="mark('spend')"
          :amount="fmtMoney(g.v)"
        />
      </div>
    </div>
    <div
      data-testid="spk"
      class="flex min-w-0 flex-col gap-2 rounded-[10px] border border-line bg-card px-4 py-3.5"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h3 class="m-0 text-14 font-bold">
          {{ t('spending.inst.k3') }}<HelpButton :text="t('spending.inst.k3Help')" />
        </h3>
        <span
          data-testid="hint"
          class="text-12 text-ink-3"
          >{{ t('spending.inst.k3Badge', { n: k3.n }) }}</span
        >
      </div>
      <b
        data-testid="spkv"
        class="text-20 font-bold wrap-anywhere tabular-nums"
        >{{ fmtMoney(k3.fee) }}
        <small class="text-12 font-semibold text-ink-3">{{ k3.right }}</small></b
      >
      <span class="text-12 text-ink-3">{{ t('spending.inst.k3Sub', { free: k3.free }) }}</span>
      <RatioBar
        v-if="k3.n"
        :parts="k3.parts"
        :label="t('spending.inst.k3Aria', { p: fmtMoney(k3.principal), f: fmtMoney(k3.fee) })"
      />
    </div>
  </section>
</template>
