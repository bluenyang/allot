<script setup lang="ts">
// 위아래 막대 (two-sided bars, the kit's chart style as 작은 막대 and 비율 막대): one bar per month from a middle line, up
// for more than expected and down for less, height = size of the difference. The colours are by meaning and named in
// the legend below (the page gives the two meanings); a month with no difference has a short neutral mark on the line.
// The short amount at the bar's end, the month under it (this month bold, in `current`); each bar's tooltip (full amount)
// on hover or Tab. Bars never hold text inside. A month marked `none` (nothing written yet, e.g. 수입's 아직 안 적음) has a
// short dashed outline on the up side instead of a bar; `empty` names it in the legend with the same dashed swatch.
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'

export interface DiffBar {
  label: string
  value: number
  tip: string
  short?: string
  current?: boolean
  none?: boolean
}
const props = defineProps<{
  bars: readonly DiffBar[]
  label: string
  up: { label: string; color: string }
  down: { label: string; color: string }
  /** the legend's dashed item for a month marked `none` */
  empty?: { label: string }
  /** the month label's colour of the current bar (default: the brand) */
  current?: string
  /** the height of one side, px (default 64) */
  side?: number
}>()
const H = computed(() => props.side ?? 64)
const max = computed(() => Math.max(1, ...props.bars.map((b) => Math.abs(b.value))))
const cols = computed(() =>
  props.bars.map((b) => ({
    ...b,
    h:
      b.none || b.value === 0
        ? 0
        : Math.max(4, Math.round((H.value * Math.abs(b.value)) / max.value)),
    bg: b.value > 0 ? props.up.color : props.down.color,
  })),
)
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      class="flex gap-0.75"
      role="group"
      :aria-label="label"
      :style="{ '--side': `${H + 18}px` }"
    >
      <span
        class="flex min-w-0 flex-1 flex-col items-center rounded-[7px] outline-none focus-visible:shadow-[0_0_0_2px_var(--ink)]"
        v-for="b in cols"
        :key="b.label"
        v-tip="b.tip"
        :class="['dbcol', { now: b.current }]"
        tabindex="0"
        role="img"
        :aria-label="b.tip"
      >
        <span class="dbup flex h-[var(--side)] w-full flex-col items-center justify-end gap-0.5"
          ><i
            v-if="b.none"
            class="box-border block w-[70%] flex-none rounded-[6px_6px_0_0] border-[1.5px] border-dashed border-ink-3 [border-bottom:0] [.dbcol:hover_&]:[filter:brightness(1.1)]"
            :style="{ height: `${Math.round(H * 0.4)}px` }" /><template v-else-if="b.value > 0"
            ><small
              class="text-11 leading-3.5 font-bold whitespace-nowrap text-ink-2 tabular-nums"
              >{{ b.short }}</small
            ><i
              class="block w-[70%] flex-none rounded-[6px_6px_0_0] [.dbcol:hover_&]:[filter:brightness(1.1)]"
              :style="{ height: `${b.h}px`, background: b.bg }" /></template
        ></span>
        <span class="dbax flex h-0.25 w-full items-center justify-center bg-line-2"
          ><i
            class="block h-0.75 w-[30%] rounded-[2px] bg-neutral [.dbcol:hover_&]:[filter:brightness(1.1)]"
            v-if="!b.none && b.value === 0"
        /></span>
        <span class="dbdn flex h-[var(--side)] w-full flex-col items-center justify-start gap-0.5"
          ><template v-if="!b.none && b.value < 0"
            ><i
              class="block w-[70%] flex-none rounded-[0_0_4px_4px] [.dbcol:hover_&]:[filter:brightness(1.1)]"
              :style="{ height: `${b.h}px`, background: b.bg }"
            /><small
              class="text-11 leading-3.5 font-bold whitespace-nowrap text-ink-2 tabular-nums"
              >{{ b.short }}</small
            ></template
          ></span
        >
        <small
          class="mt-1 text-11 leading-3.5 font-semibold text-ink-3 [.dbcol.now_&]:font-extrabold"
          :style="b.current ? { color: current ?? 'var(--brand)' } : undefined"
          >{{ b.label }}</small
        >
      </span>
    </div>
    <div
      class="klegend flex flex-wrap gap-x-4 gap-y-1 text-13 text-ink-2"
      aria-hidden="true"
    >
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
        ><i
          class="h-2.5 w-2.5 flex-none rounded-[3px]"
          :style="{ background: up.color }"
        />{{ up.label }}</span
      >
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap"
        ><i
          class="h-2.5 w-2.5 flex-none rounded-[3px]"
          :style="{ background: down.color }"
        />{{ down.label }}</span
      >
      <span
        class="inline-flex items-center gap-1.5 whitespace-nowrap"
        v-if="empty"
        style="color: var(--ink-3)"
        ><i
          class="box-border h-2.5 w-2.5 flex-none rounded-[3px] border-[1.5px] border-dashed border-ink-3 bg-transparent"
        />{{ empty.label }}</span
      >
    </div>
  </div>
</template>
