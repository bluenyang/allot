<script setup lang="ts">
import HelpButton from '../../../../components/ui/HelpButton.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import RatioBar from '../../../../components/ui/RatioBar.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import type { useGeneralCards } from '../useGeneralCards'

type Cards = ReturnType<typeof useGeneralCards>

defineProps<{
  ym: string
  mon: (m: string) => string
  k1: Cards['k1']['value']
  k2: Cards['k2']['value']
  k3: Cards['k3']['value']
  k1Parts: Cards['k1Parts']['value']
}>()
</script>

<template>
  <section
    data-testid="spkp"
    class="grid grid-cols-[repeat(auto-fit,_minmax(220px,_1fr))] gap-3 border-t border-t-line px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    :aria-label="t('spending.gen.summaryLabel')"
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
        <h3 class="m-0 text-14 font-bold">{{ t('spending.gen.k1', { month: mon(ym) }) }}</h3>
        <span
          data-testid="hint"
          class="text-12 text-ink-3"
          >{{ t('spending.gen.count', { n: k1.n }) }}</span
        >
      </div>
      <b
        data-testid="spkv"
        class="text-20 font-bold wrap-anywhere tabular-nums"
        >{{ fmtMoney(k1.total) }}</b
      >
      <span class="text-12 text-ink-3">{{ k1.n ? k1.names : t('spending.gen.k1Empty') }}</span>
      <RatioBar
        :parts="k1Parts"
        :label="t('spending.gen.k1Aria', { rem: fmtMoney(k1.rem), subs: fmtMoney(k1.subs) })"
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
        <h3 class="m-0 text-14 font-bold">
          {{ t('spending.gen.k2') }}<HelpButton :text="t('spending.gen.k2Sub')" />
        </h3>
        <span
          data-testid="hint"
          class="text-12 text-ink-3"
          >{{ t('spending.gen.count', { n: k2.n }) }}</span
        >
      </div>
      <b
        data-testid="spkv"
        class="text-20 font-bold wrap-anywhere tabular-nums"
        >{{ fmtMoney(k2.total) }}
        <small class="text-12 font-semibold text-ink-3">{{ k2.range }}</small></b
      >
      <div>
        <PanelRow
          v-for="g in k2.list"
          :key="g.key"
          plain
          :name="g.label"
          :sub="g.sub"
          :dot="mark('spend')"
          :amount="fmtMoney(g.v)"
        />
      </div>
      <span
        v-if="!k2.list.length"
        class="text-12 text-ink-3"
        >{{ t('spending.gen.k2Empty') }}</span
      >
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
          {{ t('spending.gen.k3') }}<HelpButton :text="t('spending.gen.k3Sub')" />
        </h3>
        <span
          data-testid="hint"
          class="text-12 text-ink-3"
          >{{ t('spending.gen.k3Badge', { n: k3.n }) }}</span
        >
      </div>
      <b
        data-testid="spkv"
        class="text-20 font-bold wrap-anywhere tabular-nums"
        >{{ fmtMoney(k3.total) }}</b
      >
      <RatioBar
        :parts="k3.parts"
        :label="k3.parts.map((p) => `${p.label} ${fmtMoney(p.value)}`).join(', ')"
      />
    </div>
  </section>
</template>
