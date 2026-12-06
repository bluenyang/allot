<script setup lang="ts">
// 현황 (spec 019 S-13, S-14; spec 022 R-4: the design canvas's layout). The head: the date and what happens today, the
// month, CSV and 기록 추가; under it the basis, the phase and the month's dates. The four numbers 들어옴 · 보냄 · 빠짐 · 여유,
// the bar of where the money goes (a line at 들어옴, the part past it hatched), this month's automatic transfers and where
// 여유 goes (or, when it is short, the ways to cover it). Under them the tabs 예정 / AI 제안 / 확인할 것 / 고정 지출 추이 (kept
// from the screen before, spec 022 R-4). Beside them the aside (할 일, 곧 나가는 돈, 다가오는 일정), which shows what makes a
// number when its "자세히" is chosen (`?box=`; on a phone as a bottom sheet). Every input opens in a dialog. The numbers
// are monthMoney's (src/features/home/useHome.ts); the sections are in src/features/home/components/, the state they
// share in src/features/home/useHomeCtx.ts.
import ActualDialog from '../components/ui/ActualDialog.vue'
import Tabs from '../components/ui/Tabs.vue'
import HomeAddDialog from '../features/home/components/HomeAddDialog.vue'
import HomeAside from '../features/home/components/HomeAside.vue'
import HomeBox from '../features/home/components/HomeBox.vue'
import HomeCheckDialogs from '../features/home/components/HomeCheckDialogs.vue'
import HomeChecks from '../features/home/components/HomeChecks.vue'
import HomeHead from '../features/home/components/HomeHead.vue'
import HomeNext from '../features/home/components/HomeNext.vue'
import HomePending from '../features/home/components/HomePending.vue'
import HomeSplit from '../features/home/components/HomeSplit.vue'
import HomeSummary from '../features/home/components/HomeSummary.vue'
import HomeTrend from '../features/home/components/HomeTrend.vue'
import { provideHomeCtx } from '../features/home/useHomeCtx'
import { t } from '../i18n'
import { expectedOf } from '../lib/actuals'

const { today, box, tab, tabs, act, actualOf, effectLine, actBusy, saveAct, clearAct } =
  provideHomeCtx()
</script>

<template>
  <main
    class="home mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="home"
  >
    <HomeHead />

    <div
      class="flex flex-wrap items-start gap-5 has-[>[data-fpanel]]:grid has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] has-[>[data-paside]]:grid has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)] max-[1180px]:has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)] max-[760px]:gap-4"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <HomeSummary />
        <HomeSplit />

        <div class="flex flex-col gap-3">
          <Tabs
            v-model="tab"
            :items="tabs"
            :label="t('dashboard.viewLabel')"
          />

          <HomePending v-if="tab === 'pending'" />
          <HomeNext v-if="tab === 'next'" />
          <HomeChecks v-if="tab === 'checks'" />
          <HomeTrend v-if="tab === 'trend'" />
        </div>
      </div>

      <!-- the aside: shows only; a chosen number shows what makes it (on a phone as a bottom sheet) -->
      <HomeBox v-if="box" />
      <HomeAside v-else />
    </div>

    <!-- 실제 금액 넣기 (spec 020 R-3, R-5) -->
    <ActualDialog
      v-if="act"
      :key="JSON.stringify([act.of.kind, act.name])"
      :name="act.name"
      :when="act.when"
      :est="expectedOf(act.of)"
      :act="actualOf(act.of)"
      :income="act.of.kind === 'income'"
      :salary="act.of.kind === 'income' && act.of.itemId === null"
      :today="today"
      :effect="effectLine"
      :busy="actBusy"
      @close="act = null"
      @save="saveAct"
      @clear="clearAct"
    />

    <HomeAddDialog />
    <HomeCheckDialogs />
  </main>
</template>
