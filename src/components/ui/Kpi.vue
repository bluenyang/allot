<script setup lang="ts">
// KPI 칸 (board KPI · 차트 > .kp): a round icon in its meaning colours, the name small, the amount large (never cut),
// then either two small part lines (여유: 보내고 남음 · 이 달 지출) or the lines of a 4-up tile, a link at the top right
// (조정 →) or an edit icon button. On a phone the tile is one line (kit.css). A line is short (12 · 600, the same in
// every tile); one with a `tip` keeps its longer sentence in the drawn tooltip (dotted underline, hover or Tab).
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import IconButton from './IconButton.vue'
import type { IconName } from './icons'
import { ink, soft, type Tone } from './tone'

const props = defineProps<{
  icon: IconName
  tone: Tone
  label: string
  value: string
  /** the amount's colour (default: the tone's ink) */
  valueTone?: Tone | 'ink'
  parts?: readonly [string, string]
  lines?: readonly (string | { text: string; tip: string })[]
  link?: { label: string; to: RouteLocationRaw }
  edit?: string
}>()
defineEmits<{ edit: [] }>()
const line = (l: string | { text: string; tip: string }) =>
  typeof l === 'string' ? { text: l, tip: '' } : l
const vfg = computed(() =>
  props.valueTone === 'ink' ? 'var(--ink)' : ink(props.valueTone ?? props.tone),
)
</script>

<template>
  <div class="kp">
    <span
      class="ki"
      :style="{ background: soft(tone), color: ink(tone) }"
      ><Icon :name="icon"
    /></span>
    <span class="kt">
      <small>{{ label }}</small
      ><b
        class="num"
        :style="{ color: vfg }"
        >{{ value }}</b
      >
      <small
        v-if="parts"
        class="kparts num"
        ><span>{{ parts[0] }}</span><span>{{ parts[1] }}</span></small
      >
      <template
        v-for="(l, i) in (lines ?? []).map(line)"
        :key="i"
      >
        <span
          v-if="l.tip"
          v-tip="l.tip"
          class="ks tipd"
          tabindex="0"
          >{{ l.text }}</span
        >
        <span
          v-else
          class="ks"
          >{{ l.text }}</span
        >
      </template>
    </span>
    <IconButton
      v-if="edit"
      class="kbtn"
      icon="pencil"
      kind="pri"
      sm
      :label="edit"
      @click="$emit('edit')"
    />
    <RouterLink
      v-if="link"
      class="kl"
      :to="link.to"
      >{{ link.label }}</RouterLink
    >
  </div>
</template>
