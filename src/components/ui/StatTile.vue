<script setup lang="ts">
// 숫자 칸 (spec 022 R-4, the design's "이달 네 숫자"): a dot and the name small, the amount large in its meaning colour,
// one short line under it. `warn`: the tile turns to the warning ground, the amount to the warning colour, and a chip
// (⚠ + `warn` text) sits at the right of the name. `link` (자세히) sits at the right of the name too; a line with a `tip`
// keeps its longer sentence in the drawn tooltip.
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import Icon from './Icon.vue'
import { mark, type Tone } from './tone'
import { vTip } from '../../lib/tooltip'

defineProps<{
  tone: Tone
  label: string
  value: string
  sub?: string | { text: string; tip: string }
  warn?: string
  link?: { label: string; to: RouteLocationRaw }
}>()
</script>

<template>
  <div :class="['stat', { warn: !!warn }]">
    <div class="sth">
      <span class="stn"><i class="dot" :style="{ background: mark(tone) }" />{{ label }}</span>
      <span v-if="warn" class="stw"><Icon name="alert" :size="13" />{{ warn }}</span>
      <RouterLink v-else-if="link" class="stl" :to="link.to">{{ link.label }}</RouterLink>
    </div>
    <b class="stv num" :style="{ color: warn ? 'var(--warn-ink)' : mark(tone) }">{{ value }}</b>
    <template v-if="sub">
      <span v-if="typeof sub === 'string'" class="sts">{{ sub }}</span>
      <span v-else v-tip="sub.tip" class="sts tipd" tabindex="0">{{ sub.text }}</span>
    </template>
    <RouterLink v-if="warn && link" class="stl" :to="link.to" style="align-self:flex-start">{{ link.label }}</RouterLink>
  </div>
</template>
