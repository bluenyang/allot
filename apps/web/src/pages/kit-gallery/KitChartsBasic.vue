<script setup lang="ts">
import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import DiffBars from '../../components/ui/DiffBars.vue'
import HeroCard from '../../components/ui/HeroCard.vue'
import Kpi from '../../components/ui/Kpi.vue'
import KpiRow from '../../components/ui/KpiRow.vue'
import MonthPicker from '../../components/ui/MonthPicker.vue'
import RatioBar from '../../components/ui/RatioBar.vue'
import StatTile from '../../components/ui/StatTile.vue'
import { mark as markColour } from '../../components/ui/tone'
import { KPIS3, RATIO } from './data/kit-charts-basic'
import { NOW, band, KPIS4, dbars } from './data/shared'
import { ym } from './state'
</script>

<template>
  <HeroCard
    title="자금 흐름"
    label="KPI 3칸과 막대"
  >
    <template #picker
      ><MonthPicker
        v-model="ym"
        :now="NOW"
        :band="band"
    /></template>
    <template #actions
      ><Button
        sm
        icon="download"
        tip="CSV 파일로 내려받기"
        >CSV</Button
      ><Button
        sm
        kind="pri"
        icon="plus"
        >보내기</Button
      ></template
    >
    <KpiRow :n="3"
      ><Kpi
        v-for="k in KPIS3"
        :key="k.label"
        :icon="k.icon"
        :tone="k.tone"
        :label="k.label"
        :value="k.value"
        :parts="'parts' in k ? k.parts : undefined"
    /></KpiRow>
    <RatioBar
      :parts="RATIO"
      label="이 달 나가는 돈의 용도"
    />
    <p class="m-0 text-12 leading-[1.5] text-ink-3">
      주인공 카드 (.hero): 화면 이름 + 달 고르기 + 머리 버튼, KPI 3칸 (들어옴 · 보냄 · 여유), 비율
      막대 + 범례. 막대 칸엔 글자가 없고, 올리거나 Tab으로 오면 말풍선. 값은 자금 흐름 2026년 11월과
      같아요.
    </p>
  </HeroCard>
  <Card
    title="KPI 4칸 (식)"
    desc="현황의 들어옴 − 보냄 − 빠짐 = 여유. 4칸이면 아이콘이 이름 줄로 올라가고, 금액은 잘리지 않아요. 아래 줄은 짧게 (12 · 600, 모든 칸 같음). 긴 설명은 점선 밑줄 줄의 말풍선 (들어옴 칸: 올리거나 Tab)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <KpiRow :n="4"
        ><Kpi
          v-for="k in KPIS4"
          :key="k.label"
          :icon="k.icon"
          :tone="k.tone"
          :label="k.label"
          :value="k.value"
          :lines="k.lines"
          :link="'link' in k ? k.link : undefined"
      /></KpiRow>
    </div>
  </Card>
  <Card
    title="숫자 칸의 작은 그림"
    help="달 추이가 없는 칸도 비어 보이지 않게: 진행 막대(meter, 전체 중 얼마 · 잴 것이 없으면 점선 빈 막대와 '아직 없음'), 작은 막대(bars, 항목·달마다 하나 · 말풍선)."
  >
    <div
      class="grid grid-cols-[repeat(4,_minmax(0,_1fr))] gap-3.5 px-4.5 py-4 max-[760px]:grid-cols-[1fr]"
    >
      <StatTile
        tone="bal"
        label="항목 수"
        value="4개"
        sub="구간별 금액이 있는 항목 0개"
        :bars="{
          label: '항목별 금액',
          values: [
            { v: 300000, tip: '식비 ₩300,000' },
            { v: 200000, tip: '교통 ₩200,000' },
            { v: 150000, tip: '용돈 ₩150,000' },
            { v: 100000, tip: '통신 ₩100,000' },
          ],
        }"
      />
      <StatTile
        tone="bal"
        label="생활비 통장 버퍼"
        value="₩300,000"
        sub="버퍼 사용 중 ₩90,000 · 남은 버퍼 ₩210,000"
        :meter="{ value: 90000, max: 300000, label: '버퍼 사용 30%', caption: '30%' }"
      />
      <StatTile
        tone="out"
        label="다음 이체"
        value="2026-12-26"
        sub="생활비 ₩750,000"
        :meter="{ value: 12, max: 30, label: '다음 이체까지 18일', caption: 'D-18' }"
      />
      <StatTile
        tone="rest"
        label="목표까지"
        value="목표 없음"
        sub="상품에 목표 금액을 정하면 보여요"
        :meter="{ value: 0, max: 0, label: '목표 없음' }"
      />
    </div>
  </Card>
  <Card
    title="위아래 막대"
    desc="예상과의 차이처럼 +/− 값 (.dbars). 가운데 선에서 많으면 위, 적으면 아래. 막대 모양·폭·간격은 작은 막대와 같고, 색은 뜻 (화면이 정함: 수입은 여유 · 경고), 범례 아래. 막대 끝에 짧은 금액, 올리거나 Tab = 말풍선 (전체 금액). 차이 없는 달은 선 위 짧은 회색 표시."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="max-w-130">
        <DiffBars
          :bars="dbars"
          label="받은 돈과 예상의 차이, 6달"
          :up="{ label: '예상보다 많이 받음', color: markColour('rest') }"
          :down="{ label: '예상보다 적게 받음', color: markColour('warn') }"
        />
      </div>
    </div>
  </Card>
</template>
