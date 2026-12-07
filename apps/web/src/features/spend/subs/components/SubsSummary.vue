<script setup lang="ts">
import { addYm, num } from '@allot/core/calc'

import StatTile from '../../../../components/ui/StatTile.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { store } from '../../../../lib/store'
import { amountBars, partMeter } from '../../../../lib/tile-draw'
import { firstLine, mon } from '../subsRow'
import type { SubsRows } from '../useSubsRows'

const props = defineProps<{ ym: string; rows: SubsRows }>()
const { active, unverified, usdCount, yearlyCount, monthlyTotal, nextTotal, totalTrend } =
  props.rows
</script>

<template>
  <section
    class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 px-5 pt-4 pb-1 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    :aria-label="t('subscriptions.summaryLabel')"
  >
    <StatTile
      tone="spend"
      :label="t('subscriptions.monthlyTotal')"
      :value="fmtMoney(monthlyTotal)"
      :sub="`${t('subscriptions.activeN', { n: active.length })} · ${mon(addYm(ym, 1))} ${fmtMoney(nextTotal)}`"
      :trend="totalTrend"
    />
    <StatTile
      tone="spend"
      :label="t('subscriptions.unverifiedCount')"
      :value="t('subscriptions.nItems', { n: unverified.length })"
      :warn="unverified.length ? t('subscriptions.needCheck') : undefined"
      :sub="
        unverified[0]
          ? firstLine(unverified[0].p.name) +
            (unverified.length > 1
              ? ` ${t('subscriptions.andMore', { n: unverified.length - 1 })}`
              : '')
          : ''
      "
      :meter="
        partMeter(
          active.length - unverified.length,
          active.length,
          t('subscriptions.verifiedShare', {
            n: active.length - unverified.length,
            m: active.length,
          }),
        )
      "
    />
    <StatTile
      tone="spend"
      :label="t('subscriptions.appliedFx')"
      :value="`₩${num(store.settings.fxRate)}`"
      :sub="`${t('subscriptions.buffer', { pct: store.settings.fxBuffer })} · ${t('subscriptions.usdN', { n: usdCount })}`"
      :meter="
        partMeter(
          usdCount,
          active.length,
          t('subscriptions.usdShare', { n: usdCount, m: active.length }),
        )
      "
    />
    <StatTile
      tone="spend"
      :label="t('subscriptions.yearlyTotal')"
      :value="fmtMoney(monthlyTotal * 12)"
      :sub="`× 12 · ${t('subscriptions.yearlyN', { n: yearlyCount })}`"
      :bars="
        amountBars(
          [...active]
            .sort((a, b) => b.monthly - a.monthly)
            .map((r) => ({ name: firstLine(r.p.name), v: r.monthly })),
          t('subscriptions.yearlyTotal'),
        )
      "
    />
  </section>
</template>
