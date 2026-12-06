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
    class="grid gap-2"
    role="radiogroup"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
    :style="{ gridTemplateColumns: `repeat(${cols ?? items.length}, minmax(0, 1fr))` }"
  >
    <button
      v-for="x in items"
      :key="x.id"
      v-tip="x.off ? x.desc : null"
      type="button"
      role="radio"
      :class="[
        'flex w-full flex-col items-start gap-0.5 rounded-[10px] text-left text-ink group-data-dlg/dlg:px-3 group-data-dlg/dlg:py-2 hover:border-line-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
        x.id === model
          ? 'border-[1.5px] border-brand bg-card px-[11.5px] py-[10.5px] shadow-[0_0_0_3px_var(--brand-bg)]'
          : 'border border-line bg-card px-3 py-2.75',
      ]"
      :aria-checked="x.id === model ? 'true' : 'false'"
      :aria-disabled="x.off ? 'true' : undefined"
      :aria-description="x.off ? x.desc : undefined"
      @click="!x.off && (model = x.id)"
    >
      <Icon
        v-if="x.icon"
        :name="x.icon"
        :size="20"
        :class="['mb-1.5', x.id === model ? 'text-brand' : 'text-ink-3']"
      /><b class="group-data-dlg/dlg:text-14!">{{ x.label }}</b
      ><small
        v-if="x.desc && !x.off"
        class="text-12 text-ink-3 group-data-consent/lcard:wrap-anywhere group-data-dlg/dlg:text-13 group-data-fld/fld:group-data-dlg/dlg:leading-[1.45]"
        >{{ x.desc }}</small
      >
    </button>
  </div>
</template>
