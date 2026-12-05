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
  <div class="dbars">
    <div
      class="dbgrid"
      role="group"
      :aria-label="label"
      :style="{ '--side': `${H + 18}px` }"
    >
      <span
        v-for="b in cols"
        :key="b.label"
        v-tip="b.tip"
        :class="['dbcol', { now: b.current }]"
        tabindex="0"
        role="img"
        :aria-label="b.tip"
      >
        <span class="dbup"
          ><i
            v-if="b.none"
            class="dbnone"
            :style="{ height: `${Math.round(H * 0.4)}px` }" /><template v-else-if="b.value > 0"
            ><small class="num">{{ b.short }}</small
            ><i :style="{ height: `${b.h}px`, background: b.bg }" /></template
        ></span>
        <span class="dbax"><i v-if="!b.none && b.value === 0" /></span>
        <span class="dbdn"
          ><template v-if="!b.none && b.value < 0"
            ><i :style="{ height: `${b.h}px`, background: b.bg }" /><small class="num">{{
              b.short
            }}</small></template
          ></span
        >
        <small
          class="dbm"
          :style="b.current ? { color: current ?? 'var(--brand)' } : undefined"
          >{{ b.label }}</small
        >
      </span>
    </div>
    <div
      class="klegend"
      aria-hidden="true"
    >
      <span
        ><i
          class="sw"
          :style="{ background: up.color }"
        />{{ up.label }}</span
      >
      <span
        ><i
          class="sw"
          :style="{ background: down.color }"
        />{{ down.label }}</span
      >
      <span
        v-if="empty"
        style="color: var(--ink-3)"
        ><i class="sw swdash" />{{ empty.label }}</span
      >
    </div>
  </div>
</template>
