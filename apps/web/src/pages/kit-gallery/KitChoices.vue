<script setup lang="ts">
import { ref } from 'vue'

import Card from '../../components/ui/Card.vue'
import Chips from '../../components/ui/Chips.vue'
import ChoiceCards from '../../components/ui/ChoiceCards.vue'
import Seg from '../../components/ui/Seg.vue'
import Switch from '../../components/ui/Switch.vue'
import Tabs from '../../components/ui/Tabs.vue'
import { SEG_D, chipsC, CHIPS_P, CHIPS_C } from './data/kit-choices'
import { TABS, SEG_F, SEG_U, CHOICES } from './data/shared'
import { tab, segF, segU, cho, sw1 } from './state'

const segD = ref<'a' | 'b' | 'c'>('a')
const pri = ref<string>('#14705A')
const chp = ref<'m' | 'y' | 'o'>('m')
// 비울 수 있는 칩 (clearable, worker C): pressing the chosen chip again chooses none
const chc = ref('')
const sw2 = ref(false)
const sw3 = ref(true)
</script>

<template>
  <Card
    title="밑줄 탭 · seg · 칩 · 고르기 카드 · 스위치"
    desc="정해진 부품: 모양을 바꾸지 않아요. 바뀌어도 옆 칸이 움직이지 않게 개수는 최소 폭 2ch."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <Tabs
        v-model="tab"
        :items="TABS"
        label="지출 종류"
        ><span class="mb-1.5 text-12 text-ink-3"
          >밑줄 탭 = 카드 밖, 44px, 2px 초록 밑줄, 개수 없음</span
        ></Tabs
      >
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">seg (거르기 + 개수)</span
        ><Seg
          v-model="segF"
          :items="SEG_F"
          label="상태로 거르기"
        />
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">seg (하나 고르기)</span
        ><Seg
          v-model="segU"
          :items="SEG_U"
          label="금액 단위"
        /><span class="min-w-0! min-w-30 text-12 font-semibold text-ink-3">못 고름 섞임</span
        ><Seg
          v-model="segD"
          :items="SEG_D"
          label="날짜 형식"
        />
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span
          id="ch-l"
          class="min-w-30 text-12 font-semibold text-ink-3"
          >칩 (색 점)</span
        ><Chips
          v-model="pri"
          :items="chipsC"
          labelledby="ch-l"
        />
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span
          id="ch2-l"
          class="min-w-30 text-12 font-semibold text-ink-3"
          >칩</span
        ><Chips
          v-model="chp"
          :items="CHIPS_P"
          labelledby="ch2-l"
        />
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span
          id="ch3-l"
          class="min-w-30 text-12 font-semibold text-ink-3"
          >비울 수 있는 칩</span
        ><Chips
          v-model="chc"
          :items="CHIPS_C"
          labelledby="ch3-l"
          clearable
          @clear="chc = ''"
        /><span class="text-12 text-ink-3"
          >고른 칩을 다시 누르면 안 고름 (지금: {{ chc || '없음' }})</span
        >
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span
          id="cho-l"
          class="min-w-30 text-12 font-semibold text-ink-3"
          >고르기 카드</span
        >
        <div class="min-w-0 flex-1">
          <ChoiceCards
            v-model="cho"
            :items="CHOICES"
            labelledby="cho-l"
          />
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">스위치</span
        ><Switch
          v-model="sw1"
          label="결제 알림"
        /><span>결제 알림</span
        ><Switch
          v-model="sw2"
          label="주말이면 미루기"
        /><span>주말이면 미루기</span
        ><Switch
          v-model="sw3"
          label="관리자만 바꿀 수 있음"
          disabled
        /><span class="text-12 text-ink-3">못 바꿈</span>
      </div>
    </div>
  </Card>
</template>
