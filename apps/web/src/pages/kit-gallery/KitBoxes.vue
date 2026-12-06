<script setup lang="ts">
import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import DangerBox from '../../components/ui/DangerBox.vue'
import DataTable from '../../components/ui/DataTable.vue'
import Dropdown from '../../components/ui/Dropdown.vue'
import DropZone from '../../components/ui/DropZone.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import Note from '../../components/ui/Note.vue'
import { won } from '../../components/ui/num'
import ReadValue from '../../components/ui/ReadValue.vue'
import ResultBox from '../../components/ui/ResultBox.vue'
import Seg from '../../components/ui/Seg.vue'
import SettingsRow from '../../components/ui/SettingsRow.vue'
import SumLine from '../../components/ui/SumLine.vue'
import Switch from '../../components/ui/Switch.vue'
import TodoBox from '../../components/ui/TodoBox.vue'
import { TBL_COLS, TBL } from './data/kit-boxes'
import { DD_PAY, SEG_U } from './data/shared'
import { ddPay, segU, sw1 } from './state'
</script>

<template>
  <Card title="빈 상태 · 표 · 설정 줄">
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-4">
        <div
          data-card
          class="group/card overflow-hidden rounded-card border border-line bg-card"
        >
          <EmptyState
            title="이 조건의 지출이 없어요"
            hint="+ 지출 추가로 더해요"
          />
        </div>
        <div
          data-card
          class="group/card rounded-card border border-line bg-card"
        >
          <EmptyState
            big
            icon="sparkles"
            title="무엇을 도와드릴까요?"
            hint="큰 빈 상태 (대화 처음)"
          />
        </div>
      </div>
      <DataTable
        :columns="TBL_COLS"
        :rows="TBL"
        row-key="a"
        ><template #cell="{ row, col }"
          ><span
            :class="row.fg"
            v-if="col === 'd'"
            :style="{ fontWeight: 700 }"
            >{{ row.d }}</span
          ><template v-else>{{ row[col] }}</template></template
        ></DataTable
      >
      <Card
        title="설정 줄 (.srow)"
        desc="이름·설명 왼쪽, 고르는 칸 오른쪽. 누르면 바로 적용."
        settings
        label="설정 줄 예"
      >
        <SettingsRow
          title="결제 수단"
          desc="목록을 거를 결제 수단"
          ><Dropdown
            v-model="ddPay"
            :options="DD_PAY"
            title="결제 수단"
        /></SettingsRow>
        <SettingsRow
          title="금액 단위"
          desc="요약 카드와 표. 입력칸과 창은 항상 원 단위"
          title-id="g-unit"
          ><Seg
            v-model="segU"
            :items="SEG_U"
            labelledby="g-unit"
        /></SettingsRow>
        <SettingsRow
          title="결제 알림"
          desc="결제 3일 전에 알려요"
          ><Switch
            v-model="sw1"
            label="결제 알림"
        /></SettingsRow>
        <SettingsRow
          title="기준 통화"
          desc="원화 고정"
          ><ReadValue>KRW · 대한민국 원 (₩)</ReadValue></SettingsRow
        >
      </Card>
    </div>
  </Card>
  <Card title="메모 · 경고 · 할 일 · 파일 놓는 곳">
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <Note>회색 메모: 알아 두면 좋은 것 (.note2)</Note>
      <Note warn>경고 메모: 되돌릴 수 없거나 확인이 필요한 것 (.note2.warn)</Note>
      <TodoBox
        :title="`적금 ${won(400000)}`"
        reason="받을 통장이 없어요"
        ><Button sm>통장 고르기</Button></TodoBox
      >
      <ResultBox
        label="이 달 여유"
        :value="won(-278250)"
        color="text-warn-ink"
        hint="결과 상자 (.box2): 이 값이면 무엇이 바뀌나"
      />
      <SumLine
        name="겨울 외투"
        sub="11/18 결제"
        label="예상"
        :value="won(159000)"
      />
      <DangerBox
        title="모든 데이터 지우기"
        text="되돌릴 수 없어요. 먼저 내보내기를 하세요."
        ><Button
          kind="bad"
          icon="trash"
          >지우기</Button
        ></DangerBox
      >
      <DropZone
        title="명세서 파일을 놓거나 눌러서 고르세요"
        hint="PDF · CSV · XLSX · 이 서버에서만 읽어요"
      />
    </div>
  </Card>
</template>
