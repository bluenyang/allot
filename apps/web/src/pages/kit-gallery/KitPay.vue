<script setup lang="ts">
import { ref, computed } from 'vue'

import Dropdown from '../../components/ui/Dropdown.vue'
import InfoPanel from '../../components/ui/InfoPanel.vue'
import KvTiles from '../../components/ui/KvTiles.vue'
import ListBox from '../../components/ui/ListBox.vue'
import ListRow from '../../components/ui/ListRow.vue'
import { markOf } from '../../components/ui/mark'
import Mark from '../../components/ui/Mark.vue'
import { won } from '../../components/ui/num'
import PanelRow from '../../components/ui/PanelRow.vue'
import PanelSection from '../../components/ui/PanelSection.vue'
import Seg from '../../components/ui/Seg.vue'
import SmallLink from '../../components/ui/SmallLink.vue'
import Tabs from '../../components/ui/Tabs.vue'
import { mark as markColour } from '../../components/ui/tone'
import { TABS, SEG_F, DD_PAY, ROWS } from './data/shared'
import { tab, segF, ddPay, ad, say, acts } from './state'

const selRow = ref<string>('coat')
const rowMark = (r: (typeof ROWS)[number]) =>
  markOf(r.est, acts.value[r.key], {
    name: r.name,
    off: 'off' in r && r.off,
    offTip: '환불 받아 계산에 넣지 않아요',
  })
const sel = computed(() => ROWS.find((r) => r.key === selRow.value)!)
const selMark = computed(() => rowMark(sel.value))
const BOX = computed(() => [
  {
    name: '통신비',
    sub: '11/20 · 생활비 통장',
    dot: markColour('spend'),
    amount: won(33000),
    mark: markOf(33000, null, { name: '통신비' }),
  },
  {
    name: '인터넷',
    sub: '11/22 · 생활비 통장',
    dot: markColour('spend'),
    amount: won(12000),
    mark: markOf(12000, { amt: 12100, date: '2026-11-22', src: 'receipt' }, { name: '인터넷' }),
    off: true,
  },
  { name: '주택청약', sub: '27일 · 이체', dot: markColour('saving'), amount: won(100000) },
])
</script>

<template>
  <div
    class="flex flex-wrap items-start gap-4! gap-5 max-[760px]:flex-col max-[760px]:items-stretch"
  >
    <div
      class="flex min-w-0 [flex:1_1_100%]! [flex:1_1_640px] flex-col gap-3 max-[760px]:[flex:1_1_100%]"
    >
      <Tabs
        v-model="tab"
        :items="TABS"
        label="지출 종류"
      />
      <ListBox label="일반 지출">
        <template #tool
          ><Seg
            class="max-w-full! overflow-x-auto!"
            v-model="segF"
            :items="SEG_F"
            label="상태로 거르기"
          /><Dropdown
            v-model="ddPay"
            :options="DD_PAY"
            title="결제 수단"
          /><span class="ml-auto text-12 text-ink-3">4건 · 결제일 순</span></template
        >
        <ListRow
          v-for="r in ROWS"
          :key="r.key"
          :icon="r.ic"
          tone="spend"
          :name="r.name"
          :sub="r.sub"
          :side="[r.s1, r.s2]"
          :mark="rowMark(r)"
          :amount="rowMark(r).main"
          :unit="r.unit"
          :on="selRow === r.key"
          :off="'off' in r && r.off"
          receipt
          :receipt-off="'off' in r && r.off"
          :edit-label="`${r.name} 고치기`"
          @pick="selRow = r.key"
          @receipt="ad = r.key"
          @edit="say({ text: `${r.name} 고치기 창을 여는 자리예요` })"
        />
        <template #note
          >줄: 아이콘 칸 · 이름 (작게, 흐리게) + 둘째 줄 · 옆 정보 · 예상/확인됨 · 금액 (크게) +
          차이 줄 · 영수증 · 연필. 영수증 버튼으로 실제 금액을 넣어 보세요.</template
        >
      </ListBox>
    </div>
    <InfoPanel
      :title="sel.name"
      label="정보 상자 예"
      class="[flex:0_1_400px]!"
    >
      <PanelSection title="고른 줄">
        <div
          data-testid="sh"
          class="sh flex items-baseline justify-between gap-2.5"
        >
          <span class="text-12 text-ink-3">{{ sel.sub }}</span
          ><Mark
            :mark="selMark"
            focusable
          />
        </div>
        <b class="text-24 font-extrabold tracking-[-0.02em] tabular-nums">{{ selMark.main }}</b>
        <small
          v-if="selMark.hasD"
          class="block max-w-full overflow-hidden text-11 font-semibold text-ellipsis whitespace-nowrap text-ink-3 tabular-nums"
          >{{ selMark.estL }} → <b class="font-bold text-label">{{ selMark.actL }}</b> <span
            :class="selMark.dfg"
            >{{ selMark.d }}</span
          ></small
        >
        <small class="text-12 text-ink-3">{{ sel.s1 }}</small
        ><small class="text-12 text-ink-3">{{ sel.s2 }}</small>
      </PanelSection>
      <PanelSection title="이번 주 결제"
        ><template #right><small class="text-12 text-ink-3">3건</small></template>
        <div>
          <PanelRow
            v-for="r in BOX"
            :key="r.name"
            :name="r.name"
            :sub="r.sub"
            :dot="r.dot"
            :amount="r.amount"
            :mark="r.mark"
            :receipt-off="'off' in r && r.off"
          />
        </div>
      </PanelSection>
      <PanelSection title="요약"
        ><KvTiles
          :items="[
            { k: '이 달 결제', v: won(258250), x: '2건' },
            { k: '다음 결제', v: '11/20', x: '통신비' },
          ]"
      /></PanelSection>
      <template #foot
        ><span class="flex-1 text-12 text-ink-3">보여 주기만 · 입력은 창에서</span
        ><SmallLink to="/spend">지출</SmallLink></template
      >
    </InfoPanel>
    <p class="m-0 [flex:1_1_300px] self-center text-12 leading-[1.5] text-ink-3">
      정보 상자 (.fpanel, 360px): 화면 오른쪽, 고른 줄의 자세한 것을 보여 주기만 해요. 폼은 없고,
      고치기는 줄의 연필 → 큰 창. 여기서는 목록 아래에 놓았어요 (실제 화면은 목록 오른쪽).
    </p>
  </div>
</template>
