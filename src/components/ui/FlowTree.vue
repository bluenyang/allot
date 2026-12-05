<script setup lang="ts">
import type { IconName } from './icons'
// 흐름 나무 (board 휴대폰 > 흐름 목록, kit `.trow` / `.l1` / `.l2`): the phone's form of the flow map — each card a row
// under the card its money comes from, one guide line per step in (at most two). A row is a button that picks it (the
// chosen one on the brand's pale ground, aria-pressed); its icon tile in its meaning colours, the name broken between
// words, a small second line, the amount (warning ink below zero); `dashed` a card that needs something.
import IconTile from './IconTile.vue'
import type { Tone } from './tone'

export interface TreeRow {
  key: string
  depth: number
  name: string
  sub?: string
  amount: string
  icon: IconName
  tone?: Tone | 'none'
  bad?: boolean
  dashed?: boolean
}
defineProps<{ rows: readonly TreeRow[]; selected?: string | null; label: string }>()
defineEmits<{ pick: [key: string] }>()
</script>

<template>
  <div
    role="list"
    :aria-label="label"
    style="display: flex; flex-direction: column; border-bottom: 1px solid var(--pale)"
  >
    <div
      v-for="r in rows"
      :key="r.key"
      role="listitem"
    >
      <button
        type="button"
        :class="['trow', { on: selected === r.key, l1: r.depth === 1, l2: r.depth >= 2 }]"
        :data-node="r.key"
        :aria-pressed="selected === r.key ? 'true' : 'false'"
        :style="r.dashed ? { backgroundColor: 'var(--warn-bg)' } : undefined"
        style="font: inherit; cursor: pointer"
        @click="$emit('pick', r.key)"
      >
        <IconTile
          :icon="r.icon"
          :tone="r.tone"
          size="sm"
        />
        <span class="nm"
          ><b
            style="
              font-size: 14px;
              font-weight: 600;
              color: var(--ink-2);
              word-break: keep-all;
              overflow-wrap: anywhere;
            "
            >{{ r.name }}</b
          ><small
            v-if="r.sub"
            style="font-size: 12px; color: var(--ink-3)"
            >{{ r.sub }}</small
          ></span
        >
        <b
          class="num"
          style="flex: none; font-size: 17px; font-weight: 800; white-space: nowrap"
          :style="r.bad ? { color: 'var(--warn-ink)' } : undefined"
          >{{ r.amount }}</b
        >
      </button>
    </div>
  </div>
</template>
