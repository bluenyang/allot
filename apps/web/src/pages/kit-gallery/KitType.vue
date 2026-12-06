<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import Kbd from '../../components/ui/Kbd.vue'
import { TYP, numfmt } from './data/kit-type'
</script>

<template>
  <Card
    title="글꼴"
    desc="Pretendard (가변 45–920) → Noto Sans KR → Apple SD Gothic Neo → Malgun Gothic → system-ui. 숫자·코드는 IBM Plex Mono."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <code
        class="block min-w-0 flex-1 rounded-[9px] border border-line bg-hover px-3 py-2.25 font-['IBM_Plex_Mono',_monospace] text-12.5 break-all whitespace-pre-wrap text-ink"
        >font-family: 'Pretendard', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic',
        system-ui, sans-serif; font-size: 14px; line-height: 1.5; letter-spacing: -0.005em;</code
      >
      <div class="flex flex-wrap gap-x-4.5 gap-y-1.5 text-18">
        <span class="font-normal">가나다 Allot 0123 · 400</span
        ><span class="font-medium">가나다 · 500</span><span class="font-semibold">가나다 · 600</span
        ><span class="font-bold">가나다 · 700</span
        ><span class="font-extrabold">₩3,200,000 · 800</span>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="font-['IBM_Plex_Mono',_monospace] text-14"
          >IBM Plex Mono 0123456789 #14705A</span
        ><span class="inline-flex gap-0.75"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        Pretendard는 앱에 woff2로 들어 있어요 (src/fonts.ts). IBM Plex Mono도 앱에 들어 있어요.
      </p>
    </div>
  </Card>
  <Card
    title="크기 (실제로 쓰는 것)"
    desc="이름은 작고 흐리게, 금액은 크고 진하게: 카드의 위계는 이 표 그대로."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        v-for="x in TYP"
        :key="x.n"
        class="grid grid-cols-[minmax(0,_1.2fr)_190px_minmax(0,_1fr)] items-baseline gap-3.5 border-b border-b-pale px-0 py-2.5 last:[border-bottom:0]"
      >
        <span
          :class="[
            x.cls,
            x.fg === '#16201B'
              ? 'text-ink'
              : x.fg === '#47534D'
                ? 'text-ink-2'
                : x.fg === '#2F3A35'
                  ? 'text-label'
                  : 'text-ink-3',
          ]"
          :style="{
            fontSize: `${x.fs}px`,
            fontWeight: x.fw,
            letterSpacing: x.ls,
            minWidth: 0,
          }"
          >{{ x.sample }}</span
        >
        <span class="flex flex-col"
          ><b class="text-13">{{ x.n }}</b
          ><span class="font-['IBM_Plex_Mono',_monospace] text-11! text-12 text-ink-2">{{
            x.spec
          }}</span></span
        ><span class="text-12 text-ink-3">{{ x.use }}</span>
      </div>
    </div>
  </Card>
  <Card
    title="숫자 쓰기"
    desc="금액은 언제나 원 단위 그대로 넣고, 보일 때만 줄여요."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <table class="ttab w-full border-collapse text-13">
        <tbody>
          <tr
            v-for="x in numfmt"
            :key="x.k"
          >
            <td
              class="w-22.5 border-b border-b-pale px-2.5 py-2 align-middle font-semibold [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ x.k }}
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle text-15 font-bold whitespace-nowrap tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ x.v }}
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle text-12 text-ink-3 [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ x.u }}
            </td>
          </tr>
        </tbody>
      </table>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">tabular-nums</span
        ><span
          class="inline-flex flex-col items-end text-18 leading-[1.3] font-extrabold tabular-nums"
          ><span>₩1,111,111</span><span>₩8,888,888</span><span>−₩278,250</span></span
        ><span class="text-12 text-ink-3"
          >줄마다 자리 폭이 같아 금액이 바뀌어도 옆 칸이 움직이지 않아요</span
        >
      </div>
    </div>
  </Card>
</template>
