<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import { TOK } from './data/kit-color-base'
</script>

<template>
  <Card
    title="바탕 · 선 · 글자 · 브랜드"
    desc="라이트 값 옆에 다크 값 (dark/dark.py 표 그대로). 다크는 색만 바뀌고 모양은 같아요."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <table class="ttab w-full border-collapse text-13">
        <thead>
          <tr>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              이름
            </th>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              라이트
            </th>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              다크
            </th>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              kit 변수
            </th>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              쓰임
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="x in TOK"
            :key="x.k"
          >
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle font-semibold [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ x.n }}
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              <span class="inline-flex items-center gap-2"
                ><span
                  class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
                  :style="{ background: x.l }"
                /><span class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2">{{
                  x.l
                }}</span></span
              >
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              <span class="inline-flex items-center gap-2"
                ><span
                  class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
                  :style="{ background: `#${x.d}` }"
                /><span class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2"
                  >#{{ x.d }}</span
                ></span
              >
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2 [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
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
    </div>
  </Card>
</template>
