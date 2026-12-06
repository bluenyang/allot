<script setup lang="ts">
import { ref } from 'vue'

import PhoneHead from '../../components/shell/PhoneHead.vue'
import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import Dialog from '../../components/ui/Dialog.vue'
import Dropdown from '../../components/ui/Dropdown.vue'
import Field from '../../components/ui/Field.vue'
import Icon from '../../components/ui/Icon.vue'
import { won } from '../../components/ui/num'
import Seg from '../../components/ui/Seg.vue'
import TextArea from '../../components/ui/TextArea.vue'
import { CYC, D_DAY, D_MON } from './data/kit-sheet'
import { DD_ACCT } from './data/shared'
import { gTheme, ddAcct, memoDlg } from './state'

// 짝 칸 (.g2.keep): a field that comes and goes beside another keeps the pair two columns on a phone, so nothing moves
const cyc = ref<'m' | 'y'>('m')
const dDay = ref('25')
const dMon = ref('12')
const dlgP = ref(false)
</script>

<template>
  <Card
    title="아래 시트 (휴대폰)"
    desc="휴대폰에서는 같은 창이 아래에서 올라오는 시트 (위 모서리 12px, 높이 90vh까지)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center items-start! gap-2.5 gap-5!">
        <div
          data-phone
          class="group/phone relative flex h-135! h-160 w-97.5 max-w-full [transform:translateZ(0)] flex-col flex-nowrap [align-content:stretch] items-stretch overflow-hidden rounded-[16px] border border-line-2 bg-page"
        >
          <PhoneHead
            v-model:theme="gTheme"
            title="자금 흐름"
            ><Button
              sm
              kind="pri"
              icon="pencil"
              @click="dlgP = true"
              >고치기</Button
            ></PhoneHead
          >
          <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            <div
              data-kp
              class="group/kp relative flex flex-wrap items-center gap-2.5 gap-y-1.5 rounded-[10px] bg-tile px-2.5 py-1.5 max-[760px]:px-2.5 max-[760px]:py-1.5"
            >
              <span
                class="grid h-7.5 w-7.5 flex-none place-items-center rounded-full bg-living-soft text-living-ink max-[760px]:h-7.5 max-[760px]:w-7.5"
                ><Icon name="wallet" /></span
              ><span
                class="flex min-w-min flex-1 flex-row items-center justify-between gap-2 group-has-[[data-kparts]]/kp:group-data-phone/phone:flex-wrap group-has-[[data-kparts]]/kp:group-data-phone/phone:gap-y-0 max-[760px]:flex-1 max-[760px]:flex-row max-[760px]:items-center max-[760px]:justify-between max-[760px]:gap-2 max-[760px]:group-has-[[data-kparts]]/kp:flex-wrap max-[760px]:group-has-[[data-kparts]]/kp:gap-y-0"
                ><small
                  class="overflow-visible! text-12 font-semibold wrap-anywhere [text-overflow:clip]! whitespace-normal! text-ink-3 group-has-[[data-kl]]/kp:pr-11.5 group-has-[[data-kl]]/kp:group-data-phone/phone:pr-0 group-has-[>[data-kbtn]]/kp:first:pr-7.5 group-has-[>[data-kbtn]]/kp:group-data-phone/phone:first:pr-0 max-[760px]:group-has-[[data-kl]]/kp:pr-0 max-[760px]:first:[flex:0_0_auto] max-[760px]:first:break-keep max-[760px]:group-has-[>[data-kbtn]]/kp:first:pr-0"
                  >생활비 통장</small
                ><b
                  class="overflow-visible! text-17 leading-[1.25] font-extrabold tracking-[-0.02em] [text-overflow:clip]! whitespace-nowrap! tabular-nums max-[760px]:text-17"
                  >{{ won(890000) }}</b
                ></span
              >
            </div>
            <p class="m-0 text-12 text-ink-3">고치기를 누르면 아래 시트가 올라와요.</p>
          </div>
          <Dialog
            v-if="dlgP"
            title="통장 고치기"
            :width="520"
            @close="dlgP = false"
          >
            <Field
              class="gap-2!"
              v-slot="{ id }"
              label="이름"
              ><input
                :id="id"
                class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink"
                type="text"
                value="생활비 통장"
            /></Field>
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
              label="주기"
              as-button
              ><Seg
                class="flex! w-full!"
                v-model="cyc"
                :items="CYC"
                label="주기"
            /></Field>
            <div
              class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))]"
            >
              <Field
                class="gap-2!"
                v-slot="{ id, lid }"
                label="들어오는 날"
                as-button
                ><Dropdown
                  :id="id"
                  v-model="dDay"
                  :options="D_DAY"
                  title="들어오는 날"
                  full
                  :labelledby="lid"
              /></Field>
              <Field
                class="gap-2!"
                v-if="cyc === 'y'"
                v-slot="{ id, lid }"
                label="들어오는 달"
                as-button
                ><Dropdown
                  :id="id"
                  v-model="dMon"
                  :options="D_MON"
                  title="들어오는 달"
                  full
                  :labelledby="lid"
              /></Field>
            </div>
            <Field
              class="gap-2!"
              v-slot="{ id }"
              label="메모"
              opt
              ><TextArea
                :id="id"
                v-model="memoDlg"
                placeholder="예: 월급날 자동이체"
            /></Field>
            <template #foot
              ><span class="sp flex-1" /><Button
                sm
                @click="dlgP = false"
                >취소</Button
              ><Button
                sm
                kind="pri"
                @click="dlgP = false"
                >저장</Button
              ></template
            >
          </Dialog>
        </div>
        <p class="m-0 min-w-50 flex-1 text-12 leading-[1.5] text-ink-3">
          휴대폰 (760px 이하)에서 .dlgbg는 화면 아래에 붙고 (align-items: flex-end), .dlg는 폭 100%
          · 위 모서리만 둥글게. 내용이 길면 시트 안에서 내려가요. 휴대폰에서 두 칸 줄 (.g2)은 한
          칸씩이지만, 한쪽이 나타났다 사라지는 짝 (.g2.keep: 해마다를 고르면 날 옆에 달)은 두 칸
          그대로라 아래 칸과 저장 버튼이 움직이지 않아요. 주기를 바꿔 보세요.
        </p>
      </div>
    </div>
  </Card>
</template>
