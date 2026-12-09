<script setup lang="ts">
import HelpButton from '../../../components/ui/HelpButton.vue'
import OverBar from '../../../components/ui/OverBar.vue'
import StatTile from '../../../components/ui/StatTile.vue'
import { t } from '../../../i18n'
import { useHomeCtx } from '../useHomeCtx'

const { tiles, trendFor, fig, bar, barRest, barRestTip, barLabel, barHint, d22 } = useHomeCtx()
</script>

<template>
  <section
    class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5"
    :aria-label="t('dashboard.home.kpi.group')"
    data-testid="home-summary"
  >
    <StatTile
      v-for="k in tiles"
      :key="k.k"
      :data-kpi="k.k"
      :tone="k.tone"
      :label="k.label"
      :value="k.value"
      :sub="k.sub"
      :link="k.link"
      :warn="k.warn || undefined"
      :trend="trendFor(k.k)"
    />
  </section>

  <section
    data-scard
    class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="home-where"
  >
    <div
      data-testid="sch"
      data-sch
      class="group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ d22('whereTitle')
        }}<HelpButton
          v-if="barHint"
          :text="barHint"
        />
      </h2>
    </div>
    <OverBar
      v-if="fig.in > 0 || fig.send + fig.out > 0"
      :income="fig.in"
      :parts="bar"
      :rest="barRest"
      :rest-tip="barRestTip"
      :rest-label="t('dashboard.home.kpi.rest')"
      :over-label="d22('over')"
      :income-label="t('dashboard.home.kpi.in')"
      rest-color="bg-rest/70"
      :label="barLabel"
    />
    <p
      v-else
      class="m-0 text-12 text-ink-3"
    >
      {{ t('dashboard.home.noOut') }}
    </p>
  </section>
</template>
