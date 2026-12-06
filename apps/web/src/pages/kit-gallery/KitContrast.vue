<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import { contrast } from './data/kit-contrast'
</script>

<template>
  <Card
    title="대비 (WCAG 2)"
    desc="글자 4.5:1, 막대·표시 3:1. 다크 값은 dark/dark.py 규칙 그대로 (주 버튼 글자는 다크에서 거의 검정 0C0D0E)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <table class="ttab w-full border-collapse text-13">
        <thead>
          <tr>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              짝
            </th>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              라이트
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
            >
              비
            </th>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              다크
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
            >
              비
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
            >
              필요
            </th>
            <th
              class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
              scope="col"
            >
              결과
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="c in contrast"
            :key="c.n"
          >
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ c.n }}
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              <span
                class="inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
                :style="{
                  background: c.bgl,
                  color: c.fgl,
                  boxShadow: 'inset 0 0 0 1px rgba(16,24,20,.12)',
                }"
                >가나 ₩12</span
              >
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 text-right align-middle tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ c.l }}
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              <span
                class="inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
                :style="{ background: `#${c.bgd}`, color: `#${c.fgd}` }"
                >가나 ₩12</span
              >
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 text-right align-middle tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ c.d }}
            </td>
            <td
              class="border-b border-b-pale px-2.5 py-2 text-right align-middle tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
            >
              {{ c.need }}
            </td>
            <td
              :class="c.res === '통과' ? 'text-income-ink' : 'text-warn-ink'"
              class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
              :style="{ fontWeight: 700 }"
            >
              {{ c.res }}
            </td>
          </tr>
        </tbody>
      </table>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        꺼진 줄 (#8A948F)은 라이트에서 4.5 미달이에요. 취소·해지한 줄에만 쓰고, 그 줄은 표시
        (취소)와 말풍선이 같이 알려 줘요.
      </p>
    </div>
  </Card>
</template>
