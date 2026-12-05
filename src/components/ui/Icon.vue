<script setup lang="ts">
// 아이콘 (board 아이콘): a kit icon from the sprite, `.ic` (stroke 2, 18px); the menu icons m-* draw with stroke 1.75
// (`.ic.m`). Always decorative: the control around it carries the name.
import { computed } from 'vue'

import { ICONS, type IconName } from './icons'

const props = defineProps<{ name: IconName; size?: number; stroke?: number }>()
const body = computed(() => ICONS[props.name] ?? '')
const style = computed(() => ({
  ...(props.size ? { width: `${props.size}px`, height: `${props.size}px` } : {}),
  ...(props.stroke ? { strokeWidth: props.stroke } : {}),
}))
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- fixed drawings from icons.ts, never user text -->
  <svg
    :class="['ic', { m: name.startsWith('m-') }]"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
    :style="style"
    v-html="body"
  />
</template>
