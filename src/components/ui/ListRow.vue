<script setup lang="ts">
// 목록 줄 (board .ir): the icon tile, the name (small, faint) and its second line, the side lines, the mark (예상 /
// 확인됨), the amount (large) with its unit or the difference line, then the receipt and edit icon buttons. The row's
// main part is one button (it picks the row: `on` = chosen, a green bar on the left); `off` = a cancelled row (faint).
// The name and its lines end in … when they run out of room (the whole text in the tooltip); the two buttons are the
// row's icon actions (RowActions), always the same two places so the amounts line up.
import { computed } from 'vue'

import { t } from '../../i18n'
import { vEll } from '../../lib/ell'
import type { IconName } from './icons'
import IconTile from './IconTile.vue'
import type { MarkView } from './mark'
import Mark from './Mark.vue'
import RowActions from './RowActions.vue'
import type { Tone } from './tone'

const props = defineProps<{
  icon: IconName
  tone: Tone
  name: string
  sub?: string
  side?: readonly string[]
  /** a progress bar over the side lines: 0–1 and its colour */
  progress?: { value: number; color: string }
  mark?: MarkView
  amount: string
  unit?: string
  on?: boolean
  off?: boolean
  /** the receipt button: off when the row cannot take an actual amount */
  receipt?: boolean
  receiptOff?: boolean
  editLabel?: string
}>()
defineEmits<{ pick: []; receipt: []; edit: [] }>()
const aria = computed(
  () => `${props.name} ${props.amount}${props.mark ? `, ${props.mark.label}` : ''}`,
)
const recLabel = computed(
  () => `${props.name} ${props.mark?.cls === 'ok' ? t('kit.actEdit') : t('kit.actAdd')}`,
)
const recTip = computed(() =>
  props.receiptOff
    ? props.mark?.cls === 'off'
      ? props.mark.tip
      : t('kit.noneTip')
    : props.mark?.cls === 'ok'
      ? t('kit.actEdit')
      : t('kit.actAdd'),
)
</script>

<template>
  <div
    :class="['ir', { on, off }]"
    role="listitem"
  >
    <button
      class="irb"
      type="button"
      :aria-pressed="on ? 'true' : 'false'"
      :aria-label="aria"
      @click="$emit('pick')"
    >
      <IconTile
        :icon="icon"
        :tone="tone"
      />
      <span class="irt"
        ><span
          v-ell
          class="nn"
          >{{ name }}</span
        ><small
          v-if="sub"
          v-ell
          >{{ sub }}</small
        ></span
      >
      <span
        v-if="side || progress"
        class="irs"
        ><span
          v-if="progress"
          class="prog"
          style="width: 100%"
          ><i
            :style="{
              width: `${Math.round(progress.value * 100)}%`,
              background: progress.color,
            }" /></span
        ><span
          v-for="(s, i) in side ?? []"
          :key="i"
          v-ell
          >{{ s }}</span
        ></span
      >
      <span
        v-if="mark"
        class="irp"
        ><Mark :mark="mark"
      /></span>
      <span class="ira"
        ><b class="na">{{ amount }}</b><small v-if="!mark?.hasD && unit">{{ unit }}</small
        ><small
          v-if="mark?.hasD"
          v-ell
          class="mkd num"
          >{{ mark.estL }} <span :style="{ color: mark.dfg }">{{ mark.d }}</span></small
        ></span
      >
    </button>
    <RowActions
      v-if="receipt || editLabel"
      :slots="(receipt ? 1 : 0) + (editLabel ? 1 : 0)"
      :items="[
        receipt && {
          icon: 'receipt',
          label: recLabel,
          tip: recTip,
          disabled: receiptOff,
          onClick: () => $emit('receipt'),
        },
        !!editLabel && {
          icon: 'pencil',
          label: editLabel,
          tip: t('kit.edit'),
          onClick: () => $emit('edit'),
        },
      ]"
    />
  </div>
</template>
