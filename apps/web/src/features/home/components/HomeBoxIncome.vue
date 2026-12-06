<script setup lang="ts">
import KvTiles from '../../../components/ui/KvTiles.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import PanelRow from '../../../components/ui/PanelRow.vue'
import PanelSection from '../../../components/ui/PanelSection.vue'
import { mark } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { mdShort, signed } from '../homeUi'
import { useHomeCtx } from '../useHomeCtx'

const { h, inRows, openIncome } = useHomeCtx()
</script>

<template>
  <PanelSection :title="t('dashboard.home.box.received')">
    <template #right
      ><OpenLink
        to="/income"
        :name="t('shell.pages.income')"
    /></template>
    <b class="text-24 font-extrabold tracking-[-0.02em] text-income-ink tabular-nums">{{
      fmtMoney(h.income.value.total)
    }}</b>
    <span class="text-12 text-ink-3 tabular-nums"
      >{{ t('dashboard.home.expected', { amount: fmtMoney(h.income.value.expected) }) }} ·
      {{
        h.income.value.diff === 0
          ? t('dashboard.home.kpi.asExpected')
          : t('dashboard.home.vsExpected', { amount: signed(h.income.value.diff) })
      }}</span
    >
    <span class="text-12 text-ink-3">{{ h.basis.value.text }}</span>
  </PanelSection>
  <PanelSection :title="t('dashboard.home.colItem')">
    <div>
      <PanelRow
        v-for="r in inRows"
        :key="r.key"
        :data-income="r.key"
        :name="r.name"
        :sub="r.sub"
        :dot="mark('in')"
        :amount="r.mark.main"
        :mark="r.mark"
        @receipt="openIncome(r.itemId, r.name, r.whenText)"
      />
      <PanelRow
        v-for="x in h.income.value.extras"
        :key="x.id"
        :name="x.name"
        :sub="`${mdShort(x.date)} · ${t('dashboard.home.extraIncome')}`"
        :dot="mark('in')"
        :amount="fmtMoney(x.amount)"
      />
    </div>
    <KvTiles
      :items="[
        {
          k: `${t('dashboard.total')} · ${t('dashboard.home.colExpected')}`,
          v: fmtMoney(h.income.value.expected),
        },
        {
          k: `${t('dashboard.total')} · ${t('dashboard.home.colReceived')}`,
          v: fmtMoney(h.income.value.total),
        },
      ]"
    />
    <span
      v-if="h.laterIn.value"
      class="text-12 text-ink-3"
      >{{ h.laterIn.value }}</span
    >
  </PanelSection>
</template>
