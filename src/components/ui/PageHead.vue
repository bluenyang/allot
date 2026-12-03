<script setup lang="ts">
// 화면 머리 (spec 022 D-4): the screen name (26 · 700) with one line under it on the left; on the right what steers the
// screen (the month, a phase) and its buttons (CSV, the one main button). On a phone the shell's head shows the name,
// so here only the line and the controls stay.
defineProps<{ title: string; desc?: string }>()
</script>

<template>
  <header class="phead">
    <div class="pht"><h1>{{ title }}</h1><p v-if="desc || $slots.desc"><slot name="desc">{{ desc }}</slot></p></div>
    <div v-if="$slots.default" class="pha"><slot /></div>
  </header>
</template>
