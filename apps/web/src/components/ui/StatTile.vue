<script setup lang="ts">
// 숫자 칸 (spec 022 R-4, the design's "이달 네 숫자"): a dot and the name small, the amount large in its meaning colour,
// one short line under it, all left-aligned. A tile that opens something (`link`: its detail or another screen) is one
// link over its whole face with a '>' at the top right and no 자세히 word; `link.label` names it. `warn`: the warning
// ground, the amount in the warning colour and a chip (⚠ + `warn` text) under the amount. A line with a `tip` keeps its
// longer sentence in the drawn tooltip.
// `trend` (2026-12-06, Tremor's KPI card): the tile's months as a spark area across its full width under the number, in
// the tile's colour (src/lib/trend.ts). A tile without months gets a small drawing instead, so no tile looks empty (rc.3,
// the user 2026-12-08: "작은 그림을 두거나 뭘가 채워 넣어라"): `meter`, a progress bar with its caption (a value of its
// whole: a buffer used, a goal reached, the days to a transfer), an empty dashed track when there is nothing to measure;
// `bars`, one small bar per part (an item, a month), each with its tooltip.
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import type { Trend } from '../../lib/trend'
import Icon from './Icon.vue'
import SparkArea from './SparkArea.vue'
import { TONE_CLASS, markText, type Tone } from './tone'

export interface TileMeter {
  value: number
  /** the whole; 0 or less = nothing to measure (an empty dashed track) */
  max: number
  /** what the bar says, for a screen reader and the tooltip */
  label: string
  /** the short words at the bar's right end (a percent, D-18) */
  caption?: string
}
export interface TileBars {
  values: readonly { v: number; tip: string }[]
  label: string
}

const props = defineProps<{
  tone: Tone
  label: string
  value: string
  sub?: string | { text: string; tip: string }
  warn?: string
  link?: { label: string; to: RouteLocationRaw }
  trend?: Trend
  meter?: TileMeter
  bars?: TileBars
}>()
const tag = props.link ? RouterLink : 'div'
const fill = computed(() =>
  props.meter && props.meter.max > 0
    ? `${Math.min(100, Math.max(0, (props.meter.value / props.meter.max) * 100))}%`
    : '0%',
)
const barMax = computed(() => Math.max(0, ...(props.bars?.values.map((b) => b.v) ?? [])))
</script>

<template>
  <component
    :is="tag"
    :class="[
      'group relative flex min-w-0 flex-col gap-1.5 rounded-card border px-3.5 py-3 text-inherit no-underline [font:inherit]',
      warn ? 'border-warn bg-warn-soft' : 'border-line bg-card',
      link &&
        'cursor-pointer [transition:border-color_0.12s_ease,box-shadow_0.12s_ease] hover:border-brand hover:shadow-[0_1px_0_var(--line)] focus-visible:[outline:2px_solid_var(--brand)] focus-visible:outline-offset-2',
    ]"
    v-bind="link ? { to: link.to, 'aria-label': `${label} · ${link.label}` } : {}"
  >
    <span
      :class="[
        'flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 text-13 font-semibold text-ink-3',
        link && 'pr-5.5',
      ]"
      ><span class="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap"
        ><i :class="['inline-block size-2 flex-none rounded-full', TONE_CLASS[tone].mark]" />{{
          label
        }}</span
      ></span
    >
    <Icon
      v-if="link"
      name="chev-r"
      class="absolute top-3.5 right-3.5 text-ink-3 group-hover:text-brand max-[760px]:top-2.5 max-[760px]:right-2"
      :size="16"
    />
    <b
      data-testid="stat-value"
      :class="[
        'text-24 leading-[1.25] font-bold tracking-[-0.01em] whitespace-nowrap tabular-nums max-[760px]:text-19',
        warn ? 'text-warn-ink' : TONE_CLASS[tone].markText,
      ]"
      >{{ value }}</b
    >
    <span
      v-if="warn"
      class="inline-flex items-center gap-1 text-12 font-bold whitespace-nowrap text-warn-ink"
      ><Icon
        name="alert"
        :size="13"
      />{{ warn }}</span
    >
    <template v-if="sub">
      <span
        v-if="typeof sub === 'string'"
        class="text-12 text-ink-3"
        >{{ sub }}</span
      >
      <span
        v-else
        v-tip="sub.tip"
        class="text-12 text-ink-3"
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
      :color="markText(warn ? 'warn' : tone)"
    />
    <span
      v-else-if="meter"
      v-tip="meter.label"
      class="mt-auto flex flex-col gap-1 pt-2"
      role="img"
      :aria-label="meter.label"
      data-testid="tile-meter"
    >
      <span
        class="relative block h-2 overflow-hidden rounded-full"
        :class="meter.max > 0 ? 'bg-soft' : 'border border-dashed border-line-2'"
        ><span
          v-if="meter.max > 0"
          class="absolute inset-y-0 left-0 rounded-full"
          :class="TONE_CLASS[warn ? 'warn' : tone].mark"
          :style="{ width: fill }"
      /></span>
      <span class="self-end text-11 font-semibold text-ink-3 tabular-nums">{{
        meter.max > 0 ? meter.caption : t('kit.tileNoData')
      }}</span>
    </span>
    <span
      v-else-if="bars"
      class="mt-auto flex h-11 items-end gap-1 pt-2"
      role="img"
      :aria-label="bars.label"
      data-testid="tile-bars"
    >
      <span
        v-for="(b, i) in bars.values"
        :key="i"
        v-tip="b.tip"
        class="min-w-1 flex-1 rounded-t-[3px] opacity-80"
        :class="TONE_CLASS[tone].mark"
        :style="{ height: `${barMax > 0 ? Math.max(6, (b.v / barMax) * 100) : 6}%` }"
    /></span>
  </component>
</template>
