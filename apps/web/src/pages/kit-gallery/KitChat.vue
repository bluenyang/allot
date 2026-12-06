<script setup lang="ts">
import { ref } from 'vue'

import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import ChangeTable from '../../components/ui/ChangeTable.vue'
import ChatAnswer from '../../components/ui/ChatAnswer.vue'
import ChatComposer from '../../components/ui/ChatComposer.vue'
import ChatMessages from '../../components/ui/ChatMessages.vue'
import ChatMine from '../../components/ui/ChatMine.vue'
import ChatSources from '../../components/ui/ChatSources.vue'
import DiffLine from '../../components/ui/DiffLine.vue'
import { won, sgn } from '../../components/ui/num'
import ProposalCard from '../../components/ui/ProposalCard.vue'
import SearchField from '../../components/ui/SearchField.vue'

// worker E: the design's proposal card, its picked state and the history search
const gPicked = ref('p1')
const gFind = ref('')

const ask = ref('')
</script>

<template>
  <Card
    title="AI 대화 부품"
    desc="내 말 (브랜드 말풍선), 답 (아이콘 + 글), 본 데이터, 변경 제안 카드, 쓰는 중 점, 입력."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <section
        data-card
        class="group/card flex min-w-0 [flex:1_1_520px] flex-none! flex-col rounded-card border border-line bg-card"
        aria-label="대화 예"
      >
        <ChatMessages>
          <ChatMine>이번 달 구독에서 줄일 만한 게 있어?</ChatMine>
          <ChatAnswer
            >휴대폰 요금을 알뜰 요금제로 바꾸면 한 달에 {{ won(21000) }} 줄어요. 바꾸는 날을 정해서
            제안으로 보낼까요?
            <template #extra>
              <ProposalCard
                icon="phone"
                tone="spend"
                title="휴대폰 요금 알뜰 요금제 전환"
                sub="구독 수정 1건 · 2026-12-14부터"
                state="보내기 전"
                label="변경 제안"
              >
                <template #foot
                  ><span class="[flex:1_1_220px] text-12 text-ink-3"
                    >보내도 바로 바뀌지 않아요. 대기 중인 변경에서 확인하면 적용돼요.</span
                  ><Button
                    sm
                    kind="pri"
                    icon="paper-plane"
                    >대기 중인 변경으로 보내기</Button
                  ></template
                >
              </ProposalCard>
              <ChatSources
                label="본 데이터"
                :items="[
                  { label: '구독 8건', to: '/spend/subs' },
                  { label: '11월 분배', to: '/flow' },
                ]"
              />
            </template>
          </ChatAnswer>
          <ChatAnswer
            typing
            typing-label="답을 쓰는 중"
          />
        </ChatMessages>
        <ChatComposer
          v-model="ask"
          label="어시스턴트에게 묻기"
          placeholder="예: 이번 달 구독에서 줄일 만한 게 있어?"
          hint="Enter로 보내기 · Shift+Enter 줄바꿈"
          attach-label="파일 첨부 (명세서·영수증)"
          send-label="보내기"
        />
      </section>
    </div>
  </Card>
  <!-- worker E: 대기 중인 변경 · 변경 내역 (spec 022 R-4) -->
  <Card
    title="변경 카드 · 바뀐 값 · 찾기"
    desc="대기 중인 변경의 카드: 출처 칩 + 영역 · 때, 제목, 바뀐 값 (이전 줄 긋기 → 이후 굵게), 언제부터와 여유에 미치는 영향. 고른 카드는 2px 브랜드 테두리, 처리한 카드는 흐리게. 바뀐 항목 표와 찾기 칸 (변경 내역)."
  >
    <div class="flex flex! max-w-160 min-w-0 flex-col flex-col! gap-3! gap-3.5 px-4.5 py-4">
      <ProposalCard
        :chip="{ label: '홈서버 스크립트', icon: 'key' }"
        meta="API 키 · 지출 · 2026. 12. 20 21:14"
        state="확인 대기"
        state-tone="brand"
        title="음악 구독 요금 바꾸기"
        :diff="{ from: won(8690), to: won(10900) }"
        apply="확인하면 바로 적용"
        :effect="{ text: `2026. 12 여유 ${sgn(-2210)}`, color: 'text-warn-ink' }"
        pickable
        :picked="gPicked === 'p1'"
        @pick="gPicked = 'p1'"
      >
        <template #foot
          ><span
            data-pfn
            class="group/pfn group-data-pc2-f/pc2-f:flex group-data-pc2-f/pc2-f:[flex:1_1_220px] group-data-pc2-f/pc2-f:flex-col group-data-pc2-f/pc2-f:gap-0.5 group-data-pc2-f/pc2-f:text-12 group-data-pc2-f/pc2-f:text-ink-3"
            >2026. 12. 21 21:14까지 확인할 수 있어요</span
          ><Button sm>버리기</Button
          ><Button
            sm
            kind="pri"
            icon="check"
            >확인</Button
          ></template
        >
      </ProposalCard>
      <ProposalCard
        :chip="{ label: '목표', icon: 'target', tone: 'none' }"
        meta="비상금 통장"
        state="적용됨"
        state-tone="in"
        title="목표 도달 · 비상금 통장"
        :diff="{ from: won(300000), to: won(0) }"
        :effect="{ text: `2027. 01 여유 ${sgn(300000)}`, color: 'text-rest-ink' }"
        dim
        pickable
        :picked="gPicked === 'p2'"
        @pick="gPicked = 'p2'"
      >
        <template #foot
          ><span
            data-pfn
            class="group/pfn group-data-pc2-f/pc2-f:flex group-data-pc2-f/pc2-f:[flex:1_1_220px] group-data-pc2-f/pc2-f:flex-col group-data-pc2-f/pc2-f:gap-0.5 group-data-pc2-f/pc2-f:text-12 group-data-pc2-f/pc2-f:text-ink-3"
            >2026. 12. 20 적용</span
          ><Button
            sm
            icon="undo"
            >되돌리기</Button
          ></template
        >
      </ProposalCard>
      <DiffLine
        box
        :from="won(1400000)"
        to="₩1,200,000"
      />
      <ChangeTable
        :head="['항목', '이전', '이후']"
        :rows="[
          { k: 'amount', label: '금액', b: won(8690), a: won(10900) },
          { k: 'verified', label: '영수증 확인', b: '확인됨', a: '미확인', sig: true },
        ]"
        label="구독 수정"
      />
      <SearchField
        v-model="gFind"
        label="변경 내역 찾기"
        placeholder="이름이나 금액으로 찾기"
      />
    </div>
  </Card>
</template>
