<script setup lang="ts">
import { ref } from 'vue'

import Button from '../../components/ui/Button.vue'
import CapList from '../../components/ui/CapList.vue'
import Card from '../../components/ui/Card.vue'
import Ell from '../../components/ui/Ell.vue'
import LedgerRow from '../../components/ui/LedgerRow.vue'
import MonthPicker from '../../components/ui/MonthPicker.vue'
import { won } from '../../components/ui/num'
import PageHead from '../../components/ui/PageHead.vue'
import PageSub from '../../components/ui/PageSub.vue'
import Pill from '../../components/ui/Pill.vue'
import RowActions from '../../components/ui/RowActions.vue'
import Tabs from '../../components/ui/Tabs.vue'
import { U_SUB, U_AUTO, U_LONG } from './data/kit-same-role'
import { NOW, TABS } from './data/shared'
import { say, tab } from './state'

// one shape per role (user 2026-12-04): the head's month, a sub view, a few rows of a longer list, names that run out of room
const uYm = ref('2026-11')
const uSub = ref<'list' | 'preview' | 'plan' | 'calc'>('list')
</script>

<template>
  <Card
    title="같은 역할 · 같은 모양 (화면 머리 · 머리 아래 줄 · 탭 · 줄 동작 · 몇 줄만 · 말줄임)"
    desc="사용자 규칙 2026-12-04: 같은 역할·같은 위치는 같은 모양. 화면은 부품에 값만 넘기고, 부품의 모양을 고치지 않아요."
  >
    <div class="flex flex! min-w-0 flex-col flex-col! gap-3.5 gap-4.5! px-4.5 py-4">
      <div
        class="relative flex flex-col gap-4 overflow-hidden rounded-[10px] border border-line-2 bg-page p-4"
      >
        <PageHead
          title="수입"
          desc="화면 머리: 달 상자 · CSV (42×42, 테두리) · 주 버튼 (120px). 휴대폰에서는 달 + CSV 한 줄, 버튼은 다음 줄 왼쪽."
          :csv="{ label: 'CSV로 내보내기' }"
          :add="{ label: '실수령 추가', icon: 'plus' }"
          @csv="say({ text: 'CSV를 내려받는 자리예요' })"
          @add="say({ text: '실수령 추가 창을 여는 자리예요' })"
        >
          <template #month
            ><MonthPicker
              v-model="uYm"
              :now="NOW"
          /></template>
        </PageHead>
        <PageSub>
          <Pill tone="none">1구간 · 2026. 01 –</Pill
          ><span class="text-12 text-ink-3 tabular-nums">월급 11/25 · 이체 11/26</span>
          <template #actions
            ><Button
              sm
              icon="plus"
              >기타 수입</Button
            ><Button
              sm
              icon="plus"
              >수입 추가</Button
            ></template
          >
        </PageSub>
        <Tabs
          v-model="tab"
          :items="TABS"
          label="머리 아래 탭"
        />
      </div>
      <div class="relative overflow-hidden rounded-[10px] border border-line-2 bg-page p-4">
        <PageHead
          title="변경 내역"
          desc="버금 버튼 (테두리, 120px)과 CSV. 주 버튼이 없어도 같은 자리."
          :csv="{ label: 'CSV로 내보내기' }"
          :secondary="{ label: '대기 중인 변경' }"
          @csv="say({ text: 'CSV' })"
        />
      </div>
      <div class="relative overflow-hidden rounded-[10px] border border-line-2 bg-page p-4">
        <PageHead
          title="관리"
          desc="준비 중인 주 버튼: 같은 폭, 점선, '준비 중'은 말풍선에."
          :add="{ label: '지금 백업', icon: 'download', soon: true }"
        />
      </div>
      <div class="flex flex-col flex-wrap items-center items-stretch! gap-2! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3"
          >작은 탭 (sub): 페이지 탭 아래, 보는 것을 바꿀 때</span
        >
        <Tabs
          v-model="uSub"
          :items="U_SUB"
          label="구독 보기"
          sub
        />
      </div>
      <div class="flex flex-wrap flex-wrap! items-center items-start! gap-2.5 gap-5!">
        <section
          data-scard
          class="scard group/scard flex min-w-0 [flex:1_1_320px] flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <CapList
            :rows="U_AUTO"
            :max="4"
            title="이번 달 자동이체 (몇 줄만: 4)"
            more-to="/flow"
            more-label="흐름에서 보기"
          >
            <template #default="{ row }"
              ><LedgerRow
                :lead="row[0]"
                :name="row[1]"
                :sub="row[2]"
                :amount="won(row[3])"
                tone="out"
            /></template>
          </CapList>
        </section>
        <section
          data-scard
          class="scard group/scard flex min-w-0 [flex:1_1_100%] flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <h2 class="m-0 text-15 font-bold">줄 동작 · 말줄임</h2>
          <div class="overflow-x-auto">
            <table class="tbl w-full border-collapse text-14">
              <thead>
                <tr>
                  <th
                    class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    이름
                  </th>
                  <th
                    class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    금액
                  </th>
                  <th
                    class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    <span class="sr-only">동작</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(n, i) in U_LONG"
                  :key="n"
                >
                  <td
                    class="nmc w-full max-w-0 border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    <Ell :text="n" />
                  </td>
                  <td
                    class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    {{ won(i ? 17000 : 3500000) }}
                  </td>
                  <td
                    class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  >
                    <RowActions
                      :slots="3"
                      :primary="i ? { label: '실수령 추가', icon: 'receipt' } : null"
                      :items="[
                        { icon: 'chev-r', label: '보기' },
                        { icon: 'undo', label: '되돌리기' },
                        { icon: 'pencil', label: '고치기' },
                      ]"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="m-0 text-12 text-ink-3">
            줄 동작은 아이콘만 (보기 · 되돌리기 · 관리 · 고치기 · 실제 금액), 이름은 말풍선. 글자 주
            동작 하나는 아이콘과 섞지 않고 제 칸에. 잘린 이름은 …, 잘렸을 때만 말풍선에 전체.
          </p>
        </section>
      </div>
    </div>
  </Card>
</template>
