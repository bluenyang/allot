<script setup lang="ts">
// 버튼 (board 버튼 · 입력 > 버튼): height 36 · small 32 · in a dialog 40 · on the login card 44 (by place, kit.css).
// Kinds: plain, pri (the one main button of a screen head), ghost (취소), bad (지우기: red outline), danger (only what
// cannot be undone: filled red). `brand` is the ghost button in brand green the board uses for 이번 달로 / 오늘.
// An icon goes before the text (16px, gap 6). `head`: a page head's button (PageHead only): one fixed width (120px), the
// label cut with … (the whole label in the tooltip) if it ever runs out of room. With `to` it is a router link, with `href` a link.
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { vEll } from '../../lib/ell'
import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import type { IconName } from './icons'

const props = defineProps<{
  kind?: 'pri' | 'ghost' | 'bad' | 'danger'
  sm?: boolean
  brand?: boolean
  icon?: IconName
  iconEnd?: IconName
  type?: 'button' | 'submit'
  disabled?: boolean
  to?: RouteLocationRaw
  href?: string
  tip?: string
  head?: boolean
}>()
const cls = computed(() => [
  'btn',
  props.kind,
  { sm: props.sm, head: props.head, ghost: props.brand && !props.kind },
])
const style = computed(() => (props.brand ? { color: 'var(--brand)', fontWeight: 700 } : undefined))
</script>

<template>
  <RouterLink
    v-if="to"
    v-tip="tip"
    :to="to"
    :class="cls"
    :style="style"
    ><Icon
      v-if="icon"
      :name="icon" /><span
      v-if="head"
      v-ell
      class="bl"
      ><slot /></span
    ><slot v-else /><Icon
      v-if="iconEnd"
      :name="iconEnd"
  /></RouterLink>
  <a
    v-else-if="href"
    v-tip="tip"
    :href="href"
    :class="cls"
    :style="style"
    ><Icon
      v-if="icon"
      :name="icon" /><span
      v-if="head"
      v-ell
      class="bl"
      ><slot /></span
    ><slot v-else /><Icon
      v-if="iconEnd"
      :name="iconEnd"
  /></a>
  <button
    v-else
    v-tip="tip"
    :type="type ?? 'button'"
    :class="cls"
    :style="style"
    :disabled="disabled"
  >
    <Icon
      v-if="icon"
      :name="icon"
    /><span
      v-if="head"
      v-ell
      class="bl"
      ><slot /></span
    ><slot v-else /><Icon
      v-if="iconEnd"
      :name="iconEnd"
    />
  </button>
</template>
