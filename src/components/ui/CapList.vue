<script setup lang="ts" generic="T">
// 몇 줄만 보이는 목록 (spec 022 rule 4): a list that has a link to its whole list (전체 보기, '…에서 보기') shows only its
// first `max` rows (default 5); the link always stays. With `title` it draws its own head (h2 or h3 by `level`) with the
// link on the right; without one the link goes under the rows. Each row is the default slot ({ row, i }). Without
// `moreTo` the link is a button that emits `more` (a view of the same page, e.g. a tab).
import type { RouteLocationRaw } from 'vue-router'
import { computed } from 'vue'
import SmallLink from './SmallLink.vue'

defineEmits<{ more: [] }>()

const props = defineProps<{ rows: readonly T[]; max?: number; moreTo?: RouteLocationRaw; moreLabel?: string; title?: string; level?: 2 | 3; hint?: string; keyOf?: (r: T) => string | number }>()
const shown = computed(() => props.rows.slice(0, props.max ?? 5))
</script>

<template>
  <div class="capl" :data-cut="rows.length > shown.length ? 'true' : undefined">
    <div v-if="title" :class="level === 3 ? 'sh' : 'sch'">
      <component :is="level === 3 ? 'h3' : 'h2'">{{ title }}</component>
      <span v-if="hint" class="hint num">{{ hint }}</span>
      <SmallLink v-if="moreTo && moreLabel" :to="moreTo">{{ moreLabel }}</SmallLink>
      <button v-else-if="moreLabel" type="button" class="slink slbtn" @click="$emit('more')">{{ moreLabel }} →</button>
    </div>
    <div class="capr"><template v-for="(r, i) in shown" :key="keyOf ? keyOf(r) : i"><slot :row="r" :i="i" /></template></div>
    <div v-if="!title && moreLabel" class="capmore"><SmallLink v-if="moreTo" :to="moreTo">{{ moreLabel }}</SmallLink><button v-else type="button" class="slink slbtn" @click="$emit('more')">{{ moreLabel }} →</button></div>
  </div>
</template>
