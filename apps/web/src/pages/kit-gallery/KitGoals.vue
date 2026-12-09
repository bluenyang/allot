<script setup lang="ts">
import { ref } from 'vue'

import CalendarGrid from '../../components/ui/CalendarGrid.vue'
import Card from '../../components/ui/Card.vue'
import GoalRow from '../../components/ui/GoalRow.vue'
import { GROWS, CAL_EV, calDay, CAL_LEG } from './data/kit-goals'
import { say } from './state'

const gsel = ref('a')
const calSel = ref('2026-12-10')
</script>

<template>
  <Card
    title="목표 줄 (GoalRow)"
    desc="저축 · 투자 · 생활 항목 표 (.gtable): 줄을 누르면 고름 (브랜드 옅은 바탕, aria-pressed), 연필은 따로. 목표 칸 = 글 + 막대 + 줄 (한도 가까움은 경고색). 휴대폰에서는 카드 (고른 카드 2px 브랜드 테두리). (worker C)"
  >
    <div class="overflow-x-auto">
      <div class="min-w-180 max-[760px]:min-w-0">
        <div
          class="grid grid-cols-[minmax(0,_1fr)_48px] items-center border-t border-t-line max-[760px]:mx-0 max-[760px]:mt-0 max-[760px]:mb-2.5 max-[760px]:hidden max-[760px]:items-start max-[760px]:rounded-card max-[760px]:border max-[760px]:border-line max-[760px]:bg-card"
          aria-hidden="true"
        >
          <div
            data-testid="gtm"
            class="focus-visible:outline-offset--2 grid w-full cursor-default grid-cols-[minmax(0,_1.4fr)_140px_minmax(0,_1fr)_minmax(0,_1.3fr)_130px] items-center gap-3 border-0 bg-transparent pt-2.5 pr-0 pb-2.5 pl-5 text-left text-12 font-semibold text-ink-3 focus-visible:[outline:2px_solid_var(--ink)] max-[760px]:grid-cols-[minmax(0,_1fr)_auto] max-[760px]:gap-2.5 max-[760px]:[grid-template-areas:'n_a'_'g_g'_'e_e']"
          >
            <span>이름</span
            ><span
              class="flex flex-col items-end gap-0.5 text-right whitespace-nowrap max-[760px]:[grid-area:a]"
              >금액 · 비율</span
            ><span>은행 · 계좌</span><span>목표</span
            ><span
              class="text-right font-semibold whitespace-nowrap max-[760px]:flex max-[760px]:justify-between max-[760px]:gap-2 max-[760px]:text-12 max-[760px]:[grid-area:e]"
              >12월 말 잔액</span
            >
          </div>
        </div>
        <GoalRow
          v-for="r in GROWS"
          :key="r.id"
          :name="r.name"
          :sub="r.sub"
          :tags="r.tags"
          :amount="r.amount"
          :amount-sub="r.amountSub"
          :acct="r.acct"
          :goal="r.goal"
          :end="r.end"
          end-label="12월 말"
          :on="gsel === r.id"
          :edit-label="`${r.name} 고치기`"
          @pick="gsel = r.id"
          @edit="say({ text: `${r.name} 고치기 창을 여는 자리예요` })"
        />
      </div>
    </div>
  </Card>
  <Card
    title="달력 칸 (CalendarGrid)"
    desc="일정 화면의 달: 일요일부터, 날마다 일정 칩 (이름 + 뜻 색 금액), 셋을 넘으면 +n, 오늘은 브랜드 원, 고른 날은 브랜드 옅은 바탕 · 1.5px 테두리, 앞뒤 달은 흐리게. 점선 칩 = 확인 필요. 휴대폰에서는 점, 범례는 아래. (worker D)"
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <CalendarGrid
        v-model:selected="calSel"
        ym="2026-12"
        :events="CAL_EV"
        :holidays="{ '2026-12-25': '성탄절' }"
        today="2026-12-10"
        :weekdays="['일', '월', '화', '수', '목', '금', '토']"
        label="2026년 12월 달력"
        :day-label="calDay"
        :more="(n: number) => `+${n}건`"
        :count="(n: number) => `일정 ${n}건`"
        :legend="CAL_LEG"
      />
      <span class="text-12 text-ink-3">고른 날: {{ calSel }}</span>
    </div>
  </Card>
</template>
