<script setup lang="ts">
// 이름표 색 고르기 (spec 027 R-3, D-3): the eight tag colours as round swatches and 기본 (none) first, one radiogroup; the
// name of each is its label and its drawn tooltip. The value is a colour's name or null. Not a meaning colour: it marks a
// card on the flow map (its icon tile and its top edge) and nothing else.
import { TAG_COLORS, type TagColor } from '@allot/core/data/types'

import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import { TAG_CLASS } from './tag-color'

const model = defineModel<TagColor | null>({ required: true })
defineProps<{ label: string }>()
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-2"
    role="radiogroup"
    :aria-label="label"
    data-testid="tag-color"
  >
    <button
      v-tip="t('tagColor.none')"
      type="button"
      role="radio"
      :aria-checked="model === null ? 'true' : 'false'"
      :aria-label="t('tagColor.none')"
      class="grid size-8 cursor-pointer place-items-center rounded-full border border-line-2 bg-card text-ink-3"
      :class="{ 'outline-2 outline-offset-2 outline-brand': model === null }"
      @click="model = null"
    >
      <Icon
        name="x"
        :size="14"
      />
    </button>
    <button
      v-for="c in TAG_COLORS"
      :key="c"
      v-tip="t(`tagColor.${c}`)"
      type="button"
      role="radio"
      :aria-checked="model === c ? 'true' : 'false'"
      :aria-label="t(`tagColor.${c}`)"
      :data-color="c"
      class="size-8 cursor-pointer rounded-full border-0"
      :class="[TAG_CLASS[c].swatch, { 'outline-2 outline-offset-2 outline-brand': model === c }]"
      @click="model = c"
    />
  </div>
</template>
