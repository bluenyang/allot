<script setup lang="ts">
import { ref } from 'vue'

import BottomNav from '../../components/shell/BottomNav.vue'
import MoreSheet from '../../components/shell/MoreSheet.vue'
import PhoneHead from '../../components/shell/PhoneHead.vue'
import Sidebar from '../../components/shell/Sidebar.vue'
import TopBar from '../../components/shell/TopBar.vue'
import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import Kpi from '../../components/ui/Kpi.vue'
import KpiRow from '../../components/ui/KpiRow.vue'
import { USER } from './data/kit-frames'
import { KPIS4 } from './data/shared'
import { gTheme } from './state'

// shell
const sbW = ref(272)
const sbFold = ref(false)
const sbFold2 = ref(true)
const more = ref(false)
</script>

<template>
  <Card
    title="사이드바 (펼침 · 접힘)"
    desc="펼침 272px (끌어서 200–360, 두 번 누르면 272), 접힘 64px (아이콘 + 말풍선). 로고 줄은 헤더와 같은 56px. 맨 아래 워크스페이스 전환기는 준비 중 (누를 수 없음)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center items-stretch! gap-2.5 gap-4!">
        <div
          class="flex h-225 min-w-0 [flex:1_1_420px] overflow-hidden rounded-[10px] border border-line-2 bg-page"
        >
          <Sidebar
            v-model:theme="gTheme"
            page="flow"
            :pending="5"
            :folded="sbFold"
            :width="sbW"
            frame
            @fold="sbFold = !sbFold"
            @width="(w) => (sbW = w)"
          />
          <div
            class="flex min-w-0 flex-1 items-center justify-center p-4 text-center text-12 text-ink-3"
          >
            펼친 사이드바: 무리 이름 (개요 · 예산 · 관리), 고른 메뉴 = 옅은 초록, 대기 중인 변경
            개수는 경고 색. 검색·알림·계정은 헤더에
          </div>
        </div>
        <div
          class="flex h-225 min-w-0 [flex:0_1_300px] overflow-hidden rounded-[10px] border border-line-2 bg-page"
        >
          <Sidebar
            v-model:theme="gTheme"
            page="flow"
            :pending="5"
            :folded="sbFold2"
            :width="272"
            frame
            @fold="sbFold2 = !sbFold2"
          />
          <div
            class="flex min-w-0 flex-1 items-center justify-center p-4 text-center text-12 text-ink-3"
          >
            접힌 사이드바: 아이콘만, 이름은 말풍선 (올림·Tab)
          </div>
        </div>
      </div>
    </div>
  </Card>
  <Card
    title="고정 헤더 (데스크톱)"
    desc="내용 칸 위, 내려도 맨 위. 왼쪽 검색 (Ctrl+K), 오른쪽 알림 · 계정 메뉴 · 로그아웃. 계정 메뉴: 이름 · 이메일 · 역할, 로그인·보안, 관리 (관리자만)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="overflow-hidden rounded-[10px] border border-line-2 bg-page">
        <TopBar
          :user="USER"
          frame
        />
      </div>
      <div class="h-72 rounded-[10px] border border-line-2 bg-page">
        <TopBar
          :user="USER"
          menu-shown
          frame
        />
      </div>
    </div>
  </Card>
  <Card
    title="휴대폰: 머리 · 아래 막대 · 더보기"
    desc="아래 막대 5칸 (현황 · 흐름 · 일정 · 대기 · 더보기). 화면마다 제 칸에 불, 더보기 시트 안의 화면 (수입 · 생활 · 지출 · 저축 · 투자 · 변경 내역 · 설정 …)이면 더보기에. 더보기는 아래 시트 (예산 · 관리 · 계정)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center items-start! gap-2.5 gap-5!">
        <div
          data-phone
          class="group/phone relative flex h-160 h-170! w-97.5 max-w-full [transform:translateZ(0)] flex-col flex-nowrap [align-content:stretch] items-stretch overflow-hidden rounded-[16px] border border-line-2 bg-page"
        >
          <PhoneHead
            v-model:theme="gTheme"
            title="자금 흐름"
            ><Button
              sm
              kind="pri"
              icon="plus"
              >보내기</Button
            ></PhoneHead
          >
          <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            <KpiRow :n="4"
              ><Kpi
                v-for="k in KPIS4"
                :key="k.label"
                :icon="k.icon"
                :tone="k.tone"
                :label="k.label"
                :value="k.value"
                :lines="k.lines"
                :link="'link' in k ? k.link : undefined"
            /></KpiRow>
            <p class="m-0 text-12 text-ink-3">
              4칸 KPI는 휴대폰에서 한 줄씩. 더보기를 눌러 보세요.
            </p>
          </div>
          <BottomNav
            page="flow"
            :pending="5"
            :more-open="more"
            frame
            @more="more = true"
          />
          <MoreSheet
            v-if="more"
            admin
            @close="more = false"
            @logout="() => {}"
          />
        </div>
        <p class="m-0 min-w-50 flex-1 text-12 leading-[1.5] text-ink-3">
          휴대폰 머리 (.mbar): 화면 이름 + 검색 · 알림 · 테마. 사이드바·고정 헤더는 휴대폰에서 숨김.
        </p>
      </div>
    </div>
  </Card>
</template>
