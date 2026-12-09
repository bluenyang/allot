<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

// The kit gallery (/_kit, signed-in users only, not in the menu): every kit part in every state, in the order and groups
// of the NextSystem board (canvas v148), with the board's demo values, so it can be put next to the board's screenshots.
// The page layout is the board's own (utilities on the elements). The demo month is the board's (2026-11, today 2026-11-18).
// One component per gallery section part lives in kit-gallery/, its data in kit-gallery/data/, the shared demo state in kit-gallery/state.ts.
import Button from '../components/ui/Button.vue'
import Icon from '../components/ui/Icon.vue'
import Pill from '../components/ui/Pill.vue'
import { RULES, SECS, type Sec } from './kit-gallery/data/frame'
import KitBoxes from './kit-gallery/KitBoxes.vue'
import KitButtons from './kit-gallery/KitButtons.vue'
import KitChartsBars from './kit-gallery/KitChartsBars.vue'
import KitChartsBasic from './kit-gallery/KitChartsBasic.vue'
import KitChartsFlow from './kit-gallery/KitChartsFlow.vue'
import KitChartsMore from './kit-gallery/KitChartsMore.vue'
import KitChat from './kit-gallery/KitChat.vue'
import KitChoices from './kit-gallery/KitChoices.vue'
import KitColorBase from './kit-gallery/KitColorBase.vue'
import KitColorMeaning from './kit-gallery/KitColorMeaning.vue'
import KitContrast from './kit-gallery/KitContrast.vue'
import KitDates from './kit-gallery/KitDates.vue'
import KitDialogDesk from './kit-gallery/KitDialogDesk.vue'
import KitDropdowns from './kit-gallery/KitDropdowns.vue'
import KitFrames from './kit-gallery/KitFrames.vue'
import KitGoals from './kit-gallery/KitGoals.vue'
import KitIconSets from './kit-gallery/KitIconSets.vue'
import KitIconSizes from './kit-gallery/KitIconSizes.vue'
import KitInputs from './kit-gallery/KitInputs.vue'
import KitLogin from './kit-gallery/KitLogin.vue'
import KitMarks from './kit-gallery/KitMarks.vue'
import KitOverlayActual from './kit-gallery/KitOverlayActual.vue'
import KitOverlayDialog from './kit-gallery/KitOverlayDialog.vue'
import KitPay from './kit-gallery/KitPay.vue'
import KitPickersMore from './kit-gallery/KitPickersMore.vue'
import KitSameRole from './kit-gallery/KitSameRole.vue'
import KitShape from './kit-gallery/KitShape.vue'
import KitSheet from './kit-gallery/KitSheet.vue'
import KitType from './kit-gallery/KitType.vue'

const route = useRoute()
const router = useRouter()
const sec = ref<Sec>(SECS.find((s) => s[0] === route.query.sec)?.[0] ?? 'color')
watch(sec, (s) => {
  void router.replace({ query: { ...route.query, sec: s } })
})
</script>

<template>
  <div
    data-dsys
    class="group/dsys relative flex min-h-[100vh] flex-wrap bg-page text-ink"
  >
    <header
      class="flex! [flex:1_1_100%] flex-wrap items-center gap-3 border-b border-b-line bg-card p-[12px_max(32px,_calc((100%_-_1240px)_/_2_+_32px))] max-[760px]:hidden!"
    >
      <span
        aria-hidden="true"
        class="grid h-7.5 w-7.5 place-items-center rounded-[4px] bg-brand text-15 font-bold text-on-brand"
        >A</span
      >
      <nav
        aria-label="현재 위치"
        class="flex items-center gap-2 text-13 text-ink-3"
      >
        <span>Allot 0.1.10</span><span aria-hidden="true">/</span
        ><b class="text-ink">디자인 시스템</b>
      </nav>
      <div class="grow" />
      <span class="text-12 text-ink-3"
        >같은 내용:
        <code class="font-['IBM_Plex_Mono',_monospace] text-12"
          >NextSystem (canvas v148)</code
        ></span
      >
      <Button
        sm
        icon="m-home"
        to="/"
        >현황</Button
      >
      <Button
        sm
        icon="m-flow"
        to="/flow"
        >자금 흐름</Button
      >
    </header>
    <main
      class="mx-auto my-0 flex w-full max-w-310 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    >
      <div class="flex flex-wrap items-center justify-between gap-3.5 max-[760px]:gap-2.5">
        <h1
          class="m-0 text-26 leading-[1.25] font-bold tracking-[-0.02em] max-[760px]:hidden max-[760px]:text-20!"
        >
          디자인 시스템
        </h1>
        <Pill
          tone="brand"
          icon="check"
          >16개 화면이 쓰는 값</Pill
        >
        <p class="m-0 text-13 text-ink-3">
          데스크톱 · 휴대폰 · 다크 16개 화면이 실제로 쓰는 색, 글자, 아이콘, 부품이에요. 새 생각이
          아니라 정해진 값이에요. 앱은 이 값과 모양을 그대로 따라요.
        </p>
      </div>
      <section
        data-card
        class="group/card rounded-card border border-line bg-card"
        aria-labelledby="rules-t"
      >
        <div
          class="flex items-center justify-between gap-3 border-b border-b-line px-3.5 px-4.5! py-2.5 py-3!"
        >
          <h2
            class="m-0 text-15 font-bold"
            id="rules-t"
          >
            지킬 것 9가지
          </h2>
          <span class="text-12 text-ink-3">사용자 규칙 · 모든 화면</span>
        </div>
        <ul
          class="m-0 grid list-none grid-cols-[repeat(3,_minmax(0,_1fr))] gap-x-6 gap-y-1 px-4.5 pt-3 pb-4"
        >
          <li
            class="flex min-w-0 items-start gap-2.5 px-0 py-1.5"
            v-for="r in RULES"
            :key="r.b"
          >
            <Icon
              class="mt-0.25 text-brand"
              name="check"
            /><span
              ><b class="block text-13 font-bold">{{ r.b }}</b
              ><small class="block text-12 leading-[1.45] text-ink-3">{{ r.s }}</small></span
            >
          </li>
        </ul>
      </section>
      <div class="flex items-start gap-5 max-[760px]:flex-col max-[760px]:items-stretch">
        <nav
          class="sticky top-3 flex max-w-60 [flex:1_1_200px] flex-col gap-0.5 self-start rounded-card border border-line bg-card p-2 max-[760px]:static max-[760px]:-mx-4 max-[760px]:my-0 max-[760px]:w-full max-[760px]:max-w-none max-[760px]:[flex:1_1_100%] max-[760px]:[scrollbar-width:none] max-[760px]:flex-row max-[760px]:gap-1.5 max-[760px]:overflow-x-auto max-[760px]:rounded-none max-[760px]:border-0 max-[760px]:bg-transparent max-[760px]:px-4 max-[760px]:pt-0 max-[760px]:pb-0.5 max-[760px]:[&::-webkit-scrollbar]:hidden"
          aria-label="디자인 시스템 구획"
        >
          <button
            class="flex min-h-10 items-center gap-2.5 rounded-[7px] border-0 bg-transparent px-2.5 py-0 text-left text-14 font-semibold whitespace-nowrap text-ink-2 hover:bg-pale hover:text-ink max-[760px]:min-h-9 max-[760px]:flex-none"
            v-for="s in SECS"
            :key="s[0]"
            type="button"
            :class="{
              'on bg-brand-soft! text-brand! shadow-[inset_2px_0_0_var(--brand)] max-[760px]:shadow-[inset_0_-2px_0_var(--brand)]':
                sec === s[0],
            }"
            :aria-current="sec === s[0] ? 'true' : 'false'"
            @click="sec = s[0]"
          >
            <Icon
              class="h-4.25 w-4.25"
              :name="s[2]"
            />{{ s[1] }}
          </button>
          <span
            class="mt-1.5 border-t border-t-pale px-2.5 pt-2 pb-1 text-11 text-ink-3 max-[760px]:hidden"
            >고르면 그 구획만 보여요 · 보드와 같은 순서</span
          >
        </nav>
        <div
          class="flex min-w-0 [flex:1_1_560px] [flex-basis:760px] flex-col gap-4 max-[760px]:w-full max-[760px]:[flex:1_1_100%]"
        >
          <!-- ───────── 색 ───────── -->
          <div
            v-if="sec === 'color'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitColorBase />
            <KitColorMeaning />
            <KitShape />
            <KitContrast />
          </div>

          <!-- ───────── 글자 · 숫자 ───────── -->
          <div
            v-if="sec === 'type'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitType />
          </div>

          <!-- ───────── 아이콘 ───────── -->
          <div
            v-if="sec === 'icons'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitIconSets />
            <KitIconSizes />
          </div>

          <!-- ───────── 버튼 · 입력 ───────── -->
          <div
            v-if="sec === 'controls'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitButtons />
            <KitChoices />
            <KitInputs />
          </div>

          <!-- ───────── 고르기 칸 ───────── -->
          <div
            v-if="sec === 'pickers'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitDropdowns />
            <KitDates />
            <KitPickersMore />
          </div>

          <!-- ───────── KPI · 차트 ───────── -->
          <div
            v-if="sec === 'charts'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitChartsBasic />
            <KitChartsBars />
            <KitChartsFlow />
            <KitChartsMore />
          </div>

          <!-- ───────── 목록 · 상자 ───────── -->
          <div
            v-if="sec === 'lists'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitPay />
            <KitGoals />
            <KitBoxes />
          </div>

          <!-- ───────── 창 · 표시 · 알림 ───────── -->
          <div
            v-if="sec === 'dialogs'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitDialogDesk />
            <KitSheet />
            <KitMarks />
          </div>

          <!-- ───────── 틀 · 화면 부품 ───────── -->
          <div
            v-if="sec === 'shell'"
            class="flex min-w-0 flex-col gap-4"
          >
            <KitSameRole />
            <KitFrames />
            <KitChat />
            <KitLogin />
          </div>
        </div>
      </div>
    </main>

    <KitOverlayDialog />
    <KitOverlayActual />
  </div>
</template>
