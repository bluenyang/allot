<script setup lang="ts">
import PanelRow from '../../../components/ui/PanelRow.vue'
import PanelSection from '../../../components/ui/PanelSection.vue'
import { mark } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { mdShort } from '../homeUi'
import { useHomeCtx } from '../useHomeCtx'

const { box, h, fig, dates, outRows, payOutRows, act } = useHomeCtx()
</script>

<template>
  <PanelSection
    v-if="box === 'send'"
    :title="t('dashboard.home.box.sendHint', { date: mdShort(dates.transfer.date) })"
  >
    <b class="text-24 font-extrabold tracking-[-0.02em] text-send-ink tabular-nums">{{
      fmtMoney(fig.send)
    }}</b>
    <div>
      <PanelRow
        v-for="o in h.sends.value"
        plain
        :key="o.key"
        :name="o.name"
        :sub="o.sub"
        :dot="mark('out')"
        :amount="fmtMoney(o.amount)"
      />
    </div>
    <span
      v-if="!h.sends.value.length"
      class="text-12 text-ink-3"
      >{{ t('dashboard.home.noOut') }}</span
    >
  </PanelSection>
  <!-- 이 달 지출 -->
  <PanelSection
    v-else-if="box === 'out'"
    :title="t('dashboard.home.box.outHint')"
  >
    <b class="text-24 font-extrabold tracking-[-0.02em] text-spend-ink tabular-nums">{{
      fmtMoney(fig.out)
    }}</b>
    <div>
      <PanelRow
        v-for="o in outRows"
        :key="o.key"
        :name="o.name"
        :sub="o.sub"
        :dot="mark('spend')"
        :amount="o.mark.main"
        :mark="o.mark"
        @receipt="act = { of: o.of, name: o.name, when: o.sub }"
      />
      <PanelRow
        v-for="o in payOutRows"
        :key="o.key"
        data-testid="payout-row"
        :name="o.name"
        :sub="o.sub"
        :dot="mark('spend')"
        :amount="o.mark?.main ?? fmtMoney(o.amount)"
        :mark="o.mark"
        @receipt="o.of && (act = { of: o.of, name: o.name, when: o.sub })"
      />
    </div>
    <span
      v-if="!outRows.length && !payOutRows.length"
      class="text-12 text-ink-3"
      >{{ t('dashboard.home.box.noSpend') }}</span
    >
  </PanelSection>
  <!-- 여유 -->
  <template v-else>
    <PanelSection :title="t('dashboard.home.box.restHint')">
      <b
        :class="fig.short ? 'text-warn-ink' : 'text-rest-ink'"
        class="tabular-nums"
        data-testid="box-rest"
        :style="{ fontSize: '24px', fontWeight: 800, letterSpacing: '-.02em' }"
        >{{ fmtMoney(fig.rest) }}</b
      >
      <span class="text-12 text-ink-3 tabular-nums"
        >{{ t('dashboard.home.kpi.left', { amount: fmtMoney(fig.left) }) }} ·
        {{
          t('dashboard.home.kpi.spent', {
            amount: fig.out ? `−${fmtMoney(fig.out)}` : fmtMoney(0),
          })
        }}</span
      >
      <span
        :class="fig.short ? 'text-warn-ink' : undefined"
        v-if="h.why.value"
        class="text-12 text-ink-3"
        >{{ h.why.value }}</span
      >
    </PanelSection>
    <PanelSection :title="t('dashboard.home.box.placeTitle')">
      <div>
        <PanelRow
          v-for="x in h.places.value"
          plain
          :key="x.key"
          :name="x.name"
          :sub="x.sub"
          :dot="mark(fig.short ? 'warn' : 'rest')"
          :amount="fmtMoney(x.amount)"
        />
      </div>
    </PanelSection>
  </template>
</template>
