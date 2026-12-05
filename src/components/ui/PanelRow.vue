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
  <div class="mkrow">
    <i
      class="dot"
      :style="{ background: dot }"
    />
    <span class="nm"
      ><span v-ell>{{ name }}</span
      ><small
        v-if="sub"
        v-ell
        class="hint"
        >{{ sub }}</small
      ></span
    >
    <Mark
      v-if="mark"
      :mark="mark"
      focusable
    /><span
      v-else-if="!plain"
      class="mk0"
    />
    <span class="am"
      ><b class="num">{{ amount }}</b
      ><small
        v-if="mark?.hasD"
        v-ell
        class="mkd num"
        >예상보다 <span :style="{ color: mark.dfg }">{{ mark.d }}</span></small
      ></span
    >
    <IconButton
      v-if="mark"
      class="mkr"
      icon="receipt"
      sm
      :label="`${name} ${mark.cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')}`"
      :tip="mark.cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')"
      :disabled="receiptOff"
      @click="$emit('receipt')"
    /><span
      v-else-if="!plain"
      class="ib0"
    />
  </div>
</template>
