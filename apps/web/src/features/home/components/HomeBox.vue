<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import IconButton from '../../../components/ui/IconButton.vue'
import InfoPanel from '../../../components/ui/InfoPanel.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { flowTo } from '../homeUi'
import { useHomeCtx } from '../useHomeCtx'
import HomeBoxFlow from './HomeBoxFlow.vue'
import HomeBoxIncome from './HomeBoxIncome.vue'

const { box, phone, boxTitle, closeBox, openSalary, h, fig, ym } = useHomeCtx()
</script>

<template>
  <div
    data-testid="sheetbg"
    v-if="phone"
    class="hidden max-[760px]:fixed max-[760px]:inset-0 max-[760px]:z-65 max-[760px]:block max-[760px]:bg-scrim"
    aria-hidden="true"
    @click="closeBox"
  />
  <InfoPanel
    :title="boxTitle"
    :class="{
      'sheet max-[760px]:fixed max-[760px]:right-0 max-[760px]:bottom-0 max-[760px]:left-0 max-[760px]:z-66 max-[760px]:max-h-[85vh] max-[760px]:overflow-y-auto max-[760px]:rounded-[12px_12px_0_0] max-[760px]:border max-[760px]:border-line-2 max-[760px]:shadow-[0_16px_40px_var(--sh-18)] max-[760px]:[border-bottom:0]':
        phone,
    }"
    :data-sheet="phone ? '' : undefined"
    :data-box="box"
  >
    <template #actions
      ><IconButton
        icon="x"
        :label="t('common.close')"
        @click="closeBox"
    /></template>
    <HomeBoxIncome v-if="box === 'inc'" />
    <HomeBoxFlow v-else />
    <template #foot>
      <template v-if="box === 'inc'">
        <Button
          sm
          icon="plus"
          to="/income"
          >{{ t('dashboard.home.writeExtra') }}</Button
        >
        <span class="grow" />
        <Button
          sm
          :kind="h.salary.value.received === null ? 'pri' : undefined"
          icon="doc"
          data-testid="home-salary"
          @click="openSalary"
          >{{ t('dashboard.home.writeSalary') }}</Button
        >
      </template>
      <template v-else-if="box === 'send'">
        <span class="flex-1 text-12 text-ink-3">{{ t('dashboard.home.box.sendFoot') }}</span>
        <Button
          sm
          icon="swap"
          :to="flowTo(ym)"
          >{{ t('dashboard.home.box.flow') }}</Button
        >
      </template>
      <template v-else-if="box === 'out'">
        <span class="flex-1 text-12 text-ink-3">{{
          fig.subsSpend > 0
            ? t('dashboard.home.box.outFootSubs', { amount: fmtMoney(fig.subsSpend) })
            : t('dashboard.home.box.outFoot')
        }}</span>
        <Button
          sm
          icon="doc"
          to="/spend/general"
          >{{ t('dashboard.home.box.spend') }}</Button
        >
      </template>
      <template v-else>
        <span class="grow" />
        <Button
          sm
          icon="pencil"
          :to="flowTo(ym)"
          >{{ t('dashboard.home.editSplit') }}</Button
        >
      </template>
    </template>
  </InfoPanel>
</template>
