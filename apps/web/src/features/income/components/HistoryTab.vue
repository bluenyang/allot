<script setup lang="ts">
import { toRefs } from 'vue'

import DiffBars from '../../../components/ui/DiffBars.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import { t } from '../../../i18n'
import { diffInk, signed } from '../format'
import type { IncomeCtx } from '../useIncomePage'

const props = defineProps<{ ctx: IncomeCtx }>()
const { phone, hist, histUp, histDown, avg } = toRefs(props.ctx)
</script>

<template>
  <div
    :data-scard="phone ? '' : undefined"
    :class="
      phone
        ? 'flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3'
        : 'group-data-tcard/tcard:flex group-data-tcard/tcard:flex-col group-data-tcard/tcard:gap-3.5 group-data-tcard/tcard:px-5 group-data-tcard/tcard:pt-4.5 group-data-tcard/tcard:pb-5'
    "
    data-testid="income-history"
  >
    <DiffBars
      :bars="hist"
      :up="histUp"
      :down="histDown"
      :empty="{ label: t('income.histNone') }"
      :side="phone ? 80 : 96"
      data-testid="income-history-bars"
      :label="
        t('income.historyLabel', {
          list: hist.map((h) => `${h.label} ${h.none ? t('income.histNone') : h.short}`).join(', '),
        })
      "
    />
    <span class="text-12 text-ink-3 tabular-nums"
      ><template v-if="avg"
        >{{ t('income.avgLine', { n: avg.n }) }}
        <b :class="diffInk(avg.avg)">{{ signed(avg.avg) }}</b></template
      ><HelpButton :text="t('income.historyNote')"
    /></span>
  </div>
</template>
