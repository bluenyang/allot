<script setup lang="ts">
import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import HelpButton from '../../components/ui/HelpButton.vue'
import Pill from '../../components/ui/Pill.vue'
import SmallLink from '../../components/ui/SmallLink.vue'
import TextButton from '../../components/ui/TextButton.vue'
</script>

<template>
  <Card
    title="버튼"
    desc="높이 36 · 작게 32 · 창 안 40 · 로그인 44. 아이콘 + 글자는 간격 6, 아이콘 16."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
      >
        <Button
          kind="pri"
          icon="plus"
          >지출 추가</Button
        ><Button icon="download">CSV</Button><Button kind="ghost">취소</Button
        ><Button
          kind="bad"
          icon="trash"
          >지우기</Button
        ><Button kind="danger">완전히 지우기</Button><Button disabled>못 누름</Button>
      </div>
      <div
        class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
      >
        <Button
          sm
          kind="pri"
          icon="plus"
          >작게 · 주</Button
        ><Button
          sm
          icon="pencil"
          >작게</Button
        ><Button
          sm
          brand
          >이번 달로</Button
        ><TextButton>글자 버튼</TextButton><SmallLink to="/flow">자금 흐름</SmallLink
        ><span class="text-12 text-ink-3"
          >물음표 도움말<HelpButton text="물음표 버튼: 짧은 설명을 말풍선으로"
        /></span>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        주 버튼 (브랜드 초록)은 한 화면 머리에 하나. 지우기는 테두리 빨강(bad), 되돌릴 수 없는 것만
        꽉 찬 빨강(danger).
      </p>
    </div>
  </Card>
  <Card
    title="말풍선 (.ktip)"
    desc="직접 그린 말풍선: 올림·Tab에 뜨고 Esc·누름·떠남에 닫힘. 화면 밖이면 안쪽으로, 위가 모자라면 아래로. 여러 줄은 \n."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
      >
        <Button
          sm
          tip="한 줄 말풍선"
          >한 줄</Button
        ><Button
          sm
          :tip="'실제 금액 ₩17,600 · 영수증 · 11/14\n예상 ₩17,000보다 +600\n차이는 이 달 여유에서 빠져요'"
          >여러 줄</Button
        ><Pill
          icon="info"
          tip="Tab으로도 떠요"
          >표시에도</Pill
        >
      </div>
    </div>
  </Card>
</template>
