<script setup lang="ts">
import { ref } from 'vue'

import Card from '../../components/ui/Card.vue'
import ConfirmBar from '../../components/ui/ConfirmBar.vue'
import FlowMini from '../../components/ui/FlowMini.vue'
import FlowRibbons from '../../components/ui/FlowRibbons.vue'
import RoundStrip from '../../components/ui/RoundStrip.vue'
import {
  KNODES,
  KLINKS,
  KCOLS,
  MHEAD,
  MITEMS,
  MHEAD2,
  MITEMS2,
  RSTRIP,
  RSTRIP_DONE,
} from './data/kit-charts-flow'
import { fpick, fhi } from './state'

const mpick = ref<string | null>(null)
</script>

<template>
  <Card
    title="흐름 카드 (디자인) · 휴대폰 두 단계 흐름도"
    desc="흐름 띠의 카드에 kind 줄을 주면 아이콘 없이 종류 · 이름 · 금액, rows = 통장 카드의 줄: 들어옴 · 이체 · 나감에 뜻의 점, 줄 아래 남음 · 잔액 (남음 0 아래 = 주의 배지, 잔액 0 아래 = 경고 배지와 빨강), warn = 경고 바탕과 테두리 (통장 카드는 쓰지 않음). cols = 열 이름. 휴대폰: 위 카드(수입 또는 통장) → 왼쪽 막대 → 띠 → 오른쪽 카드. 띠 굵기 = 금액, 고른 카드의 띠만 진하게, 점선 카드 = 할 일이 있는 카드."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <FlowRibbons
        pick
        :nodes="KNODES"
        :links="KLINKS"
        :cols="KCOLS"
        :scale="88 / 3200000"
        :width="690"
        :height="388"
        :selected="fpick"
        :hi="fhi"
        label="디자인 흐름 카드 예"
        @pick="(k) => (fpick = fpick === k ? null : k)"
      />
      <div class="flex flex-wrap items-start gap-4">
        <div class="min-w-0 [flex:0_1_360px]">
          <FlowMini
            :head="MHEAD"
            :items="MITEMS"
            color="text-send"
            label="분배"
            :selected="mpick"
            @pick="(k) => (mpick = mpick === k ? null : k)"
          />
        </div>
        <div class="min-w-0 [flex:0_1_360px]">
          <FlowMini
            :head="MHEAD2"
            :items="MITEMS2"
            color="text-spend"
            label="여유와 지출"
            :selected="mpick"
            @pick="(k) => (mpick = mpick === k ? null : k)"
          />
        </div>
      </div>
    </div>
  </Card>
  <!-- worker B (지출): 확인 막대 · 회차 띠 -->
  <Card
    title="확인 막대 · 회차 띠"
    desc="확인 막대: 한 달 금액 중 확인됨(채움)과 예상(옅은 바탕 + 점선). 회차 띠: 회차마다 한 칸, 낸 회차 채움 · 다음 회차 테두리 · 남은 회차 옅게, 한 줄에 12칸까지 (넘으면 다음 줄). 칸마다 말풍선."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">확인 막대</span>
        <div class="max-w-140 min-w-0 flex-1">
          <ConfirmBar
            :confirmed="214650"
            :expected="174300"
            label="이달 빠짐, 확인됨 ₩214,650, 예상 ₩174,300"
            confirmed-label="확인됨"
            expected-label="예상"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">회차 띠</span>
        <div class="max-w-140 min-w-0 flex-1">
          <RoundStrip
            :cells="RSTRIP"
            label="회차 띠 예, 12회 중 6회 냄"
            :legend="[
              { state: 'paid', label: '냄', value: '6회 · ₩900,000' },
              { state: 'next', label: '다음', value: '7회 · 12월 28일' },
              { state: 'left', label: '남음', value: '5회 · ₩750,000' },
            ]"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">끝남 (off)</span>
        <div class="max-w-140 min-w-0 flex-1">
          <RoundStrip
            :cells="RSTRIP_DONE"
            label="다 낸 회차 띠 예"
            off
          />
        </div>
      </div>
    </div>
  </Card>
</template>
