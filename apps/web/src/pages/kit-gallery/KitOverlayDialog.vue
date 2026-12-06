<script setup lang="ts">
import Button from '../../components/ui/Button.vue'
import ChoiceCards from '../../components/ui/ChoiceCards.vue'
import DateField from '../../components/ui/DateField.vue'
import Dialog from '../../components/ui/Dialog.vue'
import Dropdown from '../../components/ui/Dropdown.vue'
import Field from '../../components/ui/Field.vue'
import IconPicker from '../../components/ui/IconPicker.vue'
import MoneyInput from '../../components/ui/MoneyInput.vue'
import MonthPicker from '../../components/ui/MonthPicker.vue'
import { won } from '../../components/ui/num'
import ResultBox from '../../components/ui/ResultBox.vue'
import Seg from '../../components/ui/Seg.vue'
import SumLine from '../../components/ui/SumLine.vue'
import TextArea from '../../components/ui/TextArea.vue'
import { DD_ACCT, NOW, TODAY, CHOICES, SEG_U } from './data/shared'
import { step, dlgA, ddAcct, ym3, ico, money, dt, cho, segU, memoDlg } from './state'
</script>

<template>
  <Dialog
    v-if="dlgA"
    title="지출 추가"
    hint="큰 창: 600–720px, 입력칸 44px, 글자 15px. 단계가 있으면 위에 단계 줄"
    :width="680"
    :steps="['무엇을', '얼마나', '확인']"
    :step="step"
    @close="dlgA = false"
  >
    <template v-if="step === 1">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        label="이름"
        req
        ><input
          :id="id"
          class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink"
          type="text"
          placeholder="예: 겨울 외투"
      /></Field>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          label="받는 통장"
          as-button
          ><Dropdown
            :id="id"
            v-model="ddAcct"
            :options="DD_ACCT"
            title="받는 통장"
            full
            :labelledby="lid"
        /></Field>
        <Field
          class="gap-2!"
          label="시작 달"
          hint="비워 두면 이번 달부터"
          as-button
          ><MonthPicker
            v-model="ym3"
            :now="NOW"
            field
            clearable
            placeholder="시작 달 고르기"
            group="시작 달"
        /></Field>
      </div>
      <Field
        class="gap-2!"
        label="아이콘"
        as-button
        ><IconPicker
          v-model="ico"
          tone="living"
      /></Field>
    </template>
    <template v-if="step === 2">
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id }"
          label="금액"
          req
          hint="원 단위"
          ><MoneyInput
            :id="id"
            v-model="money"
        /></Field>
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          label="결제일"
          as-button
          ><DateField
            :id="id"
            v-model="dt"
            :labelledby="lid"
            :today="TODAY"
            clearable
        /></Field>
      </div>
      <Field
        class="gap-2!"
        label="내는 방법"
        as-button
        ><ChoiceCards
          v-model="cho"
          :items="CHOICES"
          label="내는 방법"
      /></Field>
      <Field
        class="gap-2!"
        label="반복"
        as-button
        ><Seg
          class="flex! w-full!"
          v-model="segU"
          :items="SEG_U"
          label="반복"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        label="메모"
        opt
        ><TextArea
          :id="id"
          v-model="memoDlg"
          placeholder="예: 부가세 포함"
      /></Field>
    </template>
    <template v-if="step === 3">
      <SumLine
        name="겨울 외투"
        sub="생활비 통장"
        :value="won(money ?? 0)"
      />
      <ResultBox
        label="이 달 여유"
        :value="won(-278250)"
        color="text-warn-ink"
        hint="저장하면 대기 중인 변경 없이 바로 반영돼요"
      />
    </template>
    <template #foot>
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step--"
        >앞으로</Button
      ><span class="sp flex-1" /><span class="text-13 text-ink-3"
        >{{ step }} / 3 · {{ ['', '무엇을', '얼마나', '확인'][step] }}</span
      >
      <Button
        sm
        @click="dlgA = false"
        >취소</Button
      ><Button
        v-if="step < 3"
        sm
        kind="pri"
        icon-end="chev-r"
        @click="step++"
        >다음</Button
      ><Button
        v-else
        sm
        kind="pri"
        icon="check"
        @click="dlgA = false"
        >저장</Button
      >
    </template>
  </Dialog>
</template>
