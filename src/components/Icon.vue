<script setup lang="ts">
// One icon (spec 007 V-9 b; spec 019 S-3): the 39 names the app used before 0.1.10 keep their drawings
// and the 1.75 stroke; the kit's names (src/lib/icons.ts) draw with stroke 2 (menu icons m-* 1.75).
// Always decorative: the control around it carries the name (aria-label).
import { computed } from 'vue'
import { KIT_ICONS, OLD_ICONS } from '../lib/icons'

const props = defineProps<{ name: string; stroke?: number; size?: number }>()
const body = computed(() => OLD_ICONS[props.name] ?? KIT_ICONS[props.name] ?? '')
const width = computed(() => props.stroke ?? (props.name in OLD_ICONS || props.name.startsWith('m-') ? 1.75 : 2))
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- fixed drawings from src/lib/icons.ts, never user text -->
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="width" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" :width="size" :height="size" v-html="body" />
</template>
