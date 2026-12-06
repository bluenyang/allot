<script setup lang="ts">
import { ymd } from '@allot/core/calc'
import { whenShort } from '@allot/core/event-when'
import { useRouter } from 'vue-router'

import Button from '../../../components/ui/Button.vue'
import Card from '../../../components/ui/Card.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import ListBox from '../../../components/ui/ListBox.vue'
import ListRow from '../../../components/ui/ListRow.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import PanelRow from '../../../components/ui/PanelRow.vue'
import PanelSection from '../../../components/ui/PanelSection.vue'
import ResultBox from '../../../components/ui/ResultBox.vue'
import { mark, NONE } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtDate, fmtMoney } from '../../../lib/display'
import { subName } from '../../../lib/store'
import { evDot, payName, paySub } from '../homePays'
import { mdShort, signed } from '../homeUi'
import { useHomeCtx } from '../useHomeCtx'

const router = useRouter()
const { h, paysSum, md, payMark, openPay, nextChanges, undated, nextEvents } = useHomeCtx()
</script>

<template>
  <ListBox :label="t('dashboard.upcomingPayments')">
    <template #tool>
      <b>{{ t('dashboard.upcomingPayments') }}</b>
      <span
        v-if="h.pays.value.length"
        class="text-12 text-ink-3 tabular-nums"
        >{{ t('dashboard.fromToday') }} ·
        {{ t('dashboard.paySummary', { n: h.pays.value.length, amount: fmtMoney(paysSum) }) }}</span
      >
      <span class="grow" />
      <OpenLink
        to="/spend/subs"
        :name="t('mf.kind.subs')"
      />
    </template>
    <!-- rule 5: the next five; the head says how many there are, the link goes to the whole list -->
    <ListRow
      v-for="p in h.pays.value.slice(0, 5)"
      :key="p.key"
      :icon="p.kind === 'sub' ? 'repeat' : 'receipt'"
      tone="spend"
      :name="payName(p)"
      :sub="paySub(p)"
      :side="[md(ymd(p.date)), `D-${p.dday}`]"
      :mark="payMark(p)"
      :amount="payMark(p).main"
      receipt
      @pick="router.push(p.kind === 'sub' ? '/spend/subs' : '/spend/general')"
      @receipt="openPay(p)"
    />
    <EmptyState
      v-if="!h.pays.value.length"
      :title="t('dashboard.noPay31')"
      :hint="
        h.nearest.value
          ? `${t('dashboard.nearest')} ${fmtDate(h.nearest.value.date)} ${h.nearest.value.sub.name}`
          : t('settings.general.noPayments')
      "
    />
  </ListBox>
  <Card :label="t('dashboard.tabNext')">
    <PanelSection
      v-if="h.later.value.length"
      :title="t('dashboard.after31')"
    >
      <template #right
        ><OpenLink
          to="/spend/subs"
          :name="t('mf.kind.subs')"
      /></template>
      <div>
        <PanelRow
          v-for="p in h.later.value.slice(0, 3)"
          plain
          :key="p.sub.id + p.date.getTime()"
          :name="p.sub.name"
          :sub="`${md(ymd(p.date))} · ${p.reason === 'yearly' ? t('dashboard.yearly') : p.sub.plan || '—'}`"
          :dot="mark('spend')"
          :amount="fmtMoney(p.krw)"
        />
      </div>
    </PanelSection>
    <PanelSection :title="t('dashboard.scheduledChanges')">
      <template #right
        ><OpenLink
          to="/spend/subs"
          :name="t('shell.pages.spend')"
      /></template>
      <div>
        <PanelRow
          v-for="c in nextChanges.slice(0, 3)"
          plain
          :key="c.id"
          :name="subName(c.subId)"
          :sub="`${md(c.effective!)}${c.note ? ` · ${c.note}` : ''}`"
          :dot="mark('spend')"
          :amount="`${signed(h.changeDelta(c.id, c.effective!))}${t('dashboard.perMonth')}`"
        />
        <PanelRow
          v-for="c in undated.slice(0, Math.max(0, 3 - nextChanges.length))"
          plain
          :key="c.id"
          :name="subName(c.subId)"
          :sub="`${t('dashboard.tbd')}${c.note ? ` · ${c.note}` : ''}`"
          :dot="NONE.mark"
          :amount="t('dashboard.notApplied')"
        />
      </div>
      <span
        v-if="!nextChanges.length && !undated.length"
        class="text-12 text-ink-3"
        >{{ t('dashboard.noChanges') }}</span
      >
    </PanelSection>
    <PanelSection :title="t('dashboard.leftTitle')">
      <ResultBox
        :label="`${t('dashboard.home.leftTransfer')} ${fmtMoney(h.left.value.transfer)} − ${t('dashboard.home.leftPaid')} ${fmtMoney(h.left.value.paid)}`"
        :value="fmtMoney(h.left.value.left)"
        :color="h.left.value.left < 0 ? 'text-warn-ink' : undefined"
        data-testid="left-after"
        :hint="
          h.left.value.left < 0
            ? t('dashboard.leftShort')
            : t('dashboard.leftRange', {
                from: mdShort(h.left.value.from),
                to: mdShort(h.left.value.to),
              })
        "
      />
    </PanelSection>
    <PanelSection :title="t('dashboard.upcomingEvents')">
      <template #right
        ><OpenLink
          to="/events"
          :name="t('shell.pages.events')"
      /></template>
      <div>
        <PanelRow
          v-for="e in nextEvents.slice(0, 3)"
          plain
          :key="e.id"
          :name="e.title"
          :sub="`${whenShort(e.when)} · ${e.kind}`"
          :dot="evDot(e.state)"
          amount=""
        />
      </div>
      <span
        v-if="!nextEvents.length"
        class="text-12 text-ink-3"
        >{{ t('dashboard.noEvents') }}</span
      >
    </PanelSection>
    <div
      class="flex items-center gap-2 rounded-[0_0_var(--r-card)_var(--r-card)] bg-hover px-4 py-3"
    >
      <Button
        sm
        icon="plus"
        to="/spend/general?add"
        >{{ t('dashboard.addPayment') }}</Button
      >
      <Button
        sm
        icon="calendar"
        to="/events"
        >{{ t('dashboard.viewCalendar') }}</Button
      >
    </div>
  </Card>
</template>
