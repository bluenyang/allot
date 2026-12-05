<script setup lang="ts">
import { t } from '../../i18n'
import { vEll } from '../../lib/ell'
// 상자 줄 (board .mkrow): a dot in the meaning colour, the name and its line, the mark, the amount (and "예상보다 +100"
// when it differs), the receipt button. Without a mark the mark and button places stay empty, so amounts line up.
import IconButton from './IconButton.vue'
import type { MarkView } from './mark'
import Mark from './Mark.vue'

/** `receiptOff`: the row cannot take an actual amount here (faint receipt button); `plain`: a list with no marks at all
 *  (no empty mark and button places). The name and its line end in … when they run out of room, the whole text in the
 *  tooltip (spec 022 rule 9). */
defineProps<{
  name: string
  sub?: string
  dot: string
  amount: string
  mark?: MarkView
  receiptOff?: boolean
  plain?: boolean
}>()
defineEmits<{ receipt: [] }>()
</script>

<template>
  <div
    data-testid="mkrow"
    class="mkrow flex min-h-11 flex-nowrap items-center gap-2 border-b border-b-pale px-0 py-1 text-14 last:[border-bottom:0]"
  >
    <i
      class="inline-block h-2 w-2 flex-none rounded-full"
      :style="{ background: dot }"
    />
    <span
      data-testid="nm"
      class="nm flex min-w-12 [flex:1_1_0] flex-col"
      ><span
        class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
        v-ell
        >{{ name }}</span
      ><small
        v-if="sub"
        v-ell
        class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
        >{{ sub }}</small
      ></span
    >
    <Mark
      v-if="mark"
      :mark="mark"
      focusable
    /><span
      v-else-if="!plain"
      class="w-16 flex-none"
    />
    <span
      data-testid="am"
      class="am flex max-w-28 min-w-0 flex-none flex-col items-end"
      ><b class="tabular-nums">{{ amount }}</b
      ><small
        v-if="mark?.hasD"
        v-ell
        class="mkd block max-w-full min-w-0 overflow-hidden text-11 font-semibold text-ellipsis whitespace-nowrap text-ink-3 tabular-nums"
        >예상보다 <span :style="{ color: mark.dfg }">{{ mark.d }}</span></small
      ></span
    >
    <IconButton
      v-if="mark"
      class="text-ink-3 aria-[disabled=true]:cursor-default aria-[disabled=true]:opacity-38 aria-[disabled=true]:hover:bg-transparent aria-[disabled=true]:hover:text-ink-3"
      icon="receipt"
      sm
      :label="`${name} ${mark.cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')}`"
      :tip="mark.cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')"
      :disabled="receiptOff"
      @click="$emit('receipt')"
    /><span
      v-else-if="!plain"
      class="w-8 flex-none"
    />
  </div>
</template>
