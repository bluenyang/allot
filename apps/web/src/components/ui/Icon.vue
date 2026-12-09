<script setup lang="ts">
// 아이콘 (board 아이콘): a kit icon from the sprite (stroke 2, 18px unless a parent passes a size); the menu icons m-* draw with
// stroke 1.75. Always decorative: the control around it carries the name.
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
    class="[:where(&)]:inline-block [:where(&)]:size-4.5 [:where(&)]:flex-none [:where(&)]:fill-none [:where(&)]:stroke-current [:where(&)]:align-[-3px] [:where(&)]:[stroke-linecap:round] [:where(&)]:[stroke-linejoin:round]"
    data-ic
    :class="[name.startsWith('m-') ? '[:where(&)]:stroke-[1.75]' : '[:where(&)]:stroke-2']"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
    :style="style"
    v-html="body"
  />
</template>
