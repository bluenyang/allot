<script setup lang="ts">
// 숫자 칸 (spec 022 R-4; spec 023 R-7): the name on top (a dot of its meaning colour), the amount large in the middle, one
// short line under it, all centred so the block never leans left. A tile that opens something is one button over its
// whole face — `link` (another screen; its label is the button's name) or `open` (its detail dialog, `@open`) — with a
// '>' at the top right and no 자세히 word. `warn`: the warning ground, the amount in the warning colour and a chip
// (⚠ + `warn` text) under the name. A line with a `tip` keeps its longer sentence in the drawn tooltip.
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import Icon from './Icon.vue'
import { mark, type Tone } from './tone'
import { vTip } from '../../lib/tooltip'
import { vEll } from '../../lib/ell'

const props = defineProps<{
  tone: Tone
  label: string
  value: string
  sub?: string | { text: string; tip: string }
  warn?: string
  link?: { label: string; to: RouteLocationRaw }
  /** the tile opens its detail: the name of the button (e.g. '들어옴 자세히'); `@open` fires */
  open?: string
}>()
defineEmits<{ open: [] }>()
const tag = props.link ? RouterLink : props.open ? 'button' : 'div'
</script>

<template>
  <component :is="tag" :class="['stat', { warn: !!warn, act: !!(link || open) }]" v-bind="link ? { to: link.to } : open ? { type: 'button' } : {}"
    :aria-label="link ? `${label} · ${link.label}` : open || undefined" @click="open && $emit('open')">
    <span class="sth"><span class="stn"><i class="dot" :style="{ background: mark(tone) }" />{{ label }}</span></span>
    <Icon v-if="link || open" name="chev-r" class="stgo" :size="16" />
    <b class="stv num" :style="{ color: warn ? 'var(--warn-ink)' : mark(tone) }">{{ value }}</b>
    <span v-if="warn" class="stw"><Icon name="alert" :size="13" />{{ warn }}</span>
    <template v-if="sub">
      <span v-if="typeof sub === 'string'" v-ell class="sts">{{ sub }}</span>
      <span v-else v-tip="sub.tip" class="sts tipd" :tabindex="link || open ? undefined : 0">{{ sub.text }}</span>
    </template>
  </component>
</template>
