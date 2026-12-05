<script setup lang="ts">
// 빈 상태 (board .empty / .empty2): small (a list with nothing for its filter: a line and how to add) or big (the start of
// a conversation: a round tile, a title, a line).
import Icon from './Icon.vue'
import type { IconName } from './icons'

defineProps<{ title: string; hint?: string; big?: boolean; icon?: IconName }>()
</script>

<template>
  <div
    v-if="big"
    class="empty2"
    style="padding: 22px 16px"
  >
    <span
      v-if="icon"
      class="tile"
      style="background: var(--brand-bg); color: var(--brand)"
      ><Icon
        :name="icon"
        :size="24"
    /></span>
    <b style="font-size: 17px; color: var(--ink)">{{ title }}</b
    ><span
      v-if="hint"
      class="hint"
      >{{ hint }}</span
    >
  </div>
  <div
    v-else
    class="empty"
  >
    <b style="display: block; color: var(--ink)">{{ title }}</b
    ><span
      v-if="hint"
      class="hint"
      >{{ hint }}</span
    >
  </div>
</template>
