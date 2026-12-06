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
    data-empty2
    class="group/empty2 flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-5.5 text-center text-ink-2"
  >
    <span
      v-if="icon"
      class="grid size-12 flex-none place-items-center rounded-full bg-brand-soft text-brand"
      ><Icon
        :name="icon"
        :size="24"
    /></span>
    <b class="text-17 text-ink">{{ title }}</b
    ><span
      v-if="hint"
      class="text-12 text-ink-3 group-data-dlg/dlg:text-13"
      >{{ hint }}</span
    >
  </div>
  <div
    v-else
    class="px-4 py-7 text-center text-ink-2"
  >
    <b class="block text-ink">{{ title }}</b
    ><span
      v-if="hint"
      class="text-12 text-ink-3 group-data-dlg/dlg:text-13"
      >{{ hint }}</span
    >
  </div>
</template>
