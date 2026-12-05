<script setup lang="ts">
// 회차 띠 (spec 022 D-3, the design's 할부 card): one cell per round, in order — paid filled, the next one outlined, the
// rounds left pale — up to 12 to a line (more rounds wrap to the next line, every cell the same width). Each cell's
// tooltip on hover or Tab says the round. The legend under it (냄 · 다음 · 남음) carries the counts and amounts the page
// gives. `tone` is the meaning colour (지출 by default); `off` fades the whole strip (a finished or cancelled one).
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import { ink, mark, soft, type Tone } from './tone'

type RoundCell = 'paid' | 'next' | 'left'
const props = defineProps<{
  cells: readonly { state: RoundCell; tip: string }[]
  label: string
  legend?: readonly { state: RoundCell; label: string; value: string }[]
  tone?: Tone
  off?: boolean
}>()
const tone = computed<Tone>(() => props.tone ?? 'spend')
const cols = computed(() => Math.max(1, Math.min(12, props.cells.length)))
const look = (s: RoundCell) =>
  s === 'paid'
    ? { background: mark(tone.value), borderColor: mark(tone.value) }
    : s === 'next'
      ? { background: soft(tone.value), borderColor: mark(tone.value), borderWidth: '2px' }
      : { background: 'var(--soft)', borderColor: 'var(--line)' }
</script>

<template>
  <div
    class="flex min-w-0 flex-col gap-2.5"
    :class="[{ 'off opacity-60': off }]"
  >
    <div
      data-testid="rcells"
      class="grid gap-1"
      role="group"
      :aria-label="label"
      :style="{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }"
    >
      <span
        v-for="(c, i) in cells"
        :key="i"
        v-tip="c.tip"
        class="box-border block h-3.5 rounded-[4px] border border-line outline-none focus-visible:shadow-[0_0_0_2px_var(--card),_0_0_0_4px_var(--ink)]"
        tabindex="0"
        role="img"
        :aria-label="c.tip"
        :style="look(c.state)"
      />
    </div>
    <div
      v-if="legend?.length"
      class="rlegend flex flex-wrap gap-x-5 gap-y-1.5 text-13 text-ink-2 max-[760px]:grid max-[760px]:grid-cols-[repeat(3,_minmax(0,_1fr))] max-[760px]:gap-1.5"
    >
      <span
        class="inline-flex items-center gap-1.5 max-[760px]:flex-col max-[760px]:items-start max-[760px]:gap-0.5"
        v-for="l in legend"
        :key="l.state"
        ><span class="inline-flex items-center gap-1.5 text-ink-3"
          ><i
            class="box-border inline-block h-2.5 w-2.5 rounded-[3px] border border-line"
            :style="look(l.state)"
          />{{ l.label }}</span
        > <b
          class="tabular-nums"
          :style="l.state === 'next' ? { color: ink(tone) } : undefined"
          >{{ l.value }}</b
        ></span
      >
    </div>
  </div>
</template>
