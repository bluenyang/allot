<script setup lang="ts">
// 변경 제안 카드 (board .pcard): a change the assistant proposes — its icon tile, name and line, a state pill, and the
// foot with what happens and the action. What it changes (a `.tbl` of before → after rows) goes between them.
import IconTile from './IconTile.vue'
import type { IconName } from './icons'
import type { Tone } from './tone'

defineProps<{ icon: IconName; tone: Tone; title: string; sub?: string; state?: string; label?: string }>()
</script>

<template>
  <section class="pcard" :aria-label="label ?? title">
    <div class="pc-h"><IconTile :icon="icon" :tone="tone" size="sm" /><span style="flex:1 1 180px;min-width:0;display:flex;flex-direction:column"><b>{{ title }}</b><small v-if="sub" class="hint">{{ sub }}</small></span><span v-if="state" class="pill" style="background:var(--pale);color:var(--ink-2)">{{ state }}</span></div>
    <slot />
    <div v-if="$slots.foot" class="pc-f"><slot name="foot" /></div>
  </section>
</template>
