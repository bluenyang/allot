<script setup lang="ts">
import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import Mark from '../../components/ui/Mark.vue'
import { MARKERS } from './data/kit-marks'
import { say } from './state'
</script>

<template>
  <Card
    title="예상 / 확인됨 표시와 차이 줄"
    desc="금액마다 같은 표시 하나. 자리 폭 64px이라 예상 ↔ 확인됨이 바뀌어도 옆이 안 움직여요. 금액 칸은 140px."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        v-for="x in MARKERS"
        :key="x[0]"
        class="grid grid-cols-[120px_84px_140px_minmax(0,_1fr)] items-center gap-3 border-b border-b-pale px-0 py-2 text-13 last:[border-bottom:0]"
      >
        <b class="text-13">{{ x[0] }}</b
        ><Mark
          :mark="x[1]"
          focusable
        /><span
          data-testid="am"
          class="flex flex-col items-end"
          ><b class="tabular-nums">{{ x[1].main }}</b
          ><small
            v-if="x[1].hasD"
            class="block max-w-full overflow-hidden text-11 font-semibold text-ellipsis whitespace-nowrap text-ink-3 tabular-nums"
            >{{ x[1].estL }} <span :class="x[1].dfg">{{ x[1].d }}</span></small
          ></span
        ><span class="text-12 text-ink-3">{{ x[2] }}</span>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        차이 줄 세 길이: 넓은 곳 "예상 ₩17,000 → ₩17,600 +600", 목록 "예상 ₩17,000 +600", 좁은 상자
        "예상보다 +600" (예상은 말풍선에).
      </p>
    </div>
  </Card>
  <Card
    title="알림 띠 (toast)"
    desc="아래 가운데 검은 띠. 링크나 되돌리기 하나, 닫기. 휴대폰에서는 아래 막대 위 (84px)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
      >
        <Button
          sm
          @click="
            say({
              text: '정기결제를 하나 더했어요',
              link: { label: '지출에서 보기', to: '/spend/subs' },
            })
          "
          >링크 있는 알림</Button
        >
        <Button
          sm
          @click="say({ text: '항목 3개를 지웠어요', action: '되돌리기' })"
          >되돌리기 있는 알림</Button
        >
        <Button
          sm
          @click="say({ text: 'MCP 주소을(를) 복사했어요' })"
          >복사 알림</Button
        >
      </div>
    </div>
  </Card>
</template>
