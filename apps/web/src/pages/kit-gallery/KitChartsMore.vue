<script setup lang="ts">
import { ref } from 'vue'

import Card from '../../components/ui/Card.vue'
import ChoiceCards from '../../components/ui/ChoiceCards.vue'
import CodeBox from '../../components/ui/CodeBox.vue'
import MonthGrid from '../../components/ui/MonthGrid.vue'
import SectionNav from '../../components/ui/SectionNav.vue'
import SoonButton from '../../components/ui/SoonButton.vue'
import { SNAV, CBOX, KMODES, MGRID, MGNAME } from './data/kit-charts-more'

const kmode = ref<'light' | 'dark' | 'system'>('system')
</script>

<template>
  <!-- worker F (설정 · 관리): 섹션 메뉴 · 여러 줄 코드 상자 · 준비 중 버튼 · 아이콘 고르기 카드 · 달력 -->
  <Card
    title="섹션 메뉴 · 코드 상자 · 준비 중 버튼 · 달력"
    desc="섹션 메뉴: 화면의 구역이 주소인 목록 (데스크톱은 카드 속 세로 목록, 휴대폰은 옆으로 넘기는 둥근 버튼 줄), 기능이 없는 구역은 회색 + 준비 중. 코드 상자: 여러 줄 그대로, 오른쪽 위 복사. 준비 중 버튼: 자리와 모양은 그대로, 누를 수 없음. 고르기 카드는 아이콘을 이름 위에 둘 수 있음. 달력: 앞 달 · 오늘 · 뒤 달, 일요일과 표시된 날은 빨강, 아래에 그 달 목록."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">섹션 메뉴</span>
        <div class="max-w-65 min-w-0 flex-1">
          <SectionNav
            :items="SNAV"
            current="general"
            label="섹션 메뉴 예"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">코드 상자</span>
        <div class="max-w-130 min-w-0 flex-1">
          <CodeBox
            :value="CBOX"
            label="설정 복사"
            what="설정"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">준비 중 버튼</span
        ><SoonButton
          sm
          icon="download"
          >지금 백업</SoonButton
        ><SoonButton
          pri
          icon="plus"
          >새 연결</SoonButton
        >
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">아이콘 고르기 카드</span>
        <div class="max-w-130 min-w-0 flex-1">
          <ChoiceCards
            v-model="kmode"
            :items="KMODES"
            label="테마 예"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">달력</span>
        <div class="max-w-140 min-w-0 flex-1">
          <MonthGrid
            :events="MGRID"
            initial="2026-10"
            today="2026-10-14"
            label="달력 예"
            :month-name="MGNAME"
          />
        </div>
      </div>
    </div>
  </Card>
</template>
