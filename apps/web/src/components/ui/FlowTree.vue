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
    class="flex flex-col border-b border-b-pale"
  >
    <div
      v-for="r in rows"
      :key="r.key"
      role="listitem"
    >
      <button
        class="flex min-h-14 w-full cursor-pointer items-center gap-2.5 border-0 border-t border-t-pale bg-card px-4 py-2 text-left text-14 text-ink"
        type="button"
        data-trow
        :class="[
          'group/trow',
          {
            'on bg-brand-soft!': selected === r.key,
            '[background-image:linear-gradient(var(--line-2),_var(--line-2))] [background-size:2px_100%] [background-position:23px_0] [background-repeat:no-repeat] pl-10!':
              r.depth === 1,
            '[background-image:linear-gradient(var(--line-2),_var(--line-2)),_linear-gradient(var(--line-2),_var(--line-2))] [background-size:2px_100%,_2px_100%] [background-position:23px_0,_47px_0] [background-repeat:no-repeat] pl-16!':
              r.depth >= 2,
          },
          r.dashed ? 'bg-warn-soft' : undefined,
        ]"
        :data-node="r.key"
        :aria-pressed="selected === r.key ? 'true' : 'false'"
        @click="$emit('pick', r.key)"
      >
        <IconTile
          :icon="r.icon"
          :tone="r.tone"
          size="sm"
        />
        <span
          data-testid="nm"
          data-nm
          class="group/nm flex min-w-0 flex-1 flex-col"
          ><b class="text-14 font-semibold wrap-anywhere break-keep text-ink-2">{{ r.name }}</b
          ><small
            class="text-11 text-12! font-bold text-ink-3"
            v-if="r.sub"
            >{{ r.sub }}</small
          ></span
        >
        <b
          :class="r.bad ? 'text-warn-ink' : undefined"
          class="flex-none text-17 font-extrabold whitespace-nowrap tabular-nums"
          >{{ r.amount }}</b
        >
      </button>
    </div>
  </div>
</template>
