<script setup lang="ts">
// 확인 막대 (spec 022 D-3, the design's "이달 빠짐" card): what a month's amounts come to, as one bar of two parts — the
// amounts confirmed (확인됨, filled in the meaning colour) and the ones still at their expected amount (아직 예상, pale
// with a dashed edge, as the kit draws 예상 everywhere). Each part's tooltip on hover or Tab; the legend under it names
// both with their amounts. An empty month draws a pale track.
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import { won } from './num'
import { border, mark, soft, type Tone } from './tone'

const props = defineProps<{
  confirmed: number
  expected: number
  label: string
  confirmedLabel: string
  expectedLabel: string
  tone?: Tone
}>()
const tone = computed<Tone>(() => props.tone ?? 'spend')
const ok = computed(() => Math.max(0, props.confirmed))
const est = computed(() => Math.max(0, props.expected))
const okTip = computed(() => `${props.confirmedLabel} ${won(props.confirmed)}`)
const estTip = computed(() => `${props.expectedLabel} ${won(props.expected)}`)
</script>

<template>
  <div class="flex flex-col gap-2.5">
    <div
      class="flex h-4.5 gap-0.5"
      role="group"
      :aria-label="label"
    >
      <span
        :class="mark(tone)"
        v-if="ok > 0"
        v-tip="okTip"
        class="box-border block h-full min-w-1 outline-none first:rounded-[6px_0_0_6px] last:rounded-[0_6px_6px_0]! only:rounded-[6px]! focus-visible:shadow-[0_0_0_2px_var(--card),_0_0_0_4px_var(--ink)]"
        tabindex="0"
        role="img"
        :aria-label="okTip"
        :style="{ flex: `${ok} 1 0` }"
      />
      <span
        :class="[soft(tone), border(tone)]"
        v-if="est > 0"
        v-tip="estTip"
        class="box-border block h-full min-w-1 border-[1.5px] border-dashed outline-none first:rounded-[6px_0_0_6px] last:rounded-[0_6px_6px_0]! only:rounded-[6px]! focus-visible:shadow-[0_0_0_2px_var(--card),_0_0_0_4px_var(--ink)]"
        tabindex="0"
        role="img"
        :aria-label="estTip"
        :style="{ flex: `${est} 1 0` }"
      />
      <span
        v-if="ok <= 0 && est <= 0"
        class="box-border block h-full min-w-1 flex-1 rounded-[6px] bg-soft outline-none first:rounded-[6px_0_0_6px] last:rounded-[0_6px_6px_0]! only:rounded-[6px]! focus-visible:shadow-[0_0_0_2px_var(--card),_0_0_0_4px_var(--ink)]"
      />
    </div>
    <div class="flex flex-wrap gap-x-4.5 gap-y-1.5 text-13 text-ink-2">
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
        ><i
          :class="mark(tone)"
          class="box-border inline-block h-2.5 w-2.5 rounded-[3px]"
        />{{ confirmedLabel }}
        <b class="font-semibold text-ink tabular-nums">{{ won(confirmed) }}</b></span
      >
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
        ><i
          :class="[soft(tone), border(tone)]"
          class="box-border inline-block h-2.5 w-2.5 rounded-[3px] border-[1.5px] border-dashed"
        />{{ expectedLabel }}
        <b class="font-semibold text-ink tabular-nums">{{ won(expected) }}</b></span
      >
    </div>
  </div>
</template>
