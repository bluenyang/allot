<script setup lang="ts">
import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import { dlgA, step, ad } from './state'
</script>

<template>
  <Card
    title="큰 창 (데스크톱)"
    desc="폼은 오른쪽 상자가 아니라 보이는 버튼 → 가운데 큰 창. 바탕을 누르거나 닫기·Esc로 닫혀요."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
      >
        <Button
          kind="pri"
          icon="plus"
          @click="
            dlgA = true;
            step = 1
          "
          >지출 추가 (단계 창)</Button
        ><Button
          icon="receipt"
          @click="ad = 'coat'"
          >실제 금액 넣기 창</Button
        ><span class="text-12 text-ink-3"
          >창 안: 고르기 칸 full, 달 칸, 날짜 칸, 아이콘 고르기, 고르기 카드, seg가 44px로</span
        >
      </div>
    </div>
  </Card>
</template>
