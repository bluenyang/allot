<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import Icon from '../../components/ui/Icon.vue'
import IconButton from '../../components/ui/IconButton.vue'
import IconTile from '../../components/ui/IconTile.vue'
import { sizes } from './data/kit-icon-sizes'
</script>

<template>
  <Card
    title="크기와 아이콘 버튼"
    desc="아이콘만 있는 버튼 = aria-label + kit 말풍선 (title 쓰지 않음). 누를 수 있다는 단서는 한두 개: 둥근 바탕(올림) + 색."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-end gap-4.5">
        <span
          class="flex max-w-22.5 flex-col items-center gap-1.5 text-center text-11 text-ink-3"
          v-for="x in sizes"
          :key="x.s"
          ><Icon
            name="wallet"
            :size="x.s"
          /><b class="text-ink tabular-nums">{{ x.s }}</b>{{ x.u }}</span
        >
      </div>
      <div
        class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
      >
        <span class="min-w-30 text-12 font-semibold text-ink-3">아이콘 버튼 (.ib)</span>
        <IconButton
          icon="pencil"
          label="고치기"
        /><IconButton
          icon="pencil"
          label="고치기 (주)"
          kind="pri"
        /><IconButton
          icon="trash"
          label="지우기"
          kind="danger"
        />
        <IconButton
          icon="receipt"
          label="실제 금액 넣기"
          sm
        /><IconButton
          icon="x"
          label="닫기"
          sm
        /><IconButton
          icon="eye"
          label="보기 켜짐"
          kind="on"
          pressed="true"
        /><IconButton
          icon="more"
          label="더보기"
          expanded="false"
        />
        <span class="text-12 text-ink-3">올리거나 Tab으로 오면 말풍선 · Esc로 닫힘</span>
      </div>
      <div
        class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
      >
        <span class="min-w-30 text-12 font-semibold text-ink-3">아이콘 칸 (.tile)</span>
        <IconTile
          icon="utensils"
          tone="living"
        /><IconTile
          icon="repeat"
          tone="spend"
        /><IconTile
          icon="piggy"
          tone="saving"
        /><IconTile
          icon="trend"
          tone="invest"
        /><IconTile
          icon="wallet"
          tone="bal"
          size="sm"
        /><IconTile
          icon="sparkles"
          tone="brand"
          size="lg"
        />
        <span class="text-12 text-ink-3"
          >바탕 = 용도의 옅은 색, 아이콘 = 그 글자 색. 36 · 작게 30 · 고르기 44</span
        >
      </div>
    </div>
  </Card>
</template>
