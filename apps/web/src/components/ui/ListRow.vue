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
    class="group/ir flex items-center gap-1.5 border-b border-b-pale bg-card pt-0 pr-3 pb-0 pl-0 hover:bg-row-hover max-[760px]:pr-2"
    :class="{ 'bg-sel! shadow-[inset_3px_0_0_var(--brand)]': on }"
    :data-off="off || undefined"
    role="listitem"
  >
    <button
      class="flex min-h-16.5 min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent pt-2.5 pr-1 pb-2.5 pl-4 text-left text-14 text-ink max-[760px]:flex-wrap max-[760px]:gap-x-2.5 max-[760px]:gap-y-1.5 max-[760px]:pl-3.5"
      type="button"
      :aria-pressed="on ? 'true' : 'false'"
      :aria-label="aria"
      @click="$emit('pick')"
    >
      <IconTile
        :icon="icon"
        :tone="tone"
      />
      <span class="flex min-w-0 [flex:1_1_140px] flex-col gap-0.5 max-[760px]:[flex:1_1_120px]"
        ><span
          v-ell
          class="block max-w-full min-w-0 overflow-hidden text-14 font-semibold tracking-[-0.01em] text-ellipsis whitespace-nowrap text-ink-2 group-data-off/ir:text-off"
          >{{ name }}</span
        ><small
          class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
          v-if="sub"
          v-ell
          >{{ sub }}</small
        ></span
      >
      <span
        v-if="side || progress"
        class="flex min-w-0 [flex:0_1_210px] flex-col gap-1 text-12 leading-[1.35] text-ink-3 max-[760px]:order-4 max-[760px]:[flex:1_1_100%] max-[760px]:pl-11.5"
        ><span
          v-if="progress"
          class="block h-1.5 w-full overflow-hidden rounded-[3px] bg-pale text-ellipsis whitespace-nowrap"
          ><i
            class="block h-full rounded-[3px]"
            :style="{
              width: `${Math.round(progress.value * 100)}%`,
              background: progress.color,
            }" /></span
        ><span
          class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
          v-for="(s, i) in side ?? []"
          :key="i"
          v-ell
          >{{ s }}</span
        ></span
      >
      <span
        v-if="mark"
        data-irp
        class="flex min-w-16 [flex:0_0_auto] justify-center max-[760px]:order-3 max-[760px]:min-w-0 max-[760px]:justify-start max-[760px]:pl-11.5"
        ><Mark :mark="mark"
      /></span>
      <span
        class="flex min-w-28 [flex:0_0_auto] flex-col items-end gap-0.25 max-[760px]:min-w-0 [[data-irp]+&]:w-35 [[data-irp]+&]:min-w-0 [[data-irp]+&]:[flex:0_0_140px] [[data-irp]+&]:group-data-phone/phone:w-37.5 [[data-irp]+&]:group-data-phone/phone:[flex:0_0_150px] max-[760px]:[[data-irp]+&]:w-37.5 max-[760px]:[[data-irp]+&]:[flex:0_0_150px]"
        ><b
          class="text-20 leading-[1.2] font-extrabold tracking-[-0.02em] text-ink tabular-nums group-data-off/ir:text-off max-[760px]:text-18"
          >{{ amount }}</b
        ><small
          class="text-12 whitespace-nowrap text-ink-3 tabular-nums"
          v-if="!mark?.hasD && unit"
          >{{ unit }}</small
        ><small
          v-if="mark?.hasD"
          v-ell
          class="block max-w-full min-w-0 overflow-hidden text-right text-12 font-semibold text-ellipsis whitespace-nowrap text-ink-3 tabular-nums"
          >{{ mark.estL }} <span :class="mark.dfg">{{ mark.d }}</span></small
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
