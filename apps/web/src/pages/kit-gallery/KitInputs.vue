<script setup lang="ts">
import { ref } from 'vue'

import Card from '../../components/ui/Card.vue'
import CopyRow from '../../components/ui/CopyRow.vue'
import Field from '../../components/ui/Field.vue'
import MoneyInput from '../../components/ui/MoneyInput.vue'
import ReadValue from '../../components/ui/ReadValue.vue'
import TextArea from '../../components/ui/TextArea.vue'
import TextInput from '../../components/ui/TextInput.vue'
import { money, memo } from './state'

const nm = ref('')
const memoFull = ref('부가세 포함 금액이에요.\n영수증은 메일함에 있어요.')
const memoOff = ref('관리자가 적은 메모 (못 고침)')
</script>

<template>
  <Card
    title="입력칸"
    desc="창 밖 40px · 창 안 44px (글자 15). 라벨 위, 힌트 아래. 필수 *, 선택 (선택)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-4">
        <Field
          v-slot="{ id, hid }"
          label="이름"
          req
          hint="목록·흐름도에 보이는 이름"
          ><TextInput
            :id="id"
            v-model="nm"
            placeholder="예: 생활비 통장"
            :describedby="hid"
            :invalid="nm.length > 0 && !nm.trim()"
        /></Field>
        <Field
          v-slot="{ id, hid }"
          label="금액"
          req
          hint="원 단위 그대로 · 쉼표는 저절로"
          ><MoneyInput
            :id="id"
            v-model="money"
            :describedby="hid"
        /></Field>
        <Field
          v-slot="{ id }"
          label="메모"
          opt
          ><TextArea
            :id="id"
            v-model="memo"
            placeholder="예: 부가세 포함"
        /></Field>
        <Field
          label="기준 통화"
          hint="바꿀 수 없는 값은 읽기 칸"
          as-button
          ><ReadValue>KRW · 대한민국 원 (₩)</ReadValue></Field
        >
      </div>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-4">
        <Field
          v-slot="{ id }"
          label="메모 (적은 것)"
          opt
          ><TextArea
            :id="id"
            v-model="memoFull"
        /></Field>
        <Field
          v-slot="{ id }"
          label="메모 (못 고침)"
          opt
          ><TextArea
            :id="id"
            v-model="memoOff"
            disabled
        /></Field>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        여러 줄 입력칸 (TextArea, .in.ta): 메모는 모든 고치기 창의 기본 칸 — 늘 보이고 여러 줄.
        입력칸과 같은 테두리·바탕·초점, 두 줄 높이 (창 안 84px), 오른쪽 아래 모서리로 늘려요. 길이
        제한은 따로 없고 API가 정해요.
      </p>
      <CopyRow
        value="https://allot.example.com/mcp"
        label="MCP 주소 복사"
        what="MCP 주소"
      />
    </div>
  </Card>
</template>
