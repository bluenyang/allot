<script setup lang="ts" generic="K extends string">
import { vTip } from '../../lib/tooltip'
// 고르기 카드 (board .chs/.choice): one choice as cards with a name and a line; the chosen card has a 2px brand border.
// An item may carry an icon above its name (the design's 테마 cards, spec 022). An item that cannot be chosen (`off`)
// keeps its line (why) in the drawn tooltip, not in the card.
import Icon from './Icon.vue'
import type { IconName } from './icons'
defineProps<{
  items: readonly { id: K; label: string; desc?: string; off?: boolean; icon?: IconName }[]
  label?: string
  labelledby?: string
  cols?: number
}>()
const model = defineModel<K>({ required: true })
</script>

<template>
  <div
    class="chs"
    role="radiogroup"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
    :style="{ gridTemplateColumns: `repeat(${cols ?? items.length}, minmax(0, 1fr))` }"
  >
    <button
      v-for="x in items"
      :key="x.id"
      type="button"
      role="radio"
      :class="['choice', { on: x.id === model }]"
      :aria-checked="x.id === model ? 'true' : 'false'"
      :aria-disabled="x.off ? 'true' : undefined"
      :aria-description="x.off ? x.desc : undefined"
      v-tip="x.off ? x.desc : null"
      @click="!x.off && (model = x.id)"
    >
      <Icon
        v-if="x.icon"
        :name="x.icon"
        :size="20"
        class="chi"
      /><b>{{ x.label }}</b
      ><small
        v-if="x.desc && !x.off"
        class="hint"
        >{{ x.desc }}</small
      >
    </button>
  </div>
</template>
