<script setup lang="ts">
// 숫자 칸 (spec 022 R-4, the design's "이달 네 숫자"): a dot and the name small, the amount large in its meaning colour,
// one short line under it, all left-aligned. A tile that opens something (`link`: its detail or another screen) is one
// link over its whole face with a '>' at the top right and no 자세히 word; `link.label` names it. `warn`: the warning
// ground, the amount in the warning colour and a chip (⚠ + `warn` text) under the amount. A line with a `tip` keeps its
// longer sentence in the drawn tooltip.
// `trend` (2026-12-06, Tremor's KPI card): the tile's months as a spark area across its full width under the number, in
// the tile's colour (src/lib/trend.ts).
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { vTip } from '../../lib/tooltip'
import type { Trend } from '../../lib/trend'
import Icon from './Icon.vue'
import SparkArea from './SparkArea.vue'
import { mark, type Tone } from './tone'

const props = defineProps<{
  tone: Tone
  label: string
  value: string
  sub?: string | { text: string; tip: string }
  warn?: string
  link?: { label: string; to: RouteLocationRaw }
  trend?: Trend
}>()
const tag = props.link ? RouterLink : 'div'
</script>

<template>
  <component
    :is="tag"
    :class="['stat', { warn: !!warn, act: !!link }]"
    v-bind="link ? { to: link.to, 'aria-label': `${label} · ${link.label}` } : {}"
  >
    <span class="sth"
      ><span class="stn"
        ><i
          class="dot"
          :style="{ background: mark(tone) }"
        />{{ label }}</span
      ></span
    >
    <Icon
      v-if="link"
      name="chev-r"
      class="stgo"
      :size="16"
    />
    <b
      class="stv num"
      :style="{ color: warn ? 'var(--warn-ink)' : mark(tone) }"
      >{{ value }}</b
    >
    <span
      v-if="warn"
      class="stw"
      ><Icon
        name="alert"
        :size="13"
      />{{ warn }}</span
    >
    <template v-if="sub">
      <span
        v-if="typeof sub === 'string'"
        class="sts"
        >{{ sub }}</span
      >
      <span
        v-else
        v-tip="sub.tip"
        class="sts tipd"
        :tabindex="link ? undefined : 0"
        >{{ sub.text }}</span
      >
    </template>
    <SparkArea
      v-if="trend"
      :values="trend.values"
      :label="trend.label"
      :tip="trend.tip"
      :from="trend.from"
      :color="warn ? 'var(--warn)' : mark(tone)"
    />
  </component>
</template>
