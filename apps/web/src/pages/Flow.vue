<script setup lang="ts">
// 자금 흐름 (spec 021; spec 022 R-4: the design canvas's layout). The numbers are `moneyFlow`'s (src/lib/money-flow.ts):
// nothing is worked out here. The head: the month, CSV and 분배 고치기 (one dialog with 이 달만 / 이 구간 / 새 구간,
// FlowEditDialog); under it the 구간 toolbar (a phase dropdown that goes to it, the phase pill, the period, + 통장,
// + 보내기, + 구간) and the three numbers 들어옴 · 보냄 · 여유 (kept from the screen before). The map card: the legend,
// the column titles, income cards → account cards → outgo cards in as many columns as the chains need, ribbons as
// thick as their amounts, the cards in the design's look (kind line, name, amount; the pay account in the warning look
// when short, without a 모자람 line). On a phone: the design's two-stage maps (분배: what comes in → the accounts; then each account
// that sends on, the pay account first as 여유와 지출, kit FlowMini). A picked card shows "고른 카드 내역" in the box on
// the right (a bottom sheet on a phone): its kind, name, amount, 고치기, what comes in, what goes out, what is left —
// for an outgo card its items, for a 나가는 만큼 amount its lines. The box only shows; every change is a visible button
// that opens a large dialog (src/components/flow/). Under the map: the accounts and cards, the living items and the
// split settings (FlowSetup).
import { provide } from 'vue'

import FlowSetup from '../components/flow/FlowSetup.vue'
import FlowBox from '../features/flow/page/components/FlowBox.vue'
import FlowDialogs from '../features/flow/page/components/FlowDialogs.vue'
import FlowHead from '../features/flow/page/components/FlowHead.vue'
import FlowMapCard from '../features/flow/page/components/FlowMapCard.vue'
import { flowKey } from '../features/flow/page/flowKey'
import { useFlowPage } from '../features/flow/page/useFlowPage'

const page = useFlowPage()
provide(flowKey, page)
const { ym, accEdit, accView, cardEdit, xferEdit, linkOpen } = page
</script>

<template>
  <main
    class="flow mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="flow"
  >
    <FlowHead />
    <div
      class="flex flex-wrap items-start gap-5 has-[>[data-fpanel]]:grid has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] has-[>[data-paside]]:grid has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)] max-[1180px]:has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)] max-[760px]:gap-4"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <FlowMapCard />
        <FlowSetup
          :ym="ym"
          @edit-account="(a) => (accEdit = a)"
          @view-account="(id) => (accView = id)"
          @edit-card="(c) => (cardEdit = c)"
          @add-transfer="xferEdit = { initial: null }"
          @link="linkOpen = true"
        />
      </div>
      <FlowBox />
    </div>
    <FlowDialogs />
  </main>
</template>
