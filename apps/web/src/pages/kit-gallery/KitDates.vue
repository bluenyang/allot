<script setup lang="ts">
import { monthDay } from '@allot/core/calc'
import { ref, computed } from 'vue'

import Card from '../../components/ui/Card.vue'
import DateField from '../../components/ui/DateField.vue'
import { dayShort } from '../../components/ui/dates'
import Field from '../../components/ui/Field.vue'
import MonthPicker from '../../components/ui/MonthPicker.vue'
import { NOW, band, TODAY } from './data/shared'
import { ym, ym3, dt } from './state'

const ym2 = ref(NOW)
// the board's date shift helper is the app's monthDay (src/lib/calc.ts): a pay day on a weekend moves to the day before
const shiftNote = computed(() => {
  if (!dt.value) return '날짜를 고르면 주말·공휴일 옮김을 보여 줘요'
  const m = monthDay(dt.value.slice(0, 7), Number(dt.value.slice(8, 10)), 'before', new Set())
  return m.shifted
    ? `월급날이면 ${dayShort(m.date, 'ko')}로 앞당겨요 (주말·공휴일)`
    : '평일이라 그대로예요'
})
</script>

<template>
  <Card
    title="달 고르기 · 날짜 칸"
    desc="아무 달·아무 날짜나 (끝 없음). 이번 달로 버튼은 늘 같은 자리 (이번 달이면 흐리게)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">달 고르기</span
        ><MonthPicker
          v-model="ym"
          :now="NOW"
          :band="band"
          :changed="(m) => m === '2026-12'"
        >
          <template #legend
            ><span class="inline-flex items-center gap-2.5"
              ><span class="inline-flex items-center gap-1"
                ><i class="inline-block h-2 w-2 flex-none rounded-full bg-label" />바뀜</span
              ><span class="inline-flex items-center gap-1"
                ><i class="inline-block h-0.75 w-2 rounded-[2px] bg-neutral" /><i
                  class="inline-block h-0.75 w-2 rounded-[2px] bg-brand"
                />밑줄 = 구간</span
              ></span
            ></template
          > </MonthPicker
        ><span class="text-12 text-ink-3">구간 밑줄 · 바뀐 달 표시</span>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">작게 (도구 줄)</span
        ><MonthPicker
          v-model="ym2"
          :now="NOW"
          sm
          :band="band"
        />
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">입력용 달 칸</span
        ><MonthPicker
          v-model="ym3"
          :now="NOW"
          field
          clearable
          placeholder="시작 달 고르기"
          group="시작 달"
        />
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">날짜 칸</span>
        <div class="flex max-w-80 min-w-0 flex-1 flex-col gap-1.5">
          <Field
            v-slot="{ id, lid }"
            label="결제일"
            as-button
            ><DateField
              :id="id"
              v-model="dt"
              :labelledby="lid"
              :today="TODAY"
              clearable /></Field
          ><span class="text-12 text-ink-3 tabular-nums">{{ shiftNote }}</span>
        </div>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        날짜 칸: 칸에서 Enter·Space = 펼침 (고른 날에 초점), 날짜 사이는 Tab, Esc = 닫고 칸으로.
        일요일 경고 글자, 토요일 보냄 글자. 날짜 옮김 도우미 _shift(날짜, −1 앞당김 | +1 미룸)이
        주말·공휴일을 건너뛰어요.
      </p>
    </div>
  </Card>
</template>
