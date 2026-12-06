<script setup lang="ts">
import { useRouter } from 'vue-router'

import CapList from '../../../components/ui/CapList.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import Icon from '../../../components/ui/Icon.vue'
import LedgerRow from '../../../components/ui/LedgerRow.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import PanelRow from '../../../components/ui/PanelRow.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { flowTo } from '../homeUi'
import { useHomeCtx } from '../useHomeCtx'

const router = useRouter()
const { autoRows, fig, restNote, splitTitle, splitRows, dist, ym, d22 } = useHomeCtx()
</script>

<template>
  <div class="flex flex-wrap items-stretch gap-5 max-[760px]:gap-4">
    <section
      data-scard
      class="scard group/scard flex min-w-0 [flex:3_1_360px] flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="home-auto"
    >
      <!-- rule 5 (user 2026-12-04): four rows, the link to the whole list stays -->
      <CapList
        :rows="autoRows"
        :max="4"
        :key-of="(o) => o.key"
        :title="d22('autoTitle')"
        :more-to="flowTo(ym)"
        :more-label="d22('autoLink')"
      >
        <template #default="{ row: o }"
          ><LedgerRow
            :data-kind="o.kind"
            :lead="o.day"
            :name="o.name"
            :sub="o.kindText"
            :chip="{ text: d22('monthly'), icon: 'repeat' }"
            :amount="fmtMoney(o.amount)"
            tone="out"
            pick
            :label="`${o.name} ${fmtMoney(o.amount)}`"
            @pick="router.push(o.to)"
        /></template>
      </CapList>
      <EmptyState
        v-if="!autoRows.length"
        :title="t('dashboard.home.noOut')"
      />
      <div class="flex flex-wrap items-center justify-between gap-2.5 border-t border-t-line pt-2">
        <b>{{ t('dashboard.total') }} <span class="tabular-nums">{{ fmtMoney(fig.send) }}</span></b>
        <span
          :class="fig.short ? 'text-warn-ink' : undefined"
          class="text-12 text-ink-3"
          data-testid="rest-note"
          >{{ restNote }}</span
        >
      </div>
    </section>

    <section
      data-scard
      class="scard group/scard flex min-w-0 [flex:2_1_280px] flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="home-rest"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">{{ splitTitle }}</h2>
        <OpenLink
          v-if="dist.remainderTarget"
          :to="flowTo(ym)"
          :name="t('mf.title')"
        />
      </div>
      <template v-if="fig.short">
        <div
          class="flex items-start gap-2.5 rounded-[10px] bg-warn-soft p-3 text-13 leading-[1.5]"
          role="note"
        >
          <Icon
            class="mt-0.25 text-warn-ink"
            name="alert"
            :size="18"
          /><span>{{ d22('shortNote', { amount: fmtMoney(-fig.rest) }) }}</span>
        </div>
        <RouterLink
          class="flex w-full items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline hover:border-brand"
          :to="flowTo(ym)"
          data-fill="cut"
          ><span
            data-testid="nm"
            data-nm
            class="group/nm flex flex-col gap-0.5"
            ><b class="text-14 font-semibold">{{ d22('fillCut') }}</b
            ><small class="text-12 text-ink-3">{{ d22('fillCutSub') }}</small></span
          ><b class="text-rest-ink tabular-nums">{{ fmtMoney(-fig.rest) }}</b></RouterLink
        >
        <span
          class="flex w-full cursor-default items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline opacity-65 hover:border-line"
          aria-disabled="true"
          data-fill="emg"
          ><span
            data-testid="nm"
            data-nm
            class="group/nm flex flex-col gap-0.5"
            ><b class="text-14 font-semibold">{{ d22('fillEmg') }}</b
            ><small class="text-12 text-ink-3">{{ t('shell.soon') }}</small></span
          ></span
        >
        <span
          class="flex w-full cursor-default items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline opacity-65 hover:border-line"
          aria-disabled="true"
          data-fill="next"
          ><span
            data-testid="nm"
            data-nm
            class="group/nm flex flex-col gap-0.5"
            ><b class="text-14 font-semibold">{{ d22('fillNext') }}</b
            ><small class="text-12 text-ink-3">{{ t('shell.soon') }}</small></span
          ></span
        >
      </template>
      <div v-else>
        <PanelRow
          v-for="x in splitRows"
          plain
          :key="x.key"
          :name="x.name"
          :dot="x.dot"
          :amount="fmtMoney(x.amount)"
        />
      </div>
    </section>
  </div>
</template>
