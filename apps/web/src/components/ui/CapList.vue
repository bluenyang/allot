<script setup lang="ts" generic="T">
import { computed } from 'vue'
// 몇 줄만 보이는 목록 (spec 022 rule 4): a list that has a link to its whole list (전체 보기, '…에서 보기') shows only its
// first `max` rows (default 5); the link always stays. With `title` it draws its own head (h2 or h3 by `level`) with the
// link on the right; without one the link goes under the rows. Each row is the default slot ({ row, i }). The link is
// OpenLink, `moreLabel` the name of what it opens; without `moreTo` it emits `more` (a view of the same page, e.g. a tab).
import type { RouteLocationRaw } from 'vue-router'

import OpenLink from './OpenLink.vue'

defineEmits<{ more: [] }>()

const props = defineProps<{
  rows: readonly T[]
  max?: number
  moreTo?: RouteLocationRaw
  moreLabel?: string
  title?: string
  level?: 2 | 3
  hint?: string
  keyOf?: (r: T) => string | number
}>()
const shown = computed(() => props.rows.slice(0, props.max ?? 5))
</script>

<template>
  <div
    class="flex min-w-0 flex-col gap-2"
    :data-cut="rows.length > shown.length ? 'true' : undefined"
  >
    <div
      data-testid="sh"
      data-caph
      v-if="title"
      :class="
        level === 3
          ? 'group/caph flex items-baseline justify-between gap-2.5'
          : 'group/caph flex flex-wrap items-baseline justify-between gap-2'
      "
    >
      <component
        class="group-data-sch/sch:group-data-scard/scard:[&:is(h2)]:m-0 group-data-sch/sch:group-data-scard/scard:[&:is(h2)]:text-15 group-data-sch/sch:group-data-scard/scard:[&:is(h2)]:font-bold"
        :is="level === 3 ? 'h3' : 'h2'"
        :class="
          level === 3
            ? 'group-data-sec/sec:m-0 group-data-sec/sec:text-12 group-data-sec/sec:font-semibold group-data-sec/sec:text-ink-3 group-data-sec/sec:group-data-dlg/dlg:text-14 group-data-sec/sec:group-data-dlg/dlg:text-label group-data-sec/sec:group-data-fpanel/fpanel:text-13 group-data-sec/sec:group-data-fpanel/fpanel:text-label'
            : 'group-data-scard/scard:m-0 group-data-scard/scard:text-15 group-data-scard/scard:font-bold'
        "
        >{{ title }}</component
      >
      <span
        v-if="hint"
        class="text-12 text-ink-3 tabular-nums group-data-sch/sch:text-12"
        >{{ hint }}</span
      >
      <OpenLink
        v-if="moreLabel"
        :to="moreTo"
        :name="moreLabel"
        @click="$emit('more')"
      />
    </div>
    <div class="flex min-w-0 flex-col">
      <template
        v-for="(r, i) in shown"
        :key="keyOf ? keyOf(r) : i"
        ><slot
          :row="r"
          :i="i"
      /></template>
    </div>
    <div
      v-if="!title && moreLabel"
      class="flex justify-end"
    >
      <OpenLink
        :to="moreTo"
        :name="moreLabel"
        @click="$emit('more')"
      />
    </div>
  </div>
</template>
