<script setup lang="ts">
import Card from '../../components/ui/Card.vue'
import { radii, space, shadows } from './data/kit-shape'
</script>

<template>
  <Card
    title="모서리 · 간격 · 그림자"
    desc="값은 CSS에서 그대로 모았어요."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="grid grid-cols-[repeat(auto-fill,_minmax(150px,_1fr))] gap-2.5">
        <div
          class="flex items-center gap-2.5 text-12 text-ink-2"
          v-for="r in radii"
          :key="r.r"
        >
          <i
            class="h-10 w-10 flex-none border border-brand bg-brand-soft"
            :style="{ borderRadius: `${r.r}px` }"
          /><span><b class="tabular-nums">{{ r.r }}px</b><br />{{ r.u }}</span>
        </div>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">999px = 둥근 (50%).</p>
      <div class="flex flex-col gap-1.5 rounded-card border border-line bg-card px-3.5 py-3">
        <div
          class="flex items-center gap-2.5 text-12 text-ink-2"
          v-for="x in space"
          :key="x.v"
        >
          <b class="w-7.5 text-right tabular-nums">{{ x.v }}</b
          ><i
            class="block h-3 rounded-[2px] bg-brand"
            :style="{ width: `${x.v}px` }"
          /><span>{{ x.u }}</span>
        </div>
      </div>
      <div class="grid grid-cols-[repeat(3,_minmax(0,_1fr))] gap-4 px-1 pt-1.5 pb-2.5">
        <div
          class="flex flex-col gap-1 rounded-[10px] bg-card p-3.5 text-12 text-ink-2"
          v-for="x in shadows"
          :key="x.n"
          :style="{ boxShadow: x.v }"
        >
          <b class="text-ink">{{ x.n }}</b
          ><span class="font-['IBM_Plex_Mono',_monospace] text-11! text-12 text-ink-2">{{
            x.v
          }}</span
          ><span>{{ x.u }}</span>
        </div>
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        창 뒤 가림 = rgba(16,24,20,.45). 다크에서는 그림자를 2.2배 진하게 (dark/table.md).
      </p>
    </div>
  </Card>
</template>
