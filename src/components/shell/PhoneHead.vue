<script setup lang="ts">
// 휴대폰 머리 (spec 022 R-3): the screen name and the three theme icons. The screen's own line and month button sit just
// under it in the screen's PageHead. Phone only.
import ThemeSwitch from '../ui/ThemeSwitch.vue'

defineProps<{ title: string }>()
const theme = defineModel<'light' | 'dark' | 'system'>('theme', { required: true })
</script>

<template>
  <div class="mbar mhead">
    <h1 style="flex-grow: 1">{{ title }}</h1>
    <slot /><ThemeSwitch
      v-model="theme"
      compact
    />
  </div>
</template>
