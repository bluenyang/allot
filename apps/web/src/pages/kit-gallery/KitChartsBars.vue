<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import DiffBars from '../../components/ui/DiffBars.vue'
import FlowRibbons from '../../components/ui/FlowRibbons.vue'
import FlowTree from '../../components/ui/FlowTree.vue'
import KvList from '../../components/ui/KvList.vue'
import MiniBars from '../../components/ui/MiniBars.vue'
import { won } from '../../components/ui/num'
import RatioBar from '../../components/ui/RatioBar.vue'
import { mark as markColour } from '../../components/ui/tone'
import { bars, pbars, PNODES, TREE, RATIO_DASH, dbarsNone, KV } from './data/kit-charts-bars'
import { NODES, LINKS } from './data/shared'
import { fpick, fhi } from './state'
</script>

<template>
  <Card
    title="작은 막대 · 흐름 띠"
    desc="작은 막대 (.kcol): 지금 달 = 브랜드, 앞으로 = 중립. 흐름 띠: 굵기 = 금액, 색 = 가는 곳의 용도, 올리면 그 띠만 진하게 + 말풍선."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center items-end! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">잔액 예상</span
        ><MiniBars
          :bars="bars"
          label="생활비 통장 잔액 예상, 6달"
        /><span class="text-12 text-ink-3">생활비 통장 · 자금 흐름 상자와 같은 값</span>
      </div>
      <div class="flex flex-wrap items-center items-end! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">목표선 · 예상</span
        ><MiniBars
          :bars="pbars"
          label="적금 잔액 예상, 지금과 다섯 달"
          width="320px"
          current="out"
          soft="out"
          :height="130"
          :goal="{ value: 4800000, label: '목표 480만' }"
          :legend="{ solid: '지금 잔액', projected: '예상', goal: '목표' }"
        /><span class="text-12 text-ink-3"
          >저축 · 투자 상자: 지금 = 보냄 색, 앞으로 = 옅은 바탕 + 점선, 막대 위 짧은 금액, 목표 =
          여유 색 점선 (worker C)</span
        >
      </div>
      <FlowRibbons
        :nodes="NODES"
        :links="LINKS"
        :scale="88 / 3200000"
        :width="690"
        :height="388"
        label="자금 흐름 예: 급여 통장에서 생활비 통장 89만, △△은행 통장 33만, 적금 40만, 비상금 20만, 증권 계좌 140만"
      />
      <!-- 자금 흐름 (spec 021): the cards pick (2px brand border, aria-pressed), the picked card's ribbons strong, a dashed card that needs something; the phone's tree -->
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">고르는 흐름 띠</span
        ><span class="text-12 text-ink-3"
          >카드를 누르면 고름 (지금: {{ fpick ?? '없음' }}) · 고른 카드의 띠만 진하게 · 점선 = 할
          일이 있는 카드 · 이름은 두 줄까지, 낱말 사이에서 바꾸고 전체는 말풍선</span
        >
      </div>
      <FlowRibbons
        pick
        :nodes="PNODES"
        :links="LINKS"
        :scale="88 / 3200000"
        :width="690"
        :height="388"
        :selected="fpick"
        :hi="fhi"
        label="고르는 흐름 띠 예"
        @pick="(k) => (fpick = fpick === k ? null : k)"
      />
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">흐름 나무 (휴대폰)</span>
        <div class="max-w-97.5 min-w-0 flex-1 overflow-hidden rounded-[10px] border border-line">
          <FlowTree
            :rows="TREE"
            :selected="fpick"
            label="흐름 나무 예"
            @pick="(k) => (fpick = k)"
          />
        </div>
      </div>
    </div>
  </Card>
  <!-- worker A (spec 022 R-4) -->
  <Card
    title="점선 칸 · 안 적은 달 · 키·값 줄"
    desc="비율 막대의 점선 칸 = 아직 들어오지 않은 돈 (옅은 바탕 + 같은 색 점선). 위아래 막대의 점선 = 아직 안 적은 달 (범례에도 점선). 키·값 줄: 이름은 흐린 글자, 값은 오른쪽 (뜻 색·굵게 가능), box = 옅은 바탕 (흐름 카드의 아랫줄), warn = 경고 바탕."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <RatioBar
        :parts="RATIO_DASH"
        label="11월 들어올 돈: 확인됨과 아직 예상"
      />
      <div class="max-w-130">
        <DiffBars
          :bars="dbarsNone"
          label="받은 돈과 예상의 차이, 6달 (두 달 안 적음)"
          :up="{ label: '더 받음 (여유 늘어남)', color: markColour('rest') }"
          :down="{ label: '덜 받음 (여유 줄어듦)', color: markColour('warn') }"
          :empty="{ label: '아직 안 적음' }"
        />
      </div>
      <div class="flex max-w-80 flex-col gap-2.5">
        <KvList :items="KV" /><KvList
          box
          :items="[{ k: '11월 말 잔액 예상', v: won(412000) }]"
        /><KvList
          box
          warn
          :items="[
            {
              k: '이달 여유',
              v: `−${won(20000)} 모자람`,
              color: 'text-warn-ink',
              strong: true,
            },
          ]"
        />
      </div>
    </div>
  </Card>
</template>
