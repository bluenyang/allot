<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import Icon from '../../components/ui/Icon.vue'
import { SEM, dark } from './data/kit-color-meaning'
</script>

<template>
  <Card
    title="뜻 색 (막대 · 글자 · 옅은 바탕)"
    desc="같은 뜻은 어디서나 같은 색. 막대·띠·점 = 진한 색, 글자·아이콘 = 글자 색, 칸 바탕 = 옅은 색. 지출 = 빠짐과 같은 색."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        class="grid grid-cols-[140px_196px_196px_minmax(0,_1fr)] items-center gap-3 border-b border-b-pale px-0 pt-0 pb-1.5 text-11 font-semibold text-ink-3 last:[border-bottom:0]"
      >
        <span>뜻</span><span>라이트: 막대 · 글자 · 옅은</span><span>다크: 막대 · 글자 · 옅은</span
        ><span>보기 (라이트 · 다크)</span>
      </div>
      <div
        v-for="x in SEM"
        :key="x.k"
        class="grid grid-cols-[140px_196px_196px_minmax(0,_1fr)] items-center gap-3 border-b border-b-pale px-0 py-2.5 last:[border-bottom:0]"
      >
        <span class="flex min-w-0 flex-col gap-0.5"
          ><b>{{ x.k }}</b><small class="text-12 text-ink-3">{{ x.u }}</small
          ><small class="font-['IBM_Plex_Mono',_monospace] text-11! text-12 text-ink-2">{{
            x.v
          }}</small></span
        >
        <span class="flex items-end gap-1.5"
          ><span
            class="flex flex-col items-center gap-0.5 text-10 text-ink-3"
            v-for="c in [x.bar, x.ink, x.pale]"
            :key="c"
            ><span
              class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
              :style="{ background: c }"
            /><span class="font-['IBM_Plex_Mono',_monospace] text-10! text-12 text-ink-2">{{
              c
            }}</span></span
          ></span
        >
        <span class="flex items-end gap-1.5"
          ><span
            class="flex flex-col items-center gap-0.5 text-10 text-ink-3"
            v-for="c in [x.db, x.di, x.dp]"
            :key="c"
            ><span
              class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
              :style="{ background: `#${c}` }"
            /><span class="font-['IBM_Plex_Mono',_monospace] text-10! text-12 text-ink-2"
              >#{{ c }}</span
            ></span
          ></span
        >
        <span class="flex flex-wrap items-center gap-2"
          ><span
            class="inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
            :style="{ background: x.pale, color: x.ink }"
            ><Icon
              class="h-3.25 w-3.25"
              :name="x.ic"
            />{{ x.k }}</span
          ><i
            :style="{
              display: 'inline-block',
              width: '44px',
              height: '10px',
              borderRadius: '3px',
              background: x.bar,
            }" />
          <span
            class="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1.5"
            :style="{ background: `#${dark.card}` }"
            ><span
              class="inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
              :style="{ background: `#${x.dp}`, color: `#${x.di}` }"
              ><Icon
                class="h-3.25 w-3.25"
                :name="x.ic"
              />{{ x.k }}</span
            ><i
              :style="{
                display: 'inline-block',
                width: '44px',
                height: '10px',
                borderRadius: '3px',
                background: `#${x.db}`,
              }" /></span
        ></span>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        용도 색의 단계 (생활·저축·투자 목록의 여러 칸)는 dark/table.md의 "series step" 줄에 있어요.
        위 9벌만 뜻으로 써요.
      </p>
    </div>
  </Card>
</template>
