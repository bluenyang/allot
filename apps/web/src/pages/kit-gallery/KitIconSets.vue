<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import Icon from '../../components/ui/Icon.vue'
import { icoItem, icoUi, icoMore, icoMenu } from './data/kit-icon-sets'
</script>

<template>
  <Card
    title="항목 아이콘 39개 (아이콘 고르기)"
    desc="Lucide 모양 (ISC), 24 격자, 선 2. 고르기 창의 순서 그대로. 이름·용도로 기본값 (_icoFor)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
        <div
          v-for="x in icoItem"
          :key="x.n"
          class="flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
          role="img"
          :aria-label="`${x.n} ${x.l}`"
        >
          <Icon
            class="h-5.5 w-5.5 text-ink"
            :name="x.n"
          /><code
            class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
            >{{ x.n }}</code
          ><small class="text-11 text-ink-3">{{ x.l }}</small>
        </div>
      </div>
    </div>
  </Card>
  <Card
    title="화면 아이콘"
    desc="버튼·표시·도구. 오른쪽 9개 이후는 W4-C에서 더한 것 (kit 2)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
        <div
          v-for="x in icoUi"
          :key="x.n"
          class="flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
          role="img"
          :aria-label="x.n"
        >
          <Icon
            class="h-5.5 w-5.5 text-ink"
            :name="x.n"
          /><code
            class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
            >{{ x.n }}</code
          ><small class="text-11 text-ink-3" />
        </div>
      </div>
      <p class="m-0 mt-1! text-12 leading-[1.5] text-ink-3">kit 2에 더한 아이콘</p>
      <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
        <div
          v-for="x in icoMore"
          :key="x.n"
          class="flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
          role="img"
          :aria-label="x.n"
        >
          <Icon
            class="h-5.5 w-5.5 text-ink"
            :name="x.n"
          /><code
            class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
            >{{ x.n }}</code
          ><small class="text-11 text-ink-3" />
        </div>
      </div>
    </div>
  </Card>
  <Card
    title="메뉴 아이콘 (선 1.75)"
    desc="사이드바 · 휴대폰 아래 막대 · 더보기. ic('m-home', cls='ic m')."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
        <div
          v-for="x in icoMenu"
          :key="x.n"
          class="flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
          role="img"
          :aria-label="`${x.n} ${x.l}`"
        >
          <Icon
            class="h-5.5 w-5.5 text-ink"
            :name="x.n"
          /><code
            class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
            >{{ x.n }}</code
          ><small class="text-11 text-ink-3">{{ x.l }}</small>
        </div>
      </div>
    </div>
  </Card>
</template>
